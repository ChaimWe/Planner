import type { Server as HttpServer } from 'node:http';
import type { RequestHandler } from 'express';
import { Server } from 'socket.io';
import { env } from '../config/env';
import type { SessionData } from 'express-session';
import { actorOf } from './people.service';

let io: Server | undefined;
export type Topic =
  | 'assignments'
  | 'shifts'
  | 'members'
  | 'teams'
  | 'notes'
  | 'vacations'
  | 'tables'
  | 'departments'
  | 'joinRequests'
  | 'reports';

export const startRealtime = (server: HttpServer, session: RequestHandler) => {
  io = new Server(server, { cors: { origin: env.siteUrl, credentials: true }, serveClient: false });
  io.engine.use(session);
  io.use((socket, next) => {
    const s = (socket.request as unknown as { session?: SessionData }).session;
    if (!s?.personId) return next(new Error('NOT_SIGNED_IN'));
    actorOf(s)
      .then((a) => {
        socket.join(`person:${a.personId}`);
        if (a.all) socket.join('all');
        a.teams.forEach((t) => socket.join(`team:${t}`));
        next();
      })
      .catch(() => next(new Error('NOT_SIGNED_IN')));
  });
  return io;
};

/** Tells the open pages of these teams to read the topic again. No data is sent. */
export const announce = (topic: Topic, teams: string[] = []) => {
  if (!io) return;
  const rooms = teams.length ? [...teams.map((t) => `team:${t}`), 'all'] : undefined;
  (rooms ? io.to(rooms) : io).emit('changed', { topic, teams });
};
/** The person signed out, changed role or lost access: their open pages start over. */
export const resetPerson = (personId: string) => {
  io?.to(`person:${personId}`).emit('reset');
  io?.in(`person:${personId}`).disconnectSockets();
};
