import type { Request } from 'express';
import { DEFAULT_SHIFTS, NIGHT_DUTY } from '../config/defaultShifts';
import {
  AssignmentModel,
  GrantModel,
  MemberModel,
  NoteModel,
  ReportModel,
  ShiftModel,
  TableModel,
  TeamModel,
  VacationModel,
} from '../models';
import { MAIN_SECTION } from '../types/types';
import { toDto } from '../utils/dto';
import { AppError, forbidden, notFound } from '../utils/errors';
import { can } from '../utils/policy';
import { announce } from '../services/realtime.service';

export const listTeams = async (req: Request) => {
  const { actor } = req;
  return toDto(
    await TeamModel.find(actor.all ? {} : { _id: { $in: actor.teams } })
      .sort({ name: 1 })
      .lean(),
  );
};
const assertFreeName = async (name: string, except?: string) => {
  if (await TeamModel.exists({ name, ...(except ? { _id: { $ne: except } } : {}) }))
    throw new AppError('TEAM_NAME_TAKEN', 409);
};
export const createTeam = async (req: Request) => {
  if (!can.administer(req.actor)) throw forbidden();
  await assertFreeName(req.body.name);
  const team = await TeamModel.create(req.body);
  const defaults = [
    ...DEFAULT_SHIFTS,
    ...(team.section === MAIN_SECTION ? [{ ...NIGHT_DUTY, weekdays: [0, 1, 2, 3, 4, 5, 6], order: 1 }] : []),
  ];
  await ShiftModel.insertMany(defaults.map((d) => ({ ...d, teams: [team._id] })));
  announce('teams');
  return toDto(team.toObject());
};
export const updateTeam = async (req: Request) => {
  const { actor, params, body } = req;
  const identity = ['name', 'section', 'type', 'department'].some((k) => k in body);
  if (identity ? !can.administer(actor) : !can.editTeamSettings(actor, params.id)) throw forbidden();
  if (body.name) await assertFreeName(body.name, params.id);
  if (body.viewLock?.active && !body.viewLock.from) throw new AppError('LOCK_NEEDS_DATE', 400);
  const team = await TeamModel.findByIdAndUpdate(params.id, body, {
    returnDocument: 'after',
    runValidators: true,
  }).lean();
  if (!team) throw notFound();
  announce('teams', [params.id]);
  announce('assignments', [params.id]);
  return toDto(team);
};
/** The team, its people as members of it, and its roster. A shift shared with other teams stays with them. */
export const deleteTeam = async (req: Request) => {
  if (!can.administer(req.actor)) throw forbidden();
  const { id } = req.params;
  if (!(await TeamModel.exists({ _id: id }))) throw notFound();
  await Promise.all([
    ShiftModel.updateMany({ teams: id }, { $pull: { teams: id } } as never),
    AssignmentModel.updateMany({ teams: id }, { $pull: { teams: id } } as never),
    GrantModel.updateMany({ teams: id }, { $pull: { teams: id } } as never),
    TableModel.updateMany({ teams: id }, { $pull: { teams: id } } as never),
    MemberModel.deleteMany({ team: id }),
    NoteModel.deleteMany({ team: id }),
    VacationModel.deleteMany({ team: id }),
    ReportModel.deleteMany({ team: id }),
  ]);
  await ShiftModel.deleteMany({ teams: { $size: 0 }, scope: { $ne: 'section' } });
  const shifts = await ShiftModel.distinct('_id');
  await AssignmentModel.deleteMany({ shift: { $nin: shifts } });
  await GrantModel.deleteMany({ teams: { $size: 0 } });
  await TeamModel.deleteOne({ _id: id });
  announce('teams');
};
