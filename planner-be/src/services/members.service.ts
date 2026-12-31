import {
  AssignmentModel,
  GrantModel,
  JoinRequestModel,
  MemberModel,
  NoteModel,
  PersonModel,
  ReportModel,
  SessionModel,
  TeamModel,
  VacationModel,
} from '../models';
import type { Actor, GlobalRole, GrantRole, Member, MemberRole, Person, VacationTrack } from '../types/types';
import { GLOBAL_ROLES, VACATION_TRACKS } from '../types/types';
import { today } from '../utils/dates';
import { AppError, forbidden, notFound } from '../utils/errors';
import { can, seesTeam } from '../utils/policy';
import { planOf, vacationDays } from '../utils/vacationTracks';
import { clearFuture } from './assignments.service';
import { syncFromHr } from './integrations.service';
import { findOrCreatePerson, publicPerson } from './people.service';
import { announce, resetPerson } from './realtime.service';
import { rebuildTrack } from './vacations.service';

/** The next leave of every track, for choosing one. */
export const trackLeaves = () => Object.fromEntries(VACATION_TRACKS.map((t) => [t, nextLeave(t)]));
const nextLeave = (track: VacationTrack | null) =>
  track ? (vacationDays(track, today(), 2).find((d) => d.system === planOf(track).first)?.date ?? null) : null;

const memberDto = (m: Member, p: Person, actor: Actor, elsewhere: string[] = []) => ({
  id: String(m._id),
  person: publicPerson(p, can.seePhones(actor)),
  team: String(m.team),
  role: m.role,
  profession: m.profession,
  section: m.section,
  active: m.active,
  onCall: m.onCall,
  activeDates: m.activeDates,
  archivedAt: m.archivedAt,
  track: m.track,
  nextLeave: nextLeave(m.track),
  takenDates: elsewhere,
});

export const listMembers = async (actor: Actor, teams: string[], archived: boolean) => {
  const rows = await MemberModel.find({ team: { $in: teams }, archivedAt: archived ? { $ne: null } : null }).lean();
  const ids = rows.map((r) => r.person);
  const [people, others] = await Promise.all([
    PersonModel.find({ _id: { $in: ids } }).lean(),
    MemberModel.find({ person: { $in: ids }, onCall: true, archivedAt: null })
      .select('person team activeDates')
      .lean(),
  ]);
  const byId = new Map(people.map((p) => [String(p._id), p]));
  return rows
    .flatMap((m) => {
      const p = byId.get(String(m.person));
      const taken = others
        .filter((o) => String(o.person) === String(m.person) && String(o.team) !== String(m.team))
        .flatMap((o) => o.activeDates);
      return p ? [memberDto(m, p, actor, taken)] : [];
    })
    .sort(
      (a, b) =>
        Number(b.role === 'teamLead') - Number(a.role === 'teamLead') ||
        Number(a.onCall) - Number(b.onCall) ||
        a.person.name.localeCompare(b.person.name, 'he'),
    );
};

export interface MemberInput {
  username: string;
  name: string;
  phone?: string;
  workId?: string;
  role: MemberRole;
  profession: string;
  section: string;
  active: boolean;
  onCall: boolean;
  activeDates: string[];
  track: VacationTrack | null;
}

const assertElsewhere = async (person: unknown, team: unknown, onCall: boolean, dates: string[]) => {
  const others = await MemberModel.find({
    person: person as string,
    team: { $ne: team as string },
    archivedAt: null,
    active: true,
  }).lean();
  const permanent = others.find((o) => !o.onCall);
  if (permanent && !onCall) {
    const t = await TeamModel.findById(permanent.team).lean();
    throw new AppError('IN_OTHER_TEAM', 409, { team: t?.name ?? '' });
  }
  const taken = dates.filter((d) => others.some((o) => o.onCall && o.activeDates.includes(d)));
  if (taken.length) throw new AppError('DATE_TAKEN', 409, { dates: taken });
};
const assertNotOnlyLead = async (m: Member) => {
  if (m.role !== 'teamLead') return;
  const others = await MemberModel.countDocuments({
    team: m.team,
    role: 'teamLead',
    archivedAt: null,
    active: true,
    _id: { $ne: m._id },
  });
  if (!others) throw new AppError('ONLY_LEAD', 409);
};

