import { Router } from 'express';
import * as c from '../controllers/joinRequests.controllers';
import { handle, requirePerson, requireSession } from '../middlewares/auth';
import { rateLimit } from '../middlewares/security';
import { validate } from '../middlewares/validate';
import { Joi, idParam, text } from '../utils/schemas';

export const joinRequestsRouter = Router();
joinRequestsRouter.use(requireSession);
joinRequestsRouter.get('/mine', handle(c.myRequest));
joinRequestsRouter.post(
  '/',
  rateLimit(5, 3600),
  validate({
    body: Joi.object({
      fullName: text(60).min(2).required(),
      workId: Joi.string()
        .trim()
        .pattern(/^\d{0,7}$/)
        .allow('')
        .default(''),
      role: text(40).allow('').default(''),
      teamName: text(40).min(2).required(),
      reason: text(300).min(2).required(),
    }),
  }),
  handle(c.sendRequest),
);
joinRequestsRouter.get('/', requirePerson, handle(c.listRequests));
joinRequestsRouter.patch(
  '/:id',
  requirePerson,
  validate({
    params: idParam,
    body: Joi.object({ status: Joi.string().valid('progress', 'confirm', 'canceled').required() }),
  }),
  handle(c.setRequest),
);
joinRequestsRouter.delete('/:id', requirePerson, validate({ params: idParam }), handle(c.deleteRequest));
