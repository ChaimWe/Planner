import { Joi, date, text, username } from './schemas';
import { GLOBAL_ROLES, GRANT_ROLES, MEMBER_ROLES, PROFESSIONS, SECTIONS, VACATION_TRACKS } from '../types/types';

/** The fields of a member and of a management role, used by the addresses of teams, members and managers. */
export const memberFields = {
  username,
  name: text(60).min(2),
  workId: Joi.string()
    .trim()
    .pattern(/^\d{0,7}$/)
    .allow(''),
  phone: text(20).allow(''),
  role: Joi.string().valid(...MEMBER_ROLES),
  profession: Joi.string().valid(...PROFESSIONS),
  section: Joi.string().valid(...SECTIONS),
  active: Joi.boolean(),
  onCall: Joi.boolean(),
  activeDates: Joi.array().items(date).unique().max(400),
  track: Joi.string()
    .valid(...VACATION_TRACKS)
    .allow(null),
};
export const managerRole = Joi.string().valid(...GRANT_ROLES, ...GLOBAL_ROLES);
