import type { Request } from 'express';
import { AssignmentModel, DepartmentModel, MemberModel, TeamModel } from '../models';
import { toDto } from '../utils/dto';
import { AppError, forbidden, notFound } from '../utils/errors';
import { can } from '../utils/policy';
import { announce } from '../services/realtime.service';

export const listDepartments = async () => {
  const [departments, teams, counts] = await Promise.all([
    DepartmentModel.find().sort({ name: 1 }).lean(),
    TeamModel.find({ department: { $ne: null } })
      .select('name section type department')
      .sort({ name: 1 })
      .lean(),
    MemberModel.aggregate<{ _id: unknown; n: number }>([
      { $match: { archivedAt: null, onCall: false } },
      { $group: { _id: '$team', n: { $sum: 1 } } },
    ]),
  ]);
  return departments.map((d) => ({
    ...toDto(d),
    teams: teams
      .filter((t) => String(t.department) === String(d._id))
      .map((t) => ({ ...toDto(t), people: counts.find((c) => String(c._id) === String(t._id))?.n ?? 0 })),
  }));
};
const linkTeams = async (departmentId: unknown, teams: string[]) => {
  const department = departmentId as string;
  const taken = await TeamModel.findOne({ _id: { $in: teams }, department: { $nin: [null, department] } }).lean();
  if (taken) throw new AppError('TEAM_IN_DEPARTMENT', 409, { team: taken.name });
  await TeamModel.updateMany({ department, _id: { $nin: teams } }, { department: null });
  await TeamModel.updateMany({ _id: { $in: teams } }, { department });
};
export const createDepartment = async (req: Request) => {
  if (!can.administer(req.actor)) throw forbidden();
  const { teams, ...fields } = req.body;
  const taken = await TeamModel.findOne({ _id: { $in: teams }, department: { $ne: null } }).lean();
  if (taken) throw new AppError('TEAM_IN_DEPARTMENT', 409, { team: taken.name });
  const d = await DepartmentModel.create(fields);
  await linkTeams(d._id, teams);
  announce('departments');
  return toDto(d.toObject());
};
export const updateDepartment = async (req: Request) => {
  if (!can.administer(req.actor)) throw forbidden();
  const { teams, ...fields } = req.body;
  const d = await DepartmentModel.findByIdAndUpdate(req.params.id, fields, { returnDocument: 'after' }).lean();
  if (!d) throw notFound();
  if (teams) await linkTeams(d._id, teams);
  announce('departments');
  return toDto(d);
};
export const deleteDepartment = async (req: Request) => {
  if (!can.administer(req.actor)) throw forbidden();
  await TeamModel.updateMany({ department: req.params.id }, { department: null });
  await AssignmentModel.updateMany({ department: req.params.id }, { department: null });
  await DepartmentModel.deleteOne({ _id: req.params.id });
  announce('departments');
};