export const addMember = async (actor: Actor, team: string, input: MemberInput) => {
  if (!can.manageMembers(actor, team) || !can.giveRole(actor, input.role)) throw forbidden();
  if (!(await TeamModel.exists({ _id: team }))) throw notFound();
  const person = await findOrCreatePerson(input);
  const existing = await MemberModel.findOne({ person: person._id, team }).lean();
  if (existing) throw new AppError(existing.archivedAt ? 'IN_ARCHIVE' : 'ALREADY_IN_TEAM', 409);
  await assertElsewhere(person._id, team, input.onCall, input.activeDates);
  const { username: _u, name: _n, phone: _p, workId: _w, ...fields } = input;
  const m = await MemberModel.create({ ...fields, person: person._id, team, track: input.onCall ? null : input.track });
  await JoinRequestModel.deleteOne({ username: person.username });
  void syncFromHr([person.username]);
  await rebuildTrack(m.toObject());
  resetPerson(String(person._id));
  announce('members', [team]);
  return memberDto(m.toObject(), person.toObject(), actor);
};

const loadMember = async (actor: Actor, id: string) => {
  const m = await MemberModel.findById(id);
  if (!m) throw notFound();
  if (!can.manageMembers(actor, String(m.team))) throw forbidden();
  return m;
};

export const changeMember = async (actor: Actor, id: string, patch: Partial<MemberInput>) => {
  const m = await loadMember(actor, id);
  const person = (await PersonModel.findById(m.person))!;
  const before = m.toObject();
  if (patch.role && patch.role !== m.role) {
    if (!can.giveRole(actor, 'teamLead')) throw forbidden();
    if (patch.role === 'readonly') await assertNotOnlyLead(before);
  }
  if (patch.active === false && m.active) await assertNotOnlyLead(before);

  // The name belongs to the person. The username is their sign-in: it moves only while nothing else hangs on it.
  if (patch.name) person.name = patch.name;
  if (patch.phone !== undefined) person.phone = patch.phone;
  if (patch.workId !== undefined) person.workId = patch.workId;
  if (patch.username && patch.username !== person.username) {
    const [grants, teams] = await Promise.all([
      GrantModel.countDocuments({ person: person._id }),
      MemberModel.countDocuments({ person: person._id }),
    ]);
    if (grants || teams > 1 || person.globalRoles.length || m.role === 'teamLead')
      throw new AppError('USERNAME_LOCKED', 409);
    if (await PersonModel.exists({ username: patch.username })) throw new AppError('USERNAME_TAKEN', 409);
    person.username = patch.username;
  }
  for (const k of ['role', 'profession', 'section', 'active', 'onCall', 'activeDates', 'track'] as const) {
    if (patch[k] !== undefined) m.set(k, patch[k]);
  }
  if (m.onCall) m.track = null;
  if (m.active) await assertElsewhere(m.person, m.team, m.onCall, m.activeDates);
  await person.save();
  await m.save();
  const now = m.toObject();
  if (before.active && !now.active) await clearFuture({ team: m.team, person: m.person });
  if (now.track !== before.track || now.onCall !== before.onCall || now.active !== before.active)
    await rebuildTrack(now);
  if (now.role !== before.role || now.active !== before.active) resetPerson(String(m.person));
  announce('members', [String(m.team)]);
  return memberDto(now, person.toObject(), actor);
};

export const archiveMember = async (actor: Actor, id: string, archived: boolean) => {
  const m = await loadMember(actor, id);
  if (archived) await assertNotOnlyLead(m.toObject());
  else await assertElsewhere(m.person, m.team, m.onCall, []);
  m.archivedAt = archived ? new Date() : null;
  if (!archived) m.active = true;
  await m.save();
  if (archived) await clearFuture({ team: m.team, person: m.person });
  else await rebuildTrack(m.toObject());
  resetPerson(String(m.person));
  announce('members', [String(m.team)]);
  announce('assignments', [String(m.team)]);
};

