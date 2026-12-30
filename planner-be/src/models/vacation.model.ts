import { Schema, model } from 'mongoose';
import type { Vacation } from '../types/types';
import { dateText, ref, timeText } from './fields';

const vacation = new Schema<Vacation>({
  person: { ...ref('Person'), required: true, index: true },
  team: { ...ref('Team'), required: true, index: true },
  shift: { ...ref('Shift'), default: null },
  title: { type: String, required: true, maxlength: 40 },
  description: { type: String, default: '', maxlength: 300 },
  startDate: { ...dateText, required: true },
  endDate: { ...dateText, required: true },
  startTime: { ...timeText, default: null },
  endTime: { ...timeText, default: null },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  decidedBy: { ...ref('Person'), default: null },
  decidedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});
export const VacationModel = model<Vacation>('Vacation', vacation);
