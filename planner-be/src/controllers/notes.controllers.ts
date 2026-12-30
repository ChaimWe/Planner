import type { Request } from 'express';
import { NoteModel, PersonModel, TeamModel } from '../models';
import { toDto } from '../utils/dto';
import { forbidden, notFound } from '../utils/errors';
import { can } from '../utils/policy';
import { checkText } from '../utils/wordFilter';
import { lockedFrom } from '../services/assignments.service';
import { teamsFilter } from '../services/people.service';
import { announce } from '../services/realtime.service';

export const listNotes = async (req: Request) => {
  const { from, to, teams: asked } = req.query as unknown as { from: string; to: string; teams?: string[] };
  const teams = await TeamModel.find({ _id: { $in: await teamsFilter(req.actor, asked) } }).lean();
  const rows = await NoteModel.find({ team: { $in: teams.map((t) => t._id) }, date: { $gte: from, $lte: to } })
    .sort({ createdAt: 1 })
    .lean();
  const names = new Map(
    (
      await PersonModel.find({ _id: { $in: rows.map((r) => r.author) } })
        .select('name')
        .lean()
    ).map((p) => [String(p._id), p.name]),
  );
  const locks = new Map(teams.map((t) => [String(t._id), lockedFrom(req.actor, t)]));
  return rows
    .filter((n) => {
      const l = locks.get(String(n.team));
      return !(l && n.date >= l);
    })
    .map((n) => ({ ...toDto(n), authorName: names.get(String(n.author)) ?? '' }));
};
export const addNote = async (req: Request) => {
  if (!can.writeNotes(req.actor, req.body.team)) throw forbidden();
  checkText(req.body.text);
  const n = await NoteModel.create({ ...req.body, author: req.actor.personId });
  announce('notes', [req.body.team]);
  return toDto(n.toObject());
};
const load = async (req: Request) => {
  const n = await NoteModel.findById(req.params.id);
  if (!n) throw notFound();
  if (!can.writeNotes(req.actor, String(n.team))) throw forbidden();
  return n;
};
export const editNote = async (req: Request) => {
  const n = await load(req);
  checkText(req.body.text);
  n.text = req.body.text;
  n.editedAt = new Date();
  await n.save();
  announce('notes', [String(n.team)]);
};
export const deleteNote = async (req: Request) => {
  const n = await load(req);
  await n.deleteOne();
  announce('notes', [String(n.team)]);
};
export const clearDay = async (req: Request) => {
  const { team, date } = req.query as { team: string; date: string };
  if (!can.writeNotes(req.actor, team)) throw forbidden();
  await NoteModel.deleteMany({ team, date });
  announce('notes', [team]);
};