export const deleteMember = async (actor: Actor, id: string) => {
  if (!can.deleteForever(actor)) throw forbidden();
  const m = await loadMember(actor, id);
  await assertNotOnlyLead(m.toObject());
  await clearFuture({ team: m.team, person: m.person });
  await m.deleteOne();
  await dropIfAlone(String(m.person));
  resetPerson(String(m.person));
  announce('members', [String(m.team)]);
  announce('assignments', [String(m.team)]);
};

const dropIfAlone = async (person: string) => {
  const [members, grants, p] = await Promise.all([
    MemberModel.countDocuments({ person }),
    GrantModel.countDocuments({ person }),
    PersonModel.findById(person).lean(),
  ]);
  if (p && !members && !grants && !p.globalRoles.length) await erasePerson(person);
};

/** Iron rule 5: everything about the person goes, their past shifts included. What stays has no name in it. */
export const erasePerson = async (person: string) => {
  const p = await PersonModel.findById(person).lean();
  if (!p) throw notFound();
  if (p.globalRoles.includes('admin') && (await PersonModel.countDocuments({ globalRoles: 'admin' })) < 2)
    throw new AppError('ONLY_ADMIN', 409);
  for (const m of await MemberModel.find({ person, archivedAt: null }).lean()) await assertNotOnlyLead(m);
  const teams = (await MemberModel.distinct('team', { person })).map(String);
  await AssignmentModel.updateMany({ people: person }, { $pull: { people: person, tasks: { person } } } as never);
  await AssignmentModel.deleteMany({ people: { $size: 0 }, date: { $gte: today() } });
  await Promise.all([
    NoteModel.updateMany({ author: person }, { author: null }),
    VacationModel.deleteMany({ person }),
    VacationModel.updateMany({ decidedBy: person }, { decidedBy: null }),
    ReportModel.deleteMany({ reporter: person }),
    JoinRequestModel.deleteMany({ username: p.username }),
    MemberModel.deleteMany({ person }),
    GrantModel.deleteMany({ person }),
    SessionModel.deleteMany({ person }),
  ]);
  await PersonModel.deleteOne({ _id: person });
  resetPerson(person);
  if (teams.length) {
    announce('members', teams);
    announce('assignments', teams);
  }
};

// --- Managers -------------------------------------------------------------------------------------------------------

export const listManagers = async (actor: Actor, team: string, archived: boolean) => {
  const [grants, globals] = await Promise.all([
    GrantModel.find({ teams: team, archivedAt: archived ? { $ne: null } : null }).lean(),
    archived ? [] : PersonModel.find({ globalRoles: { $ne: [] } }).lean(),
  ]);
  const people = new Map(
    (await PersonModel.find({ _id: { $in: grants.map((g) => g.person) } }).lean()).map((p) => [String(p._id), p]),
  );
  const works = await MemberModel.find({
    person: { $in: [...people.keys(), ...globals.map((p) => p._id)] },
    archivedAt: null,
  })
    .select('person team profession section')
    .lean();
  // What they do and where, from their own place in a team - this one first.
  const work = (id: unknown) => {
    const own = works.filter((w) => String(w.person) === String(id));
    const m = own.find((w) => String(w.team) === team) ?? own[0];
    return { profession: m?.profession ?? '', section: m?.section ?? '' };
  };
  return [
    ...globals.flatMap((p) =>
      p.globalRoles.map((role) => ({
        id: `${p._id}:${role}`,
        person: publicPerson(p, can.seePhones(actor)),
        role,
        everyTeam: true,
        active: true,
        archivedAt: null,
        ...work(p._id),
      })),
    ),
    ...grants.flatMap((g) => {
      const p = people.get(String(g.person));
      return p
        ? [
            {
              id: String(g._id),
              person: publicPerson(p, can.seePhones(actor)),
              role: g.role,
              everyTeam: false,
              active: g.active,
              archivedAt: g.archivedAt,
              ...work(p._id),
            },
          ]
        : [];
    }),
  ];
};

