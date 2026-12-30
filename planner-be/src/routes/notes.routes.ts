import { Router } from 'express';
import * as c from '../controllers/notes.controllers';
import { handle } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import { Joi, date, id, idParam, range, text } from '../utils/schemas';

const body = text(500).min(1).required();
export const notesRouter = Router();
notesRouter.get('/', validate({ query: range }), handle(c.listNotes));
notesRouter.post(
  '/',
  validate({ body: Joi.object({ team: id.required(), date: date.required(), text: body }) }),
  handle(c.addNote),
);
notesRouter.delete(
  '/',
  validate({ query: Joi.object({ team: id.required(), date: date.required() }) }),
  handle(c.clearDay),
);
notesRouter.patch('/:id', validate({ params: idParam, body: Joi.object({ text: body }) }), handle(c.editNote));
notesRouter.delete('/:id', validate({ params: idParam }), handle(c.deleteNote));
