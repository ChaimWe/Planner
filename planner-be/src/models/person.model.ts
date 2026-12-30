import { Schema, model } from 'mongoose';
import { GLOBAL_ROLES, type Person } from '../types/types';
import { dateText } from './fields';

const person = new Schema<Person>({
  username: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 60 },
  name: { type: String, required: true, trim: true, maxlength: 60 },
  workId: { type: String, maxlength: 7 },
  phone: { type: String, maxlength: 20 },
  gender: { type: String, enum: ['male', 'female', null], default: null },
  level: String,
  endDate: { ...dateText, default: null },
  isMonitor: { type: Boolean, default: false },
  globalRoles: { type: [{ type: String, enum: GLOBAL_ROLES }], default: [] },
  consent: { type: new Schema({ version: String, at: Date }, { _id: false }), default: null },
  tours: { type: [String], default: [] },
});
export const PersonModel = model<Person>('Person', person);
