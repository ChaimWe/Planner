import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { env } from '../config/env';
import { actorOf } from '../services/people.service';
import { AppError, forbidden } from '../utils/errors';

/** Signed in: the role and its teams are read again from the database on every request. */
export const requireSession: RequestHandler = (req, _res, next) => {
  const s = req.session;
  if (!s?.username || !s.signedInAt) return next(new AppError('NOT_SIGNED_IN', 401));
  if (Date.now() - s.signedInAt > env.absoluteHours * 36e5) {
    return s.destroy(() => next(new AppError('SESSION_ENDED', 401)));
  }
  actorOf(s)
    .then((actor) => {
      req.actor = actor;
      next();
    })
    .catch(next);
};
export const requirePerson: RequestHandler[] = [
  requireSession,
  (req, _res, next) => next(req.actor.role === 'visitor' ? forbidden() : undefined),
];

export const handle =
  (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => {
    fn(req, res)
      .then((data) => {
        if (!res.headersSent) res.json(data ?? { ok: true });
      })
      .catch(next);
  };
