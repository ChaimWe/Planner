import { Schema, model } from 'mongoose';
import type { TableView } from '../types/types';
import { ref } from './fields';

const table = new Schema<TableView>({
  name: { type: String, required: true, trim: true, maxlength: 40 },
  view: { type: String, enum: ['screen', 'grid'], required: true },
  teams: { type: [ref('Team')], default: [] } as never,
  groups: { type: [new Schema({ name: String, shifts: [ref('Shift')] }, { _id: false })], default: [] },
  createdBy: { ...ref('Person'), default: null },
});
export const TableModel = model<TableView>('TableView', table);
