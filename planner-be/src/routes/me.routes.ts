import { Router } from 'express';
import * as c from '../controllers/me.controllers';
import { handle, requirePerson, requireSession } from '../middlewares/auth';
import { rateLimit } from '../middlewares/security';
import { validate } from '../middlewares/validate';
import { Joi } from '../utils/schemas';
import { ROLES } from '../types/types';

export const meRouter = Router();
meRouter.get('/', requireSession, handle(c.me));
meRouter.put(
  '/role',
  requirePerson,
  validate({
    body: Joi.object({
      role: Joi.string()
        .valid(...ROLES)
        .required(),
    }),
  }),
  handle(c.chooseRole),
);
meRouter.put(
  '/consent',
  requirePerson,
  validate({ body: Joi.object({ version: Joi.string().required() }) }),
  handle(c.accept),
);
meRouter.put(
  '/tours',
  requirePerson,
  validate({
    body: Joi.object({ id: Joi.string().valid('home', 'assign', 'excel', 'config', 'first-steps').required() }),
  }),
  handle(c.tourSeen),
);
meRouter.get('/data', requirePerson, rateLimit(10, 3600), handle(c.myData));
meRouter.delete('/', requirePerson, rateLimit(5, 3600), handle(c.eraseMe));
