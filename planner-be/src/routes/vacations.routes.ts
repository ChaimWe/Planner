import { Router } from 'express';
import { handle } from '../middlewares/auth';
import { rateLimit } from '../middlewares/security';
import { validate } from '../middlewares/validate';
import * as vacations from '../services/vacations.service';
import { Joi, date, id, idList, idParam, text, time } from '../utils/schemas';

export const vacationsRouter = Router();
vacationsRouter.get(
  '/',
  validate({ query: Joi.object({ teams: idList }) }),
  handle((r) => vacations.list(r.actor, r.query.teams as unknown as string[] | undefined)),
);
vacationsRouter.post(
  '/',
  rateLimit(30, 3600),
  validate({
    body: Joi.object({
      team: id.required(),
      shift: id.allow(null).default(null),
      description: text(300).allow('').default(''),
      startDate: date.required(),
      endDate: date.required(),
      startTime: time.allow(null).default(null),
      endTime: time.allow(null).default(null),
    }),
  }),
  handle((r) => vacations.request(r.actor, r.body)),
);
vacationsRouter.put(
  '/:id/status',
  validate({
    params: idParam,
    body: Joi.object({ status: Joi.string().valid('pending', 'approved', 'rejected').required() }),
  }),
  handle((r) => vacations.decide(r.actor, r.params.id, r.body.status)),
);
