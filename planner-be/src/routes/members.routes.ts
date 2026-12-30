import { Router } from 'express';
import { handle } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import * as m from '../services/members.service';
import { teamsFilter } from '../services/people.service';
import { memberFields } from '../utils/memberSchemas';
import { Joi, idList, idParam } from '../utils/schemas';

export const membersRouter = Router();
membersRouter.get(
  '/',
  validate({ query: Joi.object({ teams: idList, archived: Joi.boolean().default(false) }) }),
  handle(async (r) => {
    const q = r.query as unknown as { teams?: string[]; archived: boolean };
    return m.listMembers(r.actor, await teamsFilter(r.actor, q.teams), q.archived);
  }),
);
membersRouter.patch(
  '/:id',
  validate({ params: idParam, body: Joi.object(memberFields).min(1) }),
  handle((r) => m.changeMember(r.actor, r.params.id, r.body)),
);
membersRouter.put(
  '/:id/archived',
  validate({ params: idParam, body: Joi.object({ archived: Joi.boolean().required() }) }),
  handle((r) => m.archiveMember(r.actor, r.params.id, r.body.archived)),
);
membersRouter.delete(
  '/:id',
  validate({ params: idParam }),
  handle((r) => m.deleteMember(r.actor, r.params.id)),
);
