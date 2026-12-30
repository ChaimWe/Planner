import { Router } from 'express';
import { overview } from '../controllers/admin.controllers';
import { handle } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import { Joi } from '../utils/schemas';

export const adminRouter = Router();
adminRouter.get(
  '/overview',
  validate({
    query: Joi.object({
      month: Joi.string()
        .pattern(/^\d{4}-(0[1-9]|1[0-2])$/)
        .required(),
    }),
  }),
  handle(overview),
);
