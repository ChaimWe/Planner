import { Router } from 'express';
import { handle } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import * as s from '../services/assignments.service';
import { Joi, date, id, idParam, range, text } from '../utils/schemas';

const change = Joi.object({
  op: Joi.string().valid('add', 'remove').required(),
  shift: id.required(),
  date: date.required(),
  person: id.required(),
});
const taskParam = Joi.object({ id: id.required(), task: id.required() });

export const assignmentsRouter = Router();
assignmentsRouter.get(
  '/',
  validate({ query: range }),
  handle((r) => {
    const q = r.query as unknown as { from: string; to: string; teams?: string[] };
    return s.readRange(r.actor, q.from, q.to, q.teams);
  }),
);
assignmentsRouter.post(
  '/changes',
  validate({ body: Joi.object({ changes: Joi.array().items(change).min(1).max(300).required() }) }),
  handle((r) => s.applyChanges(r.actor, r.body.changes)),
);
assignmentsRouter.post(
  '/',
  validate({
    body: Joi.object({ shift: id.required(), dates: Joi.array().items(date).min(1).max(31).unique().required() }),
  }),
  handle((r) => s.openEmpty(r.actor, r.body.shift, r.body.dates)),
);
assignmentsRouter.delete(
  '/:id',
  validate({ params: idParam }),
  handle((r) => s.removeAssignment(r.actor, r.params.id)),
);
assignmentsRouter.put(
  '/:id/lead-note',
  validate({ params: idParam, body: Joi.object({ text: text(50).allow('').required() }) }),
  handle((r) => s.setLeadNote(r.actor, r.params.id, r.body.text)),
);
assignmentsRouter.post(
  '/:id/tasks',
  validate({
    params: idParam,
    body: Joi.object({ text: text(30).min(1).required(), person: id.allow(null).default(null) }),
  }),
  handle((r) => s.addTask(r.actor, r.params.id, r.body.text, r.body.person)),
);
assignmentsRouter.patch(
  '/:id/tasks/:task',
  validate({ params: taskParam, body: Joi.object({ text: text(30).min(1), done: Joi.boolean() }).min(1) }),
  handle((r) => s.changeTask(r.actor, r.params.id, r.params.task, r.body)),
);
assignmentsRouter.delete(
  '/:id/tasks/:task',
  validate({ params: taskParam }),
  handle((r) => s.removeTask(r.actor, r.params.id, r.params.task)),
);
