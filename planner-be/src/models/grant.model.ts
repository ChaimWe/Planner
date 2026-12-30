import { Schema, model } from 'mongoose';
import { GRANT_ROLES, type Grant } from '../types/types';
import { ref } from './fields';

const grant = new Schema<Grant>({
  person: { ...ref('Person'), required: true },
  role: { type: String, enum: GRANT_ROLES, required: true },
  teams: { type: [ref('Team')], default: [], index: true } as never,
  archivedAt: { type: Date, default: null },
  active: { type: Boolean, default: true },
});
grant.index({ person: 1, role: 1 }, { unique: true });
export const GrantModel = model<Grant>('Grant', grant);
