import { Router } from 'express';
import * as c from '../controllers/duty.controllers';
import { handle } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import { Joi, date, id, text, username } from '../utils/schemas';

export const dutyRouter = Router();
dutyRouter.get(
  '/',
  validate({ query: Joi.object({ from: date.required(), to: date.required() }) }),
  handle(c.readDuty),
);
dutyRouter.get('/candidates', validate({ query: Joi.object({ shift: id.required() }) }), handle(c.dutyCandidates));
dutyRouter.put(
  '/',
  validate({
    body: Joi.object({
      shift: id.required(),
      date: date.required(),
      department: id.allow(null).default(null),
      people: Joi.array()
        .items(Joi.object({ username: username.required(), name: text(60).required() }))
        .max(20)
        .default([]),
    }),
  }),
  handle(c.setDuty),
);
