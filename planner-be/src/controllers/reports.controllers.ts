import type { Request } from 'express';
import { AssignmentModel, NoteModel, PersonModel, ReportModel, TeamModel, VacationModel } from '../models';
import { forbidden, notFound } from '../utils/errors';
import { can, seesTeam } from '../utils/policy';
import { announce } from '../services/realtime.service';
import { toDto } from '../utils/dto';

/** Iron rule 13. The text is read from the database, so nobody can report words that were never written. */
export const report = async (req: Request) => {
  const { kind, target, reason } = req.body as {
    kind: 'note' | 'task' | 'leadNote' | 'vacation';
    target: string;
    reason: string;
  };
  let found: { team: string; text: string } | null = null;
  if (kind === 'note') {
    const n = await NoteModel.findById(target).lean();
    if (n) found = { team: String(n.team), text: n.text };
  }
  if (kind === 'leadNote') {
    const a = await AssignmentModel.findById(target).lean();
    if (a?.leadNote) found = { team: String(a.teams[0]), text: a.leadNote };
  }
  if (kind === 'task') {
    const a = await AssignmentModel.findOne({ 'tasks._id': target }).lean();
    const t = a?.tasks.find((x) => String(x._id) === target);
    if (a && t)
      found = { team: String(a.teams.find((x) => seesTeam(req.actor, String(x))) ?? a.teams[0]), text: t.text };
  }
  if (kind === 'vacation') {
    const v = await VacationModel.findById(target).lean();
    if (v?.description) found = { team: String(v.team), text: v.description };
  }
  if (!found) throw notFound();
  if (!seesTeam(req.actor, found.team)) throw forbidden();
  await ReportModel.updateOne(
    { reporter: req.actor.personId, target },
    { $set: { kind, reason, ...found, status: 'open' } },
    { upsert: true },
  );
  announce('reports');
};
export const listReports = async (req: Request) => {
  if (!can.administer(req.actor)) throw forbidden();
  const rows = await ReportModel.find().sort({ status: -1, createdAt: -1 }).limit(200).lean();
  const [names, teams] = await Promise.all([
    PersonModel.find({ _id: { $in: rows.map((r) => r.reporter) } })
      .select('name')
      .lean(),
    TeamModel.find({ _id: { $in: rows.map((r) => r.team) } })
      .select('name')
      .lean(),
  ]);
  const by = (list: { _id: unknown; name: string }[], id: unknown) =>
    list.find((x) => String(x._id) === String(id))?.name ?? '';
  return rows.map((r) => ({ ...toDto(r), reporterName: by(names, r.reporter), teamName: by(teams, r.team) }));
};
/** Closes a report; `remove` also takes the text away. */
export const closeReport = async (req: Request) => {
  if (!can.administer(req.actor)) throw forbidden();
  const r = await ReportModel.findById(req.params.id);
  if (!r) throw notFound();
  if (req.body.remove) {
    if (r.kind === 'note') await NoteModel.deleteOne({ _id: r.target });
    if (r.kind === 'leadNote') await AssignmentModel.updateOne({ _id: r.target }, { leadNote: '' });
    if (r.kind === 'task')
      await AssignmentModel.updateOne({ 'tasks._id': r.target }, { $pull: { tasks: { _id: r.target } } });
    if (r.kind === 'vacation') await VacationModel.updateOne({ _id: r.target }, { description: '' });
    announce('notes', [String(r.team)]);
    announce('assignments', [String(r.team)]);
  }
  r.status = 'closed';
  await r.save();
  announce('reports');
};
