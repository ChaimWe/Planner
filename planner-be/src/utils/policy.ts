import type { Actor, Kind, Role, Scope, SystemCode, Team } from '../types/types';

/** Every permission of the system. Nothing else in the code compares roles. */
export const LEVEL: Record<Role, number> = {
  visitor: 0,
  readonly: 1,
  taskAssigner: 1,
  readonlyLead: 1,
  teamLead: 2,
  departmentLead: 3,
  departmentHead: 4,
  seniorManager: 5,
  admin: 6,
};

/** Who changes what belongs to a team: its lead, and the admin, who fixes things. The roles above only look. */
const EDITORS: Role[] = ['teamLead', 'admin'];
const LEADS: Role[] = ['teamLead', 'departmentLead', 'departmentHead', 'seniorManager', 'admin'];
const OVER_TEAMS: Role[] = ['departmentLead', 'departmentHead', 'seniorManager', 'admin'];
type TeamFlags = Pick<Team, 'allowTaskAssign'>;

const has = (roles: Role[], actor: Actor) => roles.includes(actor.role);
export const seesTeam = (actor: Actor, teamId: string) =>
  actor.role !== 'visitor' && (actor.all || actor.teams.includes(teamId));

export const can = {
  assign: (a: Actor, teamId: string, kind: Kind, team: TeamFlags) =>
    seesTeam(a, teamId) &&
    (has(EDITORS, a) ||
      (kind === 'chore' && (a.role === 'taskAssigner' || (a.role === 'readonly' && team.allowTaskAssign)))),
  manageTasks: (a: Actor, teamId: string) => seesTeam(a, teamId) && has(EDITORS, a),
  writeLeadNote: (a: Actor, teamId: string) => seesTeam(a, teamId) && has(EDITORS, a),
  writeNotes: (a: Actor, teamId: string) => seesTeam(a, teamId) && has(EDITORS, a),
  manageShift: (a: Actor, scope: Scope, teamIds: string[]) => {
    if (scope === 'section') return a.role === 'admin';
    if (!teamIds.length || !teamIds.every((id) => seesTeam(a, id))) return false;
    return has(scope === 'department' ? OVER_TEAMS : EDITORS, a);
  },
  setWeight: (a: Actor) => has(EDITORS, a),
  deleteForever: (a: Actor) => a.role === 'admin',
  manageMembers: (a: Actor, teamId: string) => seesTeam(a, teamId) && has(EDITORS, a),
  /** Nobody gives a role above their own; admin is given by admin only. */
  giveRole: (a: Actor, role: Role) => has(EDITORS, a) && LEVEL[a.role] >= LEVEL[role],
  editTeamSettings: (a: Actor, teamId: string) => seesTeam(a, teamId) && has(EDITORS, a),
  administer: (a: Actor) => a.role === 'admin',
  readTables: (a: Actor) => has(LEADS, a),
  manageTables: (a: Actor) => has(OVER_TEAMS, a),
  decideVacation: (a: Actor, teamId: string) => seesTeam(a, teamId) && has(EDITORS, a),
  seePhones: (a: Actor) => LEVEL[a.role] >= 2,
  readDuty: (a: Actor) => has(LEADS, a),
  editDuty: (a: Actor, system: SystemCode | null) => {
    if (a.role === 'admin') return true;
    switch (system) {
      case 'dutyMorning':
      case 'dutyEvening':
      case 'dutyNight':
      case 'dutyGeneral':
      case 'dutyField':
        return has(['seniorManager', 'departmentHead', 'departmentLead'], a);
      case 'contactLead':
        return has(['seniorManager', 'departmentHead', 'departmentLead', 'teamLead'], a);
      case 'nightLead':
        return a.isMonitor || has(['seniorManager', 'departmentHead', 'departmentLead'], a);
      default:
        return false;
    }
  },
};
