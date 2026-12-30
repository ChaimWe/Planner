import { Router } from 'express';
import * as c from '../controllers/reports.controllers';
import { handle } from '../middlewares/auth';
import { rateLimit } from '../middlewares/security';
import { validate } from '../middlewares/validate';
import { Joi, id, idParam, text } from '../utils/schemas';

export const reportsRouter = Router();
reportsRouter.get('/', handle(c.listReports));
reportsRouter.post(
  '/',
  rateLimit(20, 3600),
  validate({
    body: Joi.object({
      kind: Joi.string().valid('note', 'task', 'leadNote', 'vacation').required(),
      target: id.required(),
      reason: text(200).allow('').default(''),
    }),
  }),
  handle(c.report),
);
reportsRouter.put(
  '/:id/closed',
  validate({ params: idParam, body: Joi.object({ remove: Joi.boolean().default(false) }) }),
  handle(c.closeReport),
);
