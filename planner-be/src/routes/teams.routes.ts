import { Router } from 'express';
import * as c from '../controllers/teams.controllers';
import { handle } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import * as m from '../services/members.service';
import { teamsFilter } from '../services/people.service';
import { holidayVacations } from '../services/vacations.service';
import { managerRole, memberFields } from '../utils/memberSchemas';
import { Joi, date, id, idParam, text, username } from '../utils/schemas';
import { SECTIONS, TEAM_TYPES, VACATION_TRACKS } from '../types/types';

const team = {
  name: text(40).min(2),
  section: Joi.string().valid(...SECTIONS),
  type: Joi.string().valid(...TEAM_TYPES),
  department: id.allow(null),
  showBalance: Joi.boolean(),
  allowTaskAssign: Joi.boolean(),
  viewLock: Joi.object({ active: Joi.boolean().required(), from: date.allow(null) }),
};
const newMember = Joi.object({
  ...memberFields,
  username: username.required(),
  name: memberFields.name.required(),
  profession: memberFields.profession.required(),
  section: memberFields.section.required(),
  role: memberFields.role.default('readonly'),
  active: memberFields.active.default(true),
  onCall: memberFields.onCall.default(false),
  activeDates: memberFields.activeDates.default([]),
  track: memberFields.track.default(null),
});
const archivedQuery = Joi.object({ archived: Joi.boolean().default(false) });
const holiday = Joi.object({
  from: date.required(),
  to: date.required(),
  groups: Joi.array()
    .items(
      Joi.object({
        tracks: Joi.array()
          .items(Joi.string().valid(...VACATION_TRACKS))
          .min(1)
          .required(),
        days: Joi.array().items(date).min(1).max(60).required(),
        leaveDays: Joi.array().items(date).max(60).default([]),
      }),
    )
    .min(1)
    .max(10)
    .required(),
});

export const teamsRouter = Router();
teamsRouter.get('/', handle(c.listTeams));
teamsRouter.get(
  '/tracks',
  handle(async () => m.trackLeaves()),
);
teamsRouter.post(
  '/',
  validate({
    body: Joi.object({
      ...team,
      name: team.name.required(),
      section: team.section.required(),
      type: team.type.required(),
    }),
  }),
  handle(c.createTeam),
);
teamsRouter.patch('/:id', validate({ params: idParam, body: Joi.object(team).min(1) }), handle(c.updateTeam));
teamsRouter.delete('/:id', validate({ params: idParam }), handle(c.deleteTeam));
teamsRouter.post(
  '/:id/members',
  validate({ params: idParam, body: newMember }),
  handle((r) => m.addMember(r.actor, r.params.id, r.body)),
);
teamsRouter.get(
  '/:id/managers',
  validate({ params: idParam, query: archivedQuery }),
  handle(async (r) => {
    await teamsFilter(r.actor, [r.params.id]);
    return m.listManagers(r.actor, r.params.id, Boolean(r.query.archived));
  }),
);
teamsRouter.post(
  '/:id/managers',
  validate({
    params: idParam,
    body: Joi.object({
      username: username.required(),
      name: memberFields.name.required(),
      role: managerRole.required(),
    }),
  }),
  handle((r) => m.giveRole(r.actor, r.params.id, r.body)),
);
teamsRouter.post(
  '/:id/holiday-vacations',
  validate({ params: idParam, body: holiday }),
  handle((r) => holidayVacations(r.actor, r.params.id, r.body)),
);
