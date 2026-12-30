import { Schema, model } from 'mongoose';
import { MEMBER_ROLES, VACATION_TRACKS, type Member } from '../types/types';
import { dateText, ref } from './fields';

const member = new Schema<Member>({
  person: { ...ref('Person'), required: true },
  team: { ...ref('Team'), required: true, index: true },
  role: { type: String, enum: MEMBER_ROLES, default: 'readonly' },
  profession: { type: String, required: true },
  section: { type: String, required: true },
  active: { type: Boolean, default: true },
  onCall: { type: Boolean, default: false },
  activeDates: { type: [dateText], default: [] },
  archivedAt: { type: Date, default: null },
  track: { type: String, enum: [...VACATION_TRACKS, null], default: null },
  filledTo: { ...dateText, default: null },
});
member.index({ person: 1, team: 1 }, { unique: true });
export const MemberModel = model<Member>('Member', member);
