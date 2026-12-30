import type { Request } from 'express';
import { AssignmentModel, PersonModel, ShiftModel, TableModel, TeamModel } from '../models';
import { toDto } from '../utils/dto';
import { AppError, forbidden, notFound } from '../utils/errors';
import { can, seesTeam } from '../utils/policy';
import { publicPerson } from '../services/people.service';
import { announce } from '../services/realtime.service';
import { checkText } from '../utils/wordFilter';

export const listTables = async (req: Request) => {
  if (!can.readTables(req.actor)) throw forbidden();
  const rows = await TableModel.find({ view: req.query.view as 'screen' | 'grid' })
    .sort({ name: 1 })
    .lean();
  // A table is shown to whoever covers at least one of its teams, and to the person who made it.
  return toDto(
    rows.filter(
      (t) => String(t.createdBy) === req.actor.personId || t.teams.some((x) => seesTeam(req.actor, String(x))),
    ),
  ).map((t: { teams: string[]; createdBy: string }) => ({ ...t, mayChange: mayChange(req, t) }));
};
const mayChange = (req: Request, t: { teams: unknown[]; createdBy: unknown }) =>
  can.manageTables(req.actor) &&
  (String(t.createdBy) === req.actor.personId || t.teams.every((x) => seesTeam(req.actor, String(x))));
const checkTable = async (req: Request) => {
  const { name, teams, groups } = req.body as {
    name: string;
    teams: string[];
    groups: { name: string; shifts: string[] }[];
  };
  checkText(name, ...groups.map((g) => g.name));
  if (!can.manageTables(req.actor) || !teams.every((t) => seesTeam(req.actor, t))) throw forbidden();
  const ids = groups.flatMap((g) => g.shifts);
  if ((await ShiftModel.countDocuments({ _id: { $in: ids }, teams: { $in: teams } })) !== new Set(ids).size)
    throw new AppError('INVALID_INPUT', 400);
};
export const createTable = async (req: Request) => {
  await checkTable(req);
  const t = await TableModel.create({ ...req.body, createdBy: req.actor.personId });
  announce('tables');
  return toDto(t.toObject());
};
export const updateTable = async (req: Request) => {
  const t = await TableModel.findById(req.params.id);
  if (!t) throw notFound();
  if (!mayChange(req, t)) throw forbidden();
  await checkTable(req);
  t.set(req.body);
  await t.save();
  announce('tables');
};
export const deleteTable = async (req: Request) => {
  const t = await TableModel.findById(req.params.id);
  if (!t) throw notFound();
  if (!mayChange(req, t)) throw forbidden();
  await t.deleteOne();
  announce('tables');
};

/** The whole table, rows of other teams included: that is what the table is for. No phones, notes or tasks, and nothing here lets a person change another team. */
export const readTable = async (req: Request) => {
  const t = await TableModel.findById(req.params.id).lean();
  if (!t) throw notFound();
  if (
    !can.readTables(req.actor) ||
    !(String(t.createdBy) === req.actor.personId || t.teams.some((x) => seesTeam(req.actor, String(x))))
  )
    throw forbidden();
  const { from, to } = req.query as { from: string; to: string };
  const ids = t.groups.flatMap((g) => g.shifts);
  const [shifts, rows] = await Promise.all([
    ShiftModel.find({ _id: { $in: ids } }).lean(),
    AssignmentModel.find({ shift: { $in: ids }, date: { $gte: from, $lte: to } }).lean(),
  ]);
  const [people, teams] = await Promise.all([
    PersonModel.find({ _id: { $in: rows.flatMap((r) => r.people) } }).lean(),
    TeamModel.find({ _id: { $in: shifts.flatMap((s) => s.teams) } })
      .select('name')
      .lean(),
  ]);
  return {
    shifts: toDto(shifts),
    people: people.map((p) => publicPerson(p, false)),
    teams: teams.map((x) => ({ id: String(x._id), name: x.name })),
    assignments: rows.map((r) => ({
      id: String(r._id),
      shift: String(r.shift),
      date: r.date,
      teams: r.teams.map(String),
      people: r.people.map(String),
      leadNote: '',
      tasks: [],
      department: null,
    })),
  };
};
