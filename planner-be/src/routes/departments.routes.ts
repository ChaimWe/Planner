import { Router } from 'express';
import * as c from '../controllers/departments.controllers';
import { handle } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import { Joi, color, id, idParam, text } from '../utils/schemas';
import { SECTIONS } from '../types/types';

const department = {
  name: text(40).min(2),
  section: Joi.string().valid(...SECTIONS),
  subject: text(60).allow(''),
  color,
  teams: Joi.array().items(id).unique().max(100),
};
export const departmentsRouter = Router();
departmentsRouter.get('/', handle(c.listDepartments));
departmentsRouter.post(
  '/',
  validate({
    body: Joi.object({
      ...department,
      name: department.name.required(),
      section: department.section.required(),
      color: color.required(),
      subject: department.subject.default(''),
      teams: department.teams.default([]),
    }),
  }),
  handle(c.createDepartment),
);
departmentsRouter.patch(
  '/:id',
  validate({ params: idParam, body: Joi.object(department).min(1) }),
  handle(c.updateDepartment),
);
departmentsRouter.delete('/:id', validate({ params: idParam }), handle(c.deleteDepartment));
