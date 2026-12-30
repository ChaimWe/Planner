import mongoose from 'mongoose';
import { PersonModel } from './person.model';
import { MemberModel } from './member.model';
import { GrantModel } from './grant.model';
import { TeamModel } from './team.model';
import { DepartmentModel } from './department.model';
import { ShiftModel } from './shift.model';
import { AssignmentModel } from './assignment.model';
import { NoteModel } from './note.model';
import { VacationModel } from './vacation.model';
import { TableModel } from './table.model';
import { JoinRequestModel } from './joinRequest.model';
import { ReportModel } from './report.model';
import { SessionModel } from './session.model';

mongoose.set('strictQuery', true);

export {
  PersonModel,
  MemberModel,
  GrantModel,
  TeamModel,
  DepartmentModel,
  ShiftModel,
  AssignmentModel,
  NoteModel,
  VacationModel,
  TableModel,
  JoinRequestModel,
  ReportModel,
  SessionModel,
};
export const ALL_MODELS = [
  PersonModel,
  MemberModel,
  GrantModel,
  TeamModel,
  DepartmentModel,
  ShiftModel,
  AssignmentModel,
  NoteModel,
  VacationModel,
  TableModel,
  JoinRequestModel,
  ReportModel,
  SessionModel,
];
