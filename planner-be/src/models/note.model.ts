import { Schema, model } from 'mongoose';
import type { Note } from '../types/types';
import { dateText, ref } from './fields';

const note = new Schema<Note>({
  team: { ...ref('Team'), required: true },
  date: { ...dateText, required: true },
  text: { type: String, required: true, trim: true, maxlength: 500 },
  author: { ...ref('Person'), default: null },
  createdAt: { type: Date, default: Date.now },
  editedAt: { type: Date, default: null },
});
note.index({ team: 1, date: 1 });
export const NoteModel = model<Note>('Note', note);
