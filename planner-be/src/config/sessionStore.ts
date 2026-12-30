import crypto from 'node:crypto';
import session from 'express-session';
import { SessionModel } from '../models';

const hash = (sid: string) => crypto.createHash('sha256').update(sid).digest('hex');
type Done = (err?: unknown) => void;

/** Sessions in our database. The id is stored hashed, so a copy of the database cannot be used to sign in. */
export class MongoSessionStore extends session.Store {
  get(sid: string, cb: (err: unknown, s?: session.SessionData | null) => void) {
    SessionModel.findById(hash(sid))
      .lean()
      .then((doc) => cb(null, doc && doc.expiresAt > new Date() ? JSON.parse(doc.data) : null))
      .catch((e) => cb(e));
  }
  set(sid: string, s: session.SessionData, cb?: Done) {
    const expiresAt = s.cookie.expires ? new Date(s.cookie.expires) : new Date(Date.now() + 36e5);
    SessionModel.updateOne(
      { _id: hash(sid) },
      { person: s.personId ?? null, data: JSON.stringify(s), expiresAt },
      { upsert: true },
    )
      .then(() => cb?.())
      .catch((e) => cb?.(e));
  }
  touch(sid: string, s: session.SessionData, cb?: () => void) {
    // Only moves the end time: a session that was deleted meanwhile stays deleted.
    SessionModel.updateOne(
      { _id: hash(sid) },
      { data: JSON.stringify(s), expiresAt: new Date(s.cookie.expires ?? Date.now()) },
    )
      .then(() => cb?.())
      .catch(() => cb?.());
  }
  destroy(sid: string, cb?: Done) {
    SessionModel.deleteOne({ _id: hash(sid) })
      .then(() => cb?.())
      .catch((e) => cb?.(e));
  }
}
export const endSessionsOf = (personId: string) => SessionModel.deleteMany({ person: personId });
