import { Schema } from 'mongoose';

export const ref = (name: string) => ({ type: Schema.Types.ObjectId, ref: name });
export const dateText = { type: String, match: /^\d{4}-\d{2}-\d{2}$/ };
export const timeText = { type: String, match: /^\d{2}:\d{2}$/ };
