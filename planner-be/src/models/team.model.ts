import { Schema, model } from 'mongoose';
import type { Team } from '../types/types';
import { dateText, ref } from './fields';

const team = new Schema<Team>({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 40 },
  section: { type: String, required: true },
  type: { type: String, required: true },
  department: { ...ref('Department'), default: null },
  viewLock: {
    type: new Schema(
      { active: { type: Boolean, default: false }, from: { ...dateText, default: null } },
      { _id: false },
    ),
    default: () => ({ active: false, from: null }),
  },
  showBalance: { type: Boolean, default: false },
  allowTaskAssign: { type: Boolean, default: false },
});
export const TeamModel = model<Team>('Team', team);
