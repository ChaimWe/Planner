import { Schema, model } from 'mongoose';
import type { Report } from '../types/types';
import { ref } from './fields';

const report = new Schema<Report>({
  kind: { type: String, enum: ['note', 'task', 'leadNote', 'vacation'], required: true },
  target: { type: String, required: true },
  text: { type: String, required: true, maxlength: 500 },
  team: { ...ref('Team'), required: true },
  reason: { type: String, default: '', maxlength: 200 },
  reporter: { ...ref('Person'), required: true },
  status: { type: String, enum: ['open', 'closed'], default: 'open' },
  createdAt: { type: Date, default: Date.now },
});
report.index({ reporter: 1, target: 1 }, { unique: true });
export const ReportModel = model<Report>('Report', report);
