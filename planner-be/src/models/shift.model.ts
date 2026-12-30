import { Schema, model } from 'mongoose';
import { KINDS, SCOPES, SYSTEM_CODES, type Shift } from '../types/types';
import { ref, timeText } from './fields';

const shift = new Schema<Shift>({
  title: { type: String, required: true, trim: true, maxlength: 25 },
  notes: { type: String, default: '', maxlength: 30 },
  kind: { type: String, enum: KINDS, required: true },
  scope: { type: String, enum: SCOPES, default: 'team' },
  teams: { type: [ref('Team')], default: [], index: true } as never,
  section: { type: String, default: null },
  color: { type: String, required: true },
  startTime: { ...timeText, required: true },
  endTime: { ...timeText, required: true },
  fullDay: { type: Boolean, default: false },
  weekdays: { type: [{ type: Number, min: 0, max: 6 }], default: [] },
  optional: { type: Boolean, default: false },
  operational: { type: Boolean, default: false },
  locked: { type: Boolean, default: false },
  order: { type: Number, default: 0 },
  staffing: { type: Number, default: 0, min: 0, max: 30 },
  weight: { type: Number, default: 1, min: 0, max: 2 },
  dailyTasks: { type: [new Schema({ weekday: Number, tasks: [String] }, { _id: false })], default: [] },
  system: { type: String, enum: [...SYSTEM_CODES, null], default: null },
  archivedAt: { type: Date, default: null },
});
export const ShiftModel = model<Shift>('Shift', shift);
