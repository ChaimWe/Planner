import { Schema, model } from 'mongoose';

export interface StoredSession {
  _id: string;
  person: string | null;
  data: string;
  expiresAt: Date;
}
const session = new Schema<StoredSession>({
  _id: { type: String, required: true },
  person: { type: String, default: null, index: true },
  data: { type: String, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});
export const SessionModel = model<StoredSession>('Session', session);
