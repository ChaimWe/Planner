import { AssignmentModel, MemberModel, PersonModel, ShiftModel, TeamModel, VacationModel } from '../models';
import type { Actor, Member, SystemCode, Vacation } from '../types/types';
import { addDays, daysBetween, today } from '../utils/dates';
import { toDto } from '../utils/dto';
import { AppError, forbidden, notFound } from '../utils/errors';
import { can } from '../utils/policy';
import { vacationDays } from '../utils/vacationTracks';
import { checkText } from '../utils/wordFilter';
import { clearFuture, putPerson, takePerson } from './assignments.service';
import { teamsFilter } from './people.service';
import { announce } from './realtime.service';
import dayjs from 'dayjs';

const TRACK_CODES: SystemCode[] = ['vacation', 'vacationReturn', 'leaveNoon', 'leaveMorning', 'leaveWeekly'];
const systemShifts = async (team: unknown) => {
  const rows = await ShiftModel.find({ teams: team as string, system: { $in: TRACK_CODES }, archivedAt: null }).lean();
  return new Map(rows.map((s) => [s.system!, s]));
};

/** Writes the days of the person's track. The weekly job continues from the last date written, so a day a lead removed stays removed. */
export const fillTrack = async (member: Member, after = today()) => {
  if (!member.track || member.onCall || member.archivedAt || !member.active) return 0;
  const shifts = await systemShifts(member.team);
  let written = 0;
  const horizon = dayjs().add(3, 'month').format('YYYY-MM-DD');
  for (const d of vacationDays(member.track)) {
    const shift = shifts.get(d.system);
    if (d.date > after && shift && (await putPerson(shift, d.date, String(member.person)))) written += 1;
  }
  await MemberModel.updateOne({ _id: member._id }, { filledTo: horizon });
  return written;
};

const approvedFuture = async (member: Pick<Member, 'person' | 'team'>) => {
  const rows = await VacationModel.find({
    person: member.person,
    team: member.team,
    status: 'approved',
    endDate: { $gte: today() },
  }).lean();
  for (const v of rows) await placeOnBoard(v);
};

export const rebuildTrack = async (member: Member) => {
  const shifts = await systemShifts(member.team);
  await clearFuture({ shifts: [...shifts.values()].map((s) => s._id), person: member.person });
  await fillTrack(member);
  if (!member.archivedAt) await approvedFuture(member);
  announce('assignments', [String(member.team)]);
};

export const fillAllTracks = async () => {
  const members = await MemberModel.find({
    archivedAt: null,
    active: true,
    onCall: false,
    track: { $ne: null },
  }).lean();
  let written = 0;
  for (const m of members) written += await fillTrack(m, m.filledTo && m.filledTo > today() ? m.filledTo : today());
  if (written) announce('assignments');
  return written;
};

/** Holiday vacations: the days a lead gives to everyone on the chosen tracks. The first day of a run is the leave shift. */
export const holidayVacations = async (
  actor: Actor,
  team: string,
  input: { from: string; to: string; groups: { tracks: string[]; days: string[]; leaveDays: string[] }[] },
) => {
  if (!can.editTeamSettings(actor, team)) throw forbidden();
  const [shifts, members] = await Promise.all([
    systemShifts(team),
    MemberModel.find({ team, archivedAt: null, active: true, onCall: false, track: { $ne: null } }).lean(),
  ]);
  const vacation = shifts.get('vacation');
  const leave = shifts.get('leaveMorning');
  if (!vacation || !leave) throw new AppError('NO_VACATION_SHIFT', 409);
  const inGroups = members.filter((m) => input.groups.some((g) => g.tracks.includes(m.track!)));
  // The regular track of these people gives way inside the holiday.
  const ids = [...shifts.values()].map((s) => s._id);
  const rows = await AssignmentModel.find({ shift: { $in: ids }, date: { $gte: input.from, $lte: input.to } }).lean();
  for (const a of rows) {
    for (const m of inGroups)
      if (a.people.some((p) => String(p) === String(m.person)))
        await takePerson(String(a.shift), a.date, String(m.person));
  }
  let written = 0;
  for (const g of input.groups) {
    for (const m of members.filter((x) => g.tracks.includes(x.track!))) {
      for (const d of g.days) {
        if (d < input.from || d > input.to) continue;
        if (await putPerson(g.leaveDays.includes(d) ? leave : vacation, d, String(m.person))) written += 1;
      }
    }
  }
  announce('assignments', [team]);
  return { written, people: inGroups.length };
};

