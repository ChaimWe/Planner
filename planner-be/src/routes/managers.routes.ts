import { Router } from 'express';
import { handle } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import * as m from '../services/members.service';
import { managerRole, memberFields } from '../utils/memberSchemas';
import { Joi, id } from '../utils/schemas';

export const managersRouter = Router();
managersRouter.patch(
  '/:id',
  validate({
    params: Joi.object({
      id: Joi.string()
        .pattern(/^[0-9a-f]{24}(:(admin|seniorManager))?$/)
        .required(),
    }),
    body: Joi.object({
      team: id.required(),
      role: managerRole,
      name: memberFields.name,
      active: Joi.boolean(),
      archived: Joi.boolean(),
      remove: Joi.boolean(),
    }),
  }),
  handle((r) => m.changeRole(r.actor, r.params.id, r.body)),
);
