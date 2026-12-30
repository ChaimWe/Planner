import type { SessionData } from 'express-session';
import type { Types } from 'mongoose';
import { GrantModel, MemberModel, PersonModel, TeamModel } from '../models';
import type { Actor, Person, Role } from '../types/types';
import { AppError } from '../utils/errors';
import { LEVEL } from '../utils/policy';

export interface RoleOption {
  role: Role;
  teams: string[];
  all: boolean;
}

/** The roles a person really has, highest first. */
export const rolesOf = async (personId: string | Types.ObjectId, globalRoles: string[] = []): Promise<RoleOption[]> => {
  const [members, grants] = await Promise.all([
    MemberModel.find({ person: personId, archivedAt: null, active: true }).lean(),
    GrantModel.find({ person: personId, archivedAt: null, active: true }).lean(),
  ]);
  const roles: RoleOption[] = globalRoles.map((role) => ({ role: role as Role, teams: [], all: true }));
  for (const g of grants) if (g.teams.length) roles.push({ role: g.role, teams: g.teams.map(String), all: false });
  const lead = members.filter((m) => m.role === 'teamLead').map((m) => String(m.team));
  if (lead.length) roles.push({ role: 'teamLead', teams: lead, all: false });
  // A lead who also works shifts can look at the site as a worker of the same team.
  if (members.length) roles.push({ role: 'readonly', teams: members.map((m) => String(m.team)), all: false });
  return roles.sort((a, b) => LEVEL[b.role] - LEVEL[a.role]);
};

export const actorOf = async (s: Partial<SessionData>): Promise<Actor> => {
  const visitor: Actor = {
    personId: '',
    username: s.username ?? '',
    role: 'visitor',
    teams: [],
    all: false,
    isMonitor: false,
  };
  if (!s.username) throw new AppError('NOT_SIGNED_IN', 401);
  const person = await PersonModel.findOne({ username: s.username }).lean();
  if (!person) return visitor;
  const roles = await rolesOf(person._id, person.globalRoles);
  if (!roles.length) return visitor;
  const chosen = roles.find((r) => r.role === s.role) ?? roles[0];
  return {
    personId: String(person._id),
    username: person.username,
    role: chosen.role,
    teams: chosen.teams,
    all: chosen.all,
    isMonitor: person.isMonitor,
  };
};

/** What other people may read about a person. The phone number is for leads and up. */
export const publicPerson = (p: Person, withPhone: boolean) => ({
  id: String(p._id),
  name: p.name,
  username: p.username,
  ...(withPhone ? { phone: p.phone ?? '', workId: p.workId ?? '' } : {}),
});

export const findOrCreatePerson = async (input: {
  username: string;
  name: string;
  workId?: string;
  phone?: string;
}) => {
  const found = await PersonModel.findOne({ username: input.username.toLowerCase().trim() });
  if (found) return found;
  return PersonModel.create(input);
};

export const teamsFilter = async (actor: Actor, asked?: string[]) => {
  if (!asked?.length)
    return actor.all ? (await TeamModel.find().select('_id').lean()).map((t) => String(t._id)) : actor.teams;
  if (!actor.all && asked.some((t) => !actor.teams.includes(t))) throw new AppError('FORBIDDEN', 403);
  return asked;
};
