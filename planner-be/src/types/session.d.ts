import 'express-session';
import type { Actor, Role } from './types';
declare module 'express-session' {
  interface SessionData {
    personId?: string;
    username?: string;
    name?: string;
    role?: Role;
    signedInAt?: number;
  }
}
declare global {
  namespace Express {
    interface Request {
      actor: Actor;
    }
  }
}
