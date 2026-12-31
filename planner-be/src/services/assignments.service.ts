import { AssignmentModel, MemberModel, PersonModel, ShiftModel, TeamModel } from '../models';
import type { Actor, Assignment, Member, Shift, Team } from '../types/types';
import { today, weekdayOf } from '../utils/dates';
import { toDto } from '../utils/dto';
import { AppError, forbidden, notFound } from '../utils/errors';
import { can, seesTeam } from '../utils/policy';
import { checkText } from '../utils/wordFilter';
import { publicPerson, teamsFilter } from './people.service';
import { announce } from './realtime.service';

export interface Change {
  op: 'add' | 'remove';
  shift: string;
  date: string;
  person: string;
}
export interface ChangeResult {
  ok: boolean;
  code?: string;
  params?: Record<string, unknown>;
  changed?: boolean;
}

/** From which date a worker does not see the team's roster yet. */
export const lockedFrom = (actor: Actor, team: Pick<Team, 'viewLock'> | null | undefined) =>
  actor.role === 'readonly' && team?.viewLock?.active ? team.viewLock.from : null;

const editableTeams = async (actor: Actor, shift: Shift, date: string) => {
  const teams = await TeamModel.find({ _id: { $in: shift.teams } }).lean();
  return teams.filter((t) => {
    const lock = lockedFrom(actor, t);
    return can.assign(actor, String(t._id), shift.kind, t) && !(lock && date >= lock);
  });
};

const assertFits = (shift: Shift, date: string) => {
  if (shift.archivedAt) throw new AppError('SHIFT_ARCHIVED', 409, { shift: shift.title });
  if (shift.kind === 'shift' && !shift.optional && !shift.weekdays.includes(weekdayOf(date))) {
    throw new AppError('SHIFT_NOT_ON_DAY', 409, { shift: shift.title, date });
  }
};

/** Writes a person on a shift. No permission check: for the services that have already done it. */
export const putPerson = async (shift: Shift, date: string, person: string): Promise<boolean> => {
  const template = shift.dailyTasks.find((d) => d.weekday === weekdayOf(date))?.tasks ?? [];
  for (let attempt = 0; ; attempt += 1) {
    try {
      const before = await AssignmentModel.findOneAndUpdate(
        { shift: shift._id, date },
        {
          $addToSet: { people: person },
          $setOnInsert: { teams: shift.teams, tasks: template.map((text) => ({ person: null, text, done: false })) },
        },
        { upsert: true, returnDocument: 'before' },
      ).lean();
      return !before?.people.some((p) => String(p) === person);
    } catch (e) {
      // Two people opened the same shift at the same moment: the unique index refused one, which now joins the other.
      if ((e as { code?: number }).code !== 11000 || attempt > 2) throw e;
    }
  }
};

export const takePerson = async (shift: string, date: string, person: string): Promise<boolean> => {
  const before = await AssignmentModel.findOneAndUpdate(
    { shift, date, people: person },
    { $pull: { people: person, tasks: { person } } },
    { returnDocument: 'before' },
  ).lean();
  if (!before) return false;
  await AssignmentModel.deleteOne({ _id: before._id, people: { $size: 0 } });
  return true;
};

const applyOne = async (actor: Actor, c: Change): Promise<ChangeResult & { teams: string[] }> => {
  const shift = await ShiftModel.findById(c.shift).lean();
  if (!shift) throw notFound();
  const allowed = await editableTeams(actor, shift, c.date);
  if (!allowed.length) throw forbidden();
  const teams = shift.teams.map(String);
  if (c.op === 'remove') return { ok: true, changed: await takePerson(c.shift, c.date, c.person), teams };

  assertFits(shift, c.date);
  const members = await MemberModel.find({
    person: c.person,
    team: { $in: shift.teams },
    archivedAt: null,
    active: true,
  }).lean();
  if (!members.length) throw new AppError('NOT_IN_TEAM', 409);
  if (!members.some((m) => isAvailable(m, c.date))) {
    const person = await PersonModel.findById(c.person).lean();
    throw new AppError('ONCALL_INACTIVE', 409, { name: person?.name ?? '', date: c.date });
  }
  return { ok: true, changed: await putPerson(shift, c.date, c.person), teams };
};
export const isAvailable = (m: Pick<Member, 'onCall' | 'activeDates'>, date: string) =>
  !m.onCall || m.activeDates.includes(date);

