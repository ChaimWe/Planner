import { Router } from 'express';
import * as c from '../controllers/me.controllers';
import { handle, requirePerson, requireSession } from '../middlewares/auth';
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
  '/tours',
  requirePerson,
  validate({
    body: Joi.object({ id: Joi.string().valid('home', 'assign', 'excel', 'config', 'first-steps').required() }),
  }),
  handle(c.tourSeen),
);
