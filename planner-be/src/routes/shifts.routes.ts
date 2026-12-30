import { Router } from 'express';
import * as c from '../controllers/shifts.controllers';
import { handle } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import { KINDS, SCOPES, SECTIONS, SYSTEM_CODES } from '../types/types';
import { Joi, color, id, idList, idParam, text, time } from '../utils/schemas';

const fields = {
  title: text(25).min(1),
  notes: text(30).allow(''),
  color,
  startTime: time,
  endTime: time,
  fullDay: Joi.boolean(),
  weekdays: Joi.array().items(Joi.number().integer().min(0).max(6)).unique(),
  optional: Joi.boolean(),
  operational: Joi.boolean(),
  staffing: Joi.number().integer().min(0).max(30),
  weight: Joi.number().valid(0, 0.5, 1, 1.5, 2),
  teams: Joi.array().items(id).unique().max(200),
};
const create = Joi.object({
  ...fields,
  title: fields.title.required(),
  color: color.required(),
  startTime: time.required(),
  endTime: time.required(),
  kind: Joi.string()
    .valid(...KINDS)
    .required(),
  scope: Joi.string()
    .valid(...SCOPES)
    .default('team'),
  section: Joi.string()
    .valid(...SECTIONS)
    .allow(null),
  system: Joi.string()
    .valid(...SYSTEM_CODES)
    .allow(null),
  teams: fields.teams.default([]),
  weekdays: fields.weekdays.default([]),
});
const tasks = Joi.object({
  dailyTasks: Joi.array()
    .items(
      Joi.object({
        weekday: Joi.number().integer().min(0).max(6).required(),
        tasks: Joi.array().items(text(60).min(1)).max(30).required(),
      }),
    )
    .max(7)
    .required(),
});

export const shiftsRouter = Router();
shiftsRouter.get(
  '/',
  validate({ query: Joi.object({ teams: idList, archived: Joi.boolean(), scope: Joi.string().valid('section') }) }),
  handle(c.listShifts),
);
shiftsRouter.post('/', validate({ body: create }), handle(c.createShift));
shiftsRouter.put(
  '/order',
  validate({ body: Joi.object({ team: id.required(), ids: Joi.array().items(id).unique().max(200).required() }) }),
  handle(c.orderShifts),
);
shiftsRouter.patch('/:id', validate({ params: idParam, body: Joi.object(fields).min(1) }), handle(c.updateShift));
shiftsRouter.put('/:id/daily-tasks', validate({ params: idParam, body: tasks }), handle(c.setDailyTasks));
shiftsRouter.put(
  '/:id/archived',
  validate({ params: idParam, body: Joi.object({ archived: Joi.boolean().required() }) }),
  handle(c.archiveShift),
);
shiftsRouter.delete('/:id', validate({ params: idParam }), handle(c.deleteShift));
