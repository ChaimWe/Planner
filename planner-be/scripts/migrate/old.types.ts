// The documents of the old system, as its models wrote them. Nearly everything is optional: the old database refused little.
import type { Id } from '../../src/types/types';

export interface OldUser {
  _id: Id;
  username?: string;
  name?: string;
  workId?: string;
  phone?: string;
  gender?: string;
  level?: string;
  endDate?: Date | string | null;
  profession?: string;
  section?: string | null;
  role?: string;
  active?: boolean;
  isonCall?: boolean;
  isMonitor?: boolean;
  teamViewPermissions?: Id[];
  archive?: { team?: Id; state?: boolean }[];
  activeDates?: { team?: Id; date?: Date[] }[];
  vacationGroup?: string;
  vacationType?: string;
  vacationGroupIndex?: number;
  vacationTypeVersion?: number;
  updatedAt?: Date;
}
export interface OldTeam {
  _id: Id;
  name?: string;
  section?: string;
  type?: string;
  members?: Id[];
  display?: { date?: Date | null; active?: boolean };
  permitTaskAssign?: boolean;
  isVisibleValue?: boolean;
}
export interface OldDepartment {
  _id: Id;
  name?: string;
  section?: string;
  subject?: string;
  teams?: Id[];
  color?: string;
}
export interface OldShift {
  _id: Id;
  title?: string;
  notes?: string | null;
  type?: string;
  color?: string | null;
  startTime?: string;
  endTime?: string;
  isFullDay?: boolean;
  daysOfWeek?: string[];
  blocked?: boolean;
  team?: Id[];
  isActive?: boolean;
  archives?: boolean;
  prioritization?: number;
  nonRecurring?: boolean;
  isOperational?: boolean;
  isDepartment?: boolean;
  dailyTasks?: { day?: string; tasks?: string[] }[];
  scaleValue?: number;
  section?: string;
  issection?: boolean;
  staffing?: number;
  updatedAt?: Date;
}
export interface OldTask {
  task?: string;
  completed?: boolean;
}
export interface OldSlot {
  _id: Id;
  users?: Id[];
  date?: Date;
  shift?: Id;
  teamLeadNote?: string;
  globalTasks?: OldTask[];
  departmentResponsible?: Id | null;
}
export interface OldSlotTask {
  _id: Id;
  slotId?: Id;
  taskByUser?: { user?: Id; tasks?: OldTask[] }[];
}
export interface OldNotification {
  _id: Id;
  date?: Date;
  team?: Id;
  messages?: string[];
}
export interface OldVacation {
  _id: Id;
  title?: string;
  description?: string;
  startDate?: Date;
  endDate?: Date;
  startTime?: string;
  endTime?: string;
  requestedBy?: Id;
  teamId?: Id;
  status?: string;
  createdAt?: Date;
}
export interface OldTable {
  _id: Id;
  name?: string;
  createdBy?: Id;
  teams?: Id[];
  groups?: { name?: string; shifts?: Id[] }[];
  isBlock?: boolean;
}
export interface OldRequest {
  _id: Id;
  fullname?: string;
  username?: string;
  workId?: string;
  role?: string;
  teamName?: string;
  cause?: string;
  status?: string;
}

/** Each part of the old data and the collection it was kept in. */
export const OLD_COLLECTIONS = {
  users: 'users',
  teams: 'teams',
  departments: 'departments',
  shifts: 'shifts',
  slots: 'slots',
  slotTasks: 'slottasks',
  notifications: 'notifications',
  vacations: 'vacationrequests',
  tables: 'interteamtables',
  requests: 'request_registers',
} as const;
export interface OldData {
  users: OldUser[];
  teams: OldTeam[];
  departments: OldDepartment[];
  shifts: OldShift[];
  slots: OldSlot[];
  slotTasks: OldSlotTask[];
  notifications: OldNotification[];
  vacations: OldVacation[];
  tables: OldTable[];
  requests: OldRequest[];
}
