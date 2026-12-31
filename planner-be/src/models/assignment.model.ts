import { Schema, model } from 'mongoose';
import type { Assignment } from '../types/types';
import { dateText, ref } from './fields';

const assignment = new Schema<Assignment>({
  shift: { ...ref('Shift'), required: true },
  date: { ...dateText, required: true },
  // Copied from the shift so a range of one team is a single indexed query.
  teams: { type: [ref('Team')], default: [] } as never,
  people: { type: [ref('Person')], default: [], index: true } as never,
  leadNote: { type: String, default: '', maxlength: 50 },
  tasks: {
    type: [
      new Schema({
        person: { ...ref('Person'), default: null },
        text: { type: String, required: true, maxlength: 60 },
        done: { type: Boolean, default: false },
      }),
    ],
    default: [],
  },
  department: { ...ref('Department'), default: null },
});
assignment.index({ shift: 1, date: 1 }, { unique: true });
assignment.index({ teams: 1, date: 1 });
// The admin's month reads every team at once.
assignment.index({ date: 1 });
export const AssignmentModel = model<Assignment>('Assignment', assignment);