const placeOnBoard = async (v: Vacation) => {
  if (!v.shift) return;
  const shift = await ShiftModel.findById(v.shift).lean();
  if (!shift || shift.archivedAt) return;
  for (const d of daysBetween(v.startDate, v.endDate)) await putPerson(shift, d, String(v.person));
};
const takeOffBoard = async (v: Vacation) => {
  if (!v.shift) return;
  for (const d of daysBetween(v.startDate, v.endDate)) await takePerson(String(v.shift), d, String(v.person));
};

export const list = async (actor: Actor, asked?: string[]) => {
  const q: Record<string, unknown> =
    actor.role === 'readonly' || actor.role === 'taskAssigner'
      ? { person: actor.personId }
      : { team: { $in: await teamsFilter(actor, asked) } };
  const rows = await VacationModel.find(q).sort({ createdAt: -1 }).limit(500).lean();
  const people = await PersonModel.find({ _id: { $in: rows.flatMap((r) => [r.person, r.decidedBy].filter(Boolean)) } })
    .select('name')
    .lean();
  const name = new Map(people.map((p) => [String(p._id), p.name]));
  const teams = new Map(
    (
      await TeamModel.find({ _id: { $in: rows.map((r) => r.team) } })
        .select('name')
        .lean()
    ).map((t) => [String(t._id), t.name]),
  );
  return rows.map((r) => ({
    ...toDto(r),
    personName: name.get(String(r.person)) ?? '',
    decidedByName: r.decidedBy ? (name.get(String(r.decidedBy)) ?? '') : '',
    teamName: teams.get(String(r.team)) ?? '',
    mayDecide: can.decideVacation(actor, String(r.team)),
  }));
};

export const request = async (
  actor: Actor,
  input: {
    team: string;
    shift: string | null;
    description: string;
    startDate: string;
    endDate: string;
    startTime: string | null;
    endTime: string | null;
  },
) => {
  const member = await MemberModel.findOne({ person: actor.personId, team: input.team, archivedAt: null }).lean();
  if (!member) throw forbidden();
  if (input.startDate < today()) throw new AppError('DATE_PASSED', 400);
  if (input.endDate < input.startDate) throw new AppError('END_BEFORE_START', 400);
  if (
    daysBetween(input.startDate, addDays(input.startDate, 1)).length &&
    dayjs(input.endDate).diff(input.startDate, 'day') > 60
  )
    throw new AppError('RANGE_TOO_LONG', 400);
  let title = 'אחר';
  if (input.shift) {
    const shift = await ShiftModel.findOne({
      _id: input.shift,
      teams: input.team,
      kind: 'absence',
      archivedAt: null,
    }).lean();
    if (!shift) throw notFound();
    title = shift.title;
  } else if (
    !input.startTime ||
    !input.endTime ||
    (input.startDate === input.endDate && input.endTime <= input.startTime)
  ) {
    throw new AppError('HOURS_REQUIRED', 400);
  }
  checkText(input.description);
  const v = await VacationModel.create({ ...input, title, person: actor.personId });
  announce('vacations', [input.team]);
  return toDto(v.toObject());
};

export const decide = async (actor: Actor, id: string, status: Vacation['status']) => {
  const v = await VacationModel.findById(id);
  if (!v) throw notFound();
  if (!can.decideVacation(actor, String(v.team))) throw forbidden();
  const before = v.status;
  if (before === status) return;
  v.status = status;
  v.decidedBy = status === 'pending' ? null : (actor.personId as never);
  v.decidedAt = status === 'pending' ? null : new Date();
  await v.save();
  if (status === 'approved') await placeOnBoard(v.toObject());
  else if (before === 'approved') await takeOffBoard(v.toObject());
  announce('vacations', [String(v.team)]);
  announce('assignments', [String(v.team)]);
};
