import type { Request } from 'express';
import { AssignmentModel, ShiftModel, TeamModel } from '../models';
import type { Shift } from '../types/types';
import { toDto } from '../utils/dto';
import { AppError, forbidden, notFound } from '../utils/errors';
import { can } from '../utils/policy';
import { checkText } from '../utils/wordFilter';
import { clearFuture, spreadDailyTasks } from '../services/assignments.service';
import { teamsFilter } from '../services/people.service';
import { announce } from '../services/realtime.service';

const load = async (req: Request) => {
  const s = await ShiftModel.findById(req.params.id);
  if (!s) throw notFound();
  if (!can.manageShift(req.actor, s.scope, s.teams.map(String))) throw forbidden();
  return s;
};
const tell = (s: Pick<Shift, 'teams' | 'scope'>) => {
  const teams = s.scope === 'section' ? [] : s.teams.map(String);
  announce('shifts', teams);
  announce('assignments', teams);
};
const nextOrder = async (teams: unknown[]) =>
  ((
    await ShiftModel.findOne({ teams: { $in: teams as string[] }, kind: 'shift', archivedAt: null })
      .sort({ order: -1 })
      .lean()
  )?.order ?? 0) + 1;

export const listShifts = async (req: Request) => {
  const { teams, archived, scope } = req.query as unknown as { teams?: string[]; archived?: boolean; scope?: string };
  if (scope === 'section')
    return toDto(await ShiftModel.find({ scope: 'section', archivedAt: null }).sort({ order: 1 }).lean());
  const rows = await ShiftModel.find({
    teams: { $in: await teamsFilter(req.actor, teams) },
    archivedAt: archived ? { $ne: null } : null,
  })
    .sort(archived ? { archivedAt: -1 } : { order: 1, _id: 1 })
    .lean();
  return toDto(rows);
};

export const createShift = async (req: Request) => {
  const { actor, body } = req;
  const teams: string[] = body.scope === 'section' ? [] : body.teams;
  if (!can.manageShift(actor, body.scope, teams)) throw forbidden();
  if ((await TeamModel.countDocuments({ _id: { $in: teams } })) !== teams.length) throw notFound();
  if (body.system && body.scope !== 'section') throw forbidden();
  checkText(body.title, body.notes);
  const order = body.kind === 'shift' && !body.optional ? await nextOrder(teams) : 0;
  const s = await ShiftModel.create({
    ...body,
    teams,
    order,
    weekdays: body.kind === 'shift' && !body.optional ? body.weekdays : [],
  });
  tell(s);
  return toDto(s.toObject());
};

export const updateShift = async (req: Request) => {
  const s = await load(req);
  const patch = { ...req.body };
  if (s.locked && Object.keys(patch).some((k) => !['color', 'operational', 'weight'].includes(k)))
    throw new AppError('SHIFT_LOCKED', 409);
  if (patch.weight !== undefined && !can.setWeight(req.actor)) throw forbidden();
  if (patch.teams) {
    if (s.scope !== 'department' || !can.manageShift(req.actor, 'department', patch.teams)) throw forbidden();
    await AssignmentModel.updateMany({ shift: s._id }, { teams: patch.teams });
  }
  checkText(patch.title, patch.notes);
  s.set(patch);
  await s.save();
  tell(s);
  return toDto(s.toObject());
};

export const orderShifts = async (req: Request) => {
  const { team, ids } = req.body as { team: string; ids: string[] };
  if (!can.manageShift(req.actor, 'team', [team])) throw forbidden();
  const own = await ShiftModel.countDocuments({ _id: { $in: ids }, teams: team });
  if (own !== ids.length) throw forbidden();
  await ShiftModel.bulkWrite(ids.map((id, i) => ({ updateOne: { filter: { _id: id }, update: { order: i + 1 } } })));
  announce('shifts', [team]);
};

export const setDailyTasks = async (req: Request) => {
  const s = await load(req);
  checkText(...req.body.dailyTasks.flatMap((d: { tasks: string[] }) => d.tasks));
  s.dailyTasks = req.body.dailyTasks;
  await s.save();
  await spreadDailyTasks(s.toObject());
  tell(s);
  return toDto(s.toObject());
};

export const archiveShift = async (req: Request) => {
  const s = await load(req);
  if (s.locked) throw new AppError('SHIFT_LOCKED', 409);
  s.archivedAt = req.body.archived ? new Date() : null;
  if (req.body.archived) {
    s.operational = false;
    s.order = 0;
  } else if (s.kind === 'shift') s.order = await nextOrder(s.teams);
  await s.save();
  if (req.body.archived) await clearFuture({ shift: s._id });
  tell(s);
};

export const deleteShift = async (req: Request) => {
  if (!can.deleteForever(req.actor)) throw forbidden();
  const s = await load(req);
  if (s.locked && s.scope !== 'section') throw new AppError('SHIFT_LOCKED', 409);
  await AssignmentModel.deleteMany({ shift: s._id });
  await s.deleteOne();
  tell(s);
};
