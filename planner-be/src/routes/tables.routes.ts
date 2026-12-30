import { Router } from 'express';
import * as c from '../controllers/tables.controllers';
import { handle } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import { Joi, date, id, idParam, text } from '../utils/schemas';

const view = Joi.string().valid('screen', 'grid').required();
const table = Joi.object({
  name: text(40).min(1).required(),
  view,
  teams: Joi.array().items(id).unique().min(1).max(100).required(),
  groups: Joi.array()
    .items(Joi.object({ name: text(40).min(1).required(), shifts: Joi.array().items(id).unique().min(1).required() }))
    .max(50)
    .default([]),
});
export const tablesRouter = Router();
tablesRouter.get('/', validate({ query: Joi.object({ view }) }), handle(c.listTables));
tablesRouter.get(
  '/:id/data',
  validate({ params: idParam, query: Joi.object({ from: date.required(), to: date.required() }) }),
  handle(c.readTable),
);
tablesRouter.post('/', validate({ body: table }), handle(c.createTable));
tablesRouter.put('/:id', validate({ params: idParam, body: table }), handle(c.updateTable));
tablesRouter.delete('/:id', validate({ params: idParam }), handle(c.deleteTable));