type ManagerRole = GrantRole | GlobalRole;
const isGlobal = (r: ManagerRole): r is GlobalRole => (GLOBAL_ROLES as readonly string[]).includes(r);

export const giveRole = async (
  actor: Actor,
  team: string,
  input: { username: string; name: string; role: ManagerRole },
) => {
  if (!seesTeam(actor, team) || !can.giveRole(actor, input.role)) throw forbidden();
  const person = await findOrCreatePerson(input);
  if (isGlobal(input.role)) {
    if (person.globalRoles.includes(input.role)) throw new AppError('HAS_ROLE', 409);
    person.globalRoles.push(input.role);
    await person.save();
  } else {
    const existing = await GrantModel.findOne({ person: person._id, role: input.role });
    if (existing?.teams.some((t) => String(t) === team))
      throw new AppError(existing.archivedAt ? 'IN_ARCHIVE' : 'HAS_ROLE', 409);
    if (existing) {
      existing.teams.push(team as never);
      existing.archivedAt = null;
      await existing.save();
    } else await GrantModel.create({ person: person._id, role: input.role, teams: [team] });
  }
  await JoinRequestModel.deleteOne({ username: person.username });
  resetPerson(String(person._id));
  announce('members', [team]);
};

export const changeRole = async (
  actor: Actor,
  id: string,
  patch: { role?: ManagerRole; name?: string; active?: boolean; archived?: boolean; remove?: boolean; team: string },
) => {
  const [personId, globalRole] = id.split(':') as [string, GlobalRole | undefined];
  const grant = globalRole ? null : await GrantModel.findById(id);
  const person = await PersonModel.findById(globalRole ? personId : grant?.person);
  if (!person || (!globalRole && !grant)) throw notFound();
  const current: ManagerRole = globalRole ?? grant!.role;
  if (!seesTeam(actor, patch.team) || !can.giveRole(actor, current) || (patch.role && !can.giveRole(actor, patch.role)))
    throw forbidden();
  // The role named must be one of this team's: the team in the request is only what the actor says.
  if (grant && !grant.teams.some((t) => String(t) === patch.team)) throw forbidden();
  const shared = Boolean(grant?.teams.some((t) => !seesTeam(actor, String(t))));
  if (patch.name) {
    person.name = patch.name;
    await person.save();
  }
  const leaves = patch.remove || (patch.role && patch.role !== current);
  if (leaves && patch.remove && !can.deleteForever(actor)) throw forbidden();
  if (leaves) {
    if (globalRole) {
      if (globalRole === 'admin' && (await PersonModel.countDocuments({ globalRoles: 'admin' })) < 2)
        throw new AppError('ONLY_ADMIN', 409);
      person.globalRoles = person.globalRoles.filter((r) => r !== globalRole);
      await person.save();
    } else {
      grant!.teams = grant!.teams.filter((t) => String(t) !== patch.team);
      if (grant!.teams.length) await grant!.save();
      else await grant!.deleteOne();
    }
    if (patch.role && !patch.remove)
      await giveRole(actor, patch.team, { username: person.username, name: person.name, role: patch.role });
    else await dropIfAlone(String(person._id));
  } else if (grant && shared) {
    // A role that also covers teams of others: from here it can only be taken off this team.
    if (patch.active !== undefined && patch.active !== grant.active) throw new AppError('SHARED_ROLE', 409);
    if (patch.archived) {
      grant.teams = grant.teams.filter((t) => String(t) !== patch.team);
      await grant.save();
    }
  } else if (grant) {
    if (patch.active !== undefined) grant.active = patch.active;
    if (patch.archived !== undefined) grant.archivedAt = patch.archived ? new Date() : null;
    await grant.save();
  }
  resetPerson(String(person._id));
  announce('members', [patch.team]);
};
