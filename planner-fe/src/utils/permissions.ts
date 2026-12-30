import type { Kind, Me, Role, Scope, Team } from '../types/types';

/** The same table as the server's policy. The server decides; this only hides what it would refuse. */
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
export const ROLE_NAMES: Record<Role, string> = {
  visitor: 'אורח',
  readonly: 'חבר צוות',
  teamLead: 'ראש צוות',
  taskAssigner: 'משבץ מטלות',
  departmentLead: 'ראש מחלקה',
  departmentHead: 'אחראי מחלקות',
  seniorManager: 'מנהל בכיר',
  readonlyLead: 'צופה',
  admin: 'אדמין',
};
type Who = Pick<Me, 'role'> | null | undefined;
export const isLead = (me: Who) => Boolean(me) && LEVEL[me!.role] >= 2;
export const isOverTeams = (me: Who) => Boolean(me) && LEVEL[me!.role] >= 3;
export const isAdmin = (me: Who) => me?.role === 'admin';
export const canAssign = (me: Who, kind: Kind, team?: Pick<Team, 'allowTaskAssign'>) =>
  isLead(me) ||
  (kind === 'chore' && (me?.role === 'taskAssigner' || (me?.role === 'readonly' && Boolean(team?.allowTaskAssign))));
export const canManageTasks = (me: Who) => isLead(me);
export const canManageShift = (me: Who, scope: Scope) =>
  scope === 'section' ? isAdmin(me) : scope === 'department' ? isOverTeams(me) : isLead(me);
export const canSetWeight = (me: Who) => me?.role === 'teamLead' || me?.role === 'admin';
export const canDecideVacation = (me: Who) => isLead(me) && !isAdmin(me);
export const canGiveRole = (me: Who, role: Role) => isLead(me) && LEVEL[me!.role] >= LEVEL[role];
/** Screens of a team lead: assigning, table, settings, users and statistics are read by viewers too. */
export const seesManagement = (me: Who) => isLead(me) || me?.role === 'readonlyLead';