/** Every change stands alone: one that fails does not undo the others, and the answer says what happened to each. */
export const applyChanges = async (actor: Actor, changes: Change[]) => {
  const results: ChangeResult[] = [];
  const touched = new Set<string>();
  for (const c of changes) {
    try {
      const { teams, ...r } = await applyOne(actor, c);
      teams.forEach((t) => touched.add(t));
      results.push(r);
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      results.push({ ok: false, code: e.code, params: e.params });
    }
  }
  if (touched.size) announce('assignments', [...touched]);
  return { results };
};

export const openEmpty = async (actor: Actor, shiftId: string, dates: string[]) => {
  const shift = await ShiftModel.findById(shiftId).lean();
  if (!shift) throw notFound();
  const created: string[] = [];
  const existing: string[] = [];
  for (const date of dates) {
    if (!(await editableTeams(actor, shift, date)).length) throw forbidden();
    assertFits(shift, date);
    const template = shift.dailyTasks.find((d) => d.weekday === weekdayOf(date))?.tasks ?? [];
    const r = await AssignmentModel.updateOne(
      { shift: shift._id, date },
      {
        $setOnInsert: {
          teams: shift.teams,
          people: [],
          tasks: template.map((text) => ({ person: null, text, done: false })),
        },
      },
      { upsert: true },
    );
    (r.upsertedCount ? created : existing).push(date);
  }
  if (created.length) announce('assignments', shift.teams.map(String));
  return { created, existing };
};

const load = async (id: string) => {
  const a = await AssignmentModel.findById(id);
  if (!a) throw notFound();
  return a;
};

export const removeAssignment = async (actor: Actor, id: string) => {
  const a = await load(id);
  const shift = await ShiftModel.findById(a.shift).lean();
  if (!shift || !(await editableTeams(actor, shift, a.date)).length) throw forbidden();
  await a.deleteOne();
  announce('assignments', a.teams.map(String));
  return { removed: { shift: String(a.shift), date: a.date, people: a.people.map(String) } };
};

export const setLeadNote = async (actor: Actor, id: string, text: string) => {
  const a = await load(id);
  if (!a.teams.some((t) => can.writeLeadNote(actor, String(t)))) throw forbidden();
  checkText(text);
  a.leadNote = text;
  await a.save();
  announce('assignments', a.teams.map(String));
};

const mayManageTasks = (actor: Actor, a: Assignment) => a.teams.some((t) => can.manageTasks(actor, String(t)));
const onShift = (actor: Actor, a: Assignment) => a.people.some((p) => String(p) === actor.personId);

/** A task of one person. The general ones come only from the shift's daily list, in the team settings. */
export const addTask = async (actor: Actor, id: string, text: string, person: string) => {
  const a = await load(id);
  if (!mayManageTasks(actor, a)) throw forbidden();
  if (!a.people.some((p) => String(p) === person)) throw new AppError('NOT_ON_SHIFT', 409);
  checkText(text);
  a.tasks.push({ person, text, done: false } as never);
  await a.save();
  announce('assignments', a.teams.map(String));
  return { task: toDto(a.toObject().tasks.at(-1)) };
};

export const changeTask = async (
  actor: Actor,
  id: string,
  taskId: string,
  patch: { text?: string; done?: boolean },
) => {
  const a = await load(id);
  const task = a.tasks.find((t) => String(t._id) === taskId);
  if (!task) throw notFound();
  const manager = mayManageTasks(actor, a);
  // A general task belongs to whoever is on the shift; a personal one only to its person.
  const own = task.person ? String(task.person) === actor.personId : onShift(actor, a);
  if (patch.text !== undefined && !task.person) throw forbidden();
  if (!manager && !(own && patch.text === undefined)) throw forbidden();
  if (patch.text !== undefined) {
    checkText(patch.text);
    task.text = patch.text;
  }
  if (patch.done !== undefined) task.done = patch.done;
  await a.save();
  announce('assignments', a.teams.map(String));
};

