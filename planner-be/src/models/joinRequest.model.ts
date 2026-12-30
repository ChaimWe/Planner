import { Schema, model } from 'mongoose';
import type { JoinRequest } from '../types/types';

const joinRequest = new Schema<JoinRequest>({
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  fullName: { type: String, required: true, maxlength: 60 },
  workId: { type: String, default: '', maxlength: 7 },
  role: { type: String, default: '', maxlength: 40 },
  teamName: { type: String, required: true, maxlength: 40 },
  reason: { type: String, required: true, maxlength: 300 },
  status: { type: String, enum: ['progress', 'confirm', 'canceled'], default: 'progress' },
  createdAt: { type: Date, default: Date.now },
});
export const JoinRequestModel = model<JoinRequest>('JoinRequest', joinRequest);
