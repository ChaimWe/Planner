import { Schema, model } from 'mongoose';
import type { Department } from '../types/types';

const department = new Schema<Department>({
  name: { type: String, required: true, trim: true, maxlength: 40 },
  section: { type: String, required: true },
  subject: { type: String, default: '', maxlength: 60 },
  color: { type: String, required: true },
});
department.index({ name: 1, section: 1 }, { unique: true });
export const DepartmentModel = model<Department>('Department', department);
