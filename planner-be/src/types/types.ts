import type { Types } from 'mongoose';

export const ROLES = [
  'visitor',
  'readonly',
  'taskAssigner',
  'readonlyLead',
  'teamLead',
  'departmentLead',
  'departmentHead',
  'seniorManager',
  'admin',
] as const;
export type Role = (typeof ROLES)[number];
export const GRANT_ROLES = ['taskAssigner', 'readonlyLead', 'departmentLead', 'departmentHead'] as const;
export type GrantRole = (typeof GRANT_ROLES)[number];
export const GLOBAL_ROLES = ['seniorManager', 'admin'] as const;
export type GlobalRole = (typeof GLOBAL_ROLES)[number];
export const MEMBER_ROLES = ['readonly', 'teamLead'] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export const SECTIONS = [
  'אזור ראשי',
  'אזור 1',
  'אזור 2',
  'אזור 3',
  'אזור 4',
  'אזור 5',
  'אזור 6',
  'אזור 7',
  'אחר',
] as const;
export const MAIN_SECTION = SECTIONS[0];
export const PROFESSIONS = [
  'מקצוע 1',
  'מקצוע 2',
  'מקצוע 3',
  'מקצוע 4',
  'מקצוע 5',
  'מקצוע 6',
  'מקצוע 7',
  'מקצוע 8',
  'מקצוע 9',
  'מקצוע 10',
  'אחר',
] as const;
export const TEAM_TYPES = ['web', 'סוג 1', 'סוג 2', 'סוג 3', 'סוג 4', 'סוג 5', 'סוג 6', 'סוג 7'] as const;

export const KINDS = ['shift', 'chore', 'absence'] as const;
export type Kind = (typeof KINDS)[number];
export const SCOPES = ['team', 'department', 'section'] as const;
export type Scope = (typeof SCOPES)[number];

/** What the system does with a shift. The old code compared Hebrew titles instead. */
export const SYSTEM_CODES = [
  'vacation',
  'vacationReturn',
  'leaveNoon',
  'leaveMorning',
  'leaveWeekly',
  'nightDuty',
  'dutyMorning',
  'dutyEvening',
  'dutyNight',
  'dutyGeneral',
  'dutyField',
  'contactLead',
  'nightLead',
] as const;
export type SystemCode = (typeof SYSTEM_CODES)[number];

export const VACATION_TRACKS = [
  'three-a',
  'three-b',
  'three-c',
  'two-a',
  'two-b',
  'four-a-early',
  'four-b-early',
  'four-a-late',
  'four-b-late',
  'weekly',
] as const;
export type VacationTrack = (typeof VACATION_TRACKS)[number];

export type Id = Types.ObjectId;

export interface Person {
  _id: Id;
  username: string;
  name: string;
  workId?: string;
  phone?: string;
  gender?: 'male' | 'female' | null;
  level?: string;
  endDate?: string | null;
  isMonitor: boolean;
  globalRoles: GlobalRole[];
  consent?: { version: string; at: Date } | null;
  /** Guided tours already seen, so they do not start again. */ tours: string[];
}
export interface Member {
  _id: Id;
  person: Id;
  team: Id;
  role: MemberRole;
  profession: string;
  section: string;
  active: boolean;
  onCall: boolean;
  activeDates: string[];
  archivedAt: Date | null;
  track: VacationTrack | null;
  /** Vacations were written up to this date; the weekly job goes on from here. */ filledTo: string | null;
}
export interface Grant {
  _id: Id;
  person: Id;
  role: GrantRole;
  teams: Id[];
  archivedAt: Date | null;
  active: boolean;
}
export interface Team {
  _id: Id;
  name: string;
  section: string;
  type: string;
  department: Id | null;
  viewLock: { active: boolean; from: string | null };
  showBalance: boolean;
  allowTaskAssign: boolean;
}
export interface Department {
  _id: Id;
  name: string;
  section: string;
  subject: string;
  color: string;
}
export interface Shift {
  _id: Id;
  title: string;
  notes: string;
  kind: Kind;
  scope: Scope;
  teams: Id[];
  section: string | null;
  color: string;
  startTime: string;
  endTime: string;
  fullDay: boolean;
  weekdays: number[];
  optional: boolean;
  operational: boolean;
  locked: boolean;
  order: number;
  staffing: number;
  weight: number;
  dailyTasks: { weekday: number; tasks: string[] }[];
  system: SystemCode | null;
  archivedAt: Date | null;
}
export interface Task {
  _id: Id;
  person: Id | null;
  text: string;
  done: boolean;
}
export interface Assignment {
  _id: Id;
  shift: Id;
  date: string;
  teams: Id[];
  people: Id[];
  leadNote: string;
  tasks: Task[];
  department: Id | null;
}
export interface Note {
  _id: Id;
  team: Id;
  date: string;
  text: string;
  author: Id | null;
  createdAt: Date;
  editedAt: Date | null;
}
export interface Vacation {
  _id: Id;
  person: Id;
  team: Id;
  shift: Id | null;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  status: 'pending' | 'approved' | 'rejected';
  decidedBy: Id | null;
  decidedAt: Date | null;
  createdAt: Date;
}
export interface TableView {
  _id: Id;
  name: string;
  view: 'screen' | 'grid';
  teams: Id[];
  groups: { name: string; shifts: Id[] }[];
  createdBy: Id | null;
}
export interface JoinRequest {
  _id: Id;
  username: string;
  fullName: string;
  workId: string;
  role: string;
  teamName: string;
  reason: string;
  status: 'progress' | 'confirm' | 'canceled';
  createdAt: Date;
}
export interface Report {
  _id: Id;
  kind: 'note' | 'task' | 'leadNote' | 'vacation';
  target: string;
  text: string;
  team: Id;
  reason: string;
  reporter: Id;
  status: 'open' | 'closed';
  createdAt: Date;
}

export interface Actor {
  personId: string;
  username: string;
  role: Role;
  /** Teams this role covers. Empty with `all` true means every team. */
  teams: string[];
  all: boolean;
  isMonitor: boolean;
}