export const removeTask = async (actor: Actor, id: string, taskId: string) => {
  const a = await load(id);
  if (!mayManageTasks(actor, a)) throw forbidden();
  if (a.tasks.some((t) => String(t._id) === taskId && !t.person)) throw forbidden();
  await AssignmentModel.updateOne({ _id: id }, { $pull: { tasks: { _id: taskId } } });
  announce('assignments', a.teams.map(String));
};

/** A range of the roster with everything needed to draw it, archived shifts and past people included. */
export const readRange = async (actor: Actor, from: string, to: string, askedTeams?: string[]) => {
  const teams = await teamsFilter(actor, askedTeams);
  const rows = await AssignmentModel.find({ teams: { $in: teams }, date: { $gte: from, $lte: to } })
    .sort({ date: 1 })
    .lean();
  let visible = rows;
  if (actor.role === 'readonly') {
    const locks = new Map(
      (await TeamModel.find({ _id: { $in: teams } }).lean()).map((t) => [String(t._id), lockedFrom(actor, t)]),
    );
    visible = rows
      .filter((a) =>
        a.teams.some((t) => {
          const id = String(t);
          const lock = locks.get(id);
          return locks.has(id) && !(lock && a.date >= lock);
        }),
      )
      .map((a) => ({ ...a, tasks: a.tasks.filter((t) => !t.person || String(t.person) === actor.personId) }));
  }
  const [shifts, people] = await Promise.all([
    ShiftModel.find({ _id: { $in: [...new Set(visible.map((a) => String(a.shift)))] } }).lean(),
    PersonModel.find({ _id: { $in: [...new Set(visible.flatMap((a) => a.people.map(String)))] } }).lean(),
  ]);
  const known = new Set(shifts.map((s) => String(s._id)));
  return {
    assignments: toDto(visible.filter((a) => known.has(String(a.shift)))),
    shifts: toDto(shifts),
    people: people.map((p) => publicPerson(p, can.seePhones(actor))),
  };
};

/** The day's fixed tasks changed: today and later get the new list, and what was already done stays done. */
export const spreadDailyTasks = async (shift: Shift) => {
  const rows = await AssignmentModel.find({ shift: shift._id, date: { $gte: today() } });
  for (const a of rows) {
    const list = shift.dailyTasks.find((d) => d.weekday === weekdayOf(a.date))?.tasks ?? [];
    const old = a.tasks.filter((t) => !t.person);
    const personal = a.tasks.filter((t) => t.person);
    a.tasks = [
      ...list.map((text) => ({ person: null, text, done: old.find((o) => o.text === text)?.done ?? false })),
      ...personal,
    ] as never;
    await a.save();
  }
};

/** Used when a person leaves a team or a shift stops: only the days after today. */
export const clearFuture = async (filter: {
  shift?: unknown;
  person?: unknown;
  team?: unknown;
  shifts?: unknown[];
}) => {
  const q: Record<string, unknown> = { date: { $gt: today() } };
  if (filter.shift) q.shift = filter.shift;
  if (filter.shifts) q.shift = { $in: filter.shifts };
  if (filter.team) q.teams = filter.team;
  if (!filter.person) return void (await AssignmentModel.deleteMany(q));
  q.people = filter.person;
  const ids = (await AssignmentModel.find(q).select('_id').lean()).map((a) => a._id);
  await AssignmentModel.updateMany({ _id: { $in: ids } }, {
    $pull: { people: filter.person, tasks: { person: filter.person } },
  } as never);
  await AssignmentModel.deleteMany({ _id: { $in: ids }, people: { $size: 0 } });
};
export const seesAny = (actor: Actor, teams: unknown[]) => teams.some((t) => seesTeam(actor, String(t)));
