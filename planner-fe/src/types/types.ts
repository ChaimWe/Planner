export type Role =
  | 'visitor'
  | 'readonly'
  | 'taskAssigner'
  | 'readonlyLead'
  | 'teamLead'
  | 'departmentLead'
  | 'departmentHead'
  | 'seniorManager'
  | 'admin';
export type Kind = 'shift' | 'chore' | 'absence';
export type Scope = 'team' | 'department' | 'section';
export type SystemCode =
  | 'vacation'
  | 'vacationReturn'
  | 'leaveNoon'
  | 'leaveMorning'
  | 'leaveWeekly'
  | 'nightDuty'
  | 'dutyMorning'
  | 'dutyEvening'
  | 'dutyNight'
  | 'dutyGeneral'
  | 'dutyField'
  | 'contactLead'
  | 'nightLead';
export type Track =
  | 'three-a'
  | 'three-b'
  | 'three-c'
  | 'two-a'
  | 'two-b'
  | 'four-a-early'
  | 'four-b-early'
  | 'four-a-late'
  | 'four-b-late'
  | 'weekly';

export const SECTIONS = ['אזור ראשי', 'אזור 1', 'אזור 2', 'אזור 3', 'אזור 4', 'אזור 5', 'אזור 6', 'אזור 7', 'אחר'];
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
];
export const TEAM_TYPES = ['web', 'סוג 1', 'סוג 2', 'סוג 3', 'סוג 4', 'סוג 5', 'סוג 6', 'סוג 7'];

export interface Contact {
  support: string;
  product: string;
  accessibility: string;
  operator: string;
}
export interface Config {
  termsVersion: string;
  contact: Contact;
  local: boolean;
  idleMinutes: number;
}
export interface Visitor {
  visitor: true;
  username: string;
  config: Config;
}
export interface Me {
  visitor: false;
  id: string;
  username: string;
  name: string;
  phone: string;
  isMonitor: boolean;
  role: Role;
  allTeams: boolean;
  roles: Role[];
  consent: { version: string; at: string } | null;
  tours: string[];
  config: Config;
}
export interface PersonLite {
  id: string;
  name: string;
  username: string;
  phone?: string;
  workId?: string;
}
export interface Team {
  id: string;
  name: string;
  section: string;
  type: string;
  department: string | null;
  viewLock: { active: boolean; from: string | null };
  showBalance: boolean;
  allowTaskAssign: boolean;
}
export interface Shift {
  id: string;
  title: string;
  notes: string;
  kind: Kind;
  scope: Scope;
  teams: string[];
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
  archivedAt: string | null;
}
export interface Task {
  id: string;
  person: string | null;
  text: string;
  done: boolean;
}
export interface Assignment {
  id: string;
  shift: string;
  date: string;
  teams: string[];
  people: string[];
  leadNote: string;
  tasks: Task[];
  department: string | null;
}
export interface Roster {
  assignments: Assignment[];
  shifts: Shift[];
  people: PersonLite[];
}
export interface Member {
  id: string;
  person: PersonLite;
  team: string;
  role: 'readonly' | 'teamLead';
  profession: string;
  section: string;
  active: boolean;
  onCall: boolean;
  activeDates: string[];
  archivedAt: string | null;
  track: Track | null;
  nextLeave: string | null;
  takenDates: string[];
}
export interface Manager {
  id: string;
  person: PersonLite;
  role: Role;
  everyTeam: boolean;
  active: boolean;
  archivedAt: string | null;
  profession: string;
  section: string;
}
export interface Note {
  id: string;
  team: string;
  date: string;
  text: string;
  author: string | null;
  authorName: string;
  createdAt: string;
  editedAt: string | null;
}
export interface Vacation {
  id: string;
  person: string;
  personName: string;
  team: string;
  teamName: string;
  shift: string | null;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  status: 'pending' | 'approved' | 'rejected';
  decidedByName: string;
  decidedAt: string | null;
  createdAt: string;
  mayDecide: boolean;
}
export interface Department {
  id: string;
  name: string;
  section: string;
  subject: string;
  color: string;
  teams: (Pick<Team, 'id' | 'name' | 'section' | 'type'> & { people: number })[];
}
export interface TableView {
  id: string;
  name: string;
  view: 'screen' | 'grid';
  teams: string[];
  groups: { name: string; shifts: string[] }[];
  createdBy: string | null;
  mayChange: boolean;
}
export interface JoinRequest {
  id: string;
  username: string;
  fullName: string;
  workId: string;
  role: string;
  teamName: string;
  reason: string;
  status: 'progress' | 'confirm' | 'canceled';
  createdAt: string;
}
export interface Report {
  id: string;
  kind: 'note' | 'task' | 'leadNote' | 'vacation';
  text: string;
  reason: string;
  status: 'open' | 'closed';
  createdAt: string;
  reporterName: string;
  teamName: string;
}
export interface DutyTeam {
  id: string;
  name: string;
  type: string;
  night: { date: string; people: string[] }[];
}
export interface Duty {
  shifts: (Shift & { mayEdit: boolean })[];
  duties: { shift: string; date: string; people: string[]; department: string | null }[];
  departments: { id: string; name: string; color: string; teams: DutyTeam[] }[];
  /** Teams outside these departments that have someone on night duty. */ others: DutyTeam[];
  people: PersonLite[];
}
export interface Overview {
  departments: Department[];
  members: {
    person: string;
    team: string;
    profession: string;
    onCall: boolean;
    activeDates: string[];
    gender: 'male' | 'female' | null;
    level: string | null;
    endDate: string | null;
  }[];
  assignments: { date: string; teams: string[]; people: string[]; kind: Kind; operational: boolean }[];
}
export type Topic =
  | 'assignments'
  | 'shifts'
  | 'members'
  | 'teams'
  | 'notes'
  | 'vacations'
  | 'tables'
  | 'departments'
  | 'joinRequests'
  | 'reports';
