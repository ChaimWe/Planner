import type { Request, Response } from 'express';
import { env } from '../config/env';
import { GrantModel, MemberModel, PersonModel, TeamModel } from '../models';
import { notFound } from '../utils/errors';
import { resetPerson } from '../services/realtime.service';

export const COOKIE = 'planner.sid';

/** A new session id at every sign-in, so an id known from before is worth nothing. */
export const signIn = (req: Request, username: string, name = '') =>
  new Promise<void>((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      PersonModel.findOne({ username: username.toLowerCase() })
        .lean()
        .then((p) => {
          Object.assign(req.session, {
            username: username.toLowerCase(),
            name,
            personId: p ? String(p._id) : undefined,
            signedInAt: Date.now(),
          });
          req.session.save((e) => (e ? reject(e) : resolve()));
        })
        .catch(reject);
    });
  });

export const options = async () => {
  if (!env.local) return { mode: 'sso', people: [], contact: env.contact };
  const [people, members, grants, teams] = await Promise.all([
    PersonModel.find().lean(),
    MemberModel.find({ archivedAt: null }).lean(),
    GrantModel.find({ archivedAt: null }).lean(),
    TeamModel.find().lean(),
  ]);
  const team = (id: unknown) => teams.find((t) => String(t._id) === String(id))?.name ?? '';
  return {
    mode: 'local',
    contact: env.contact,
    people: people.flatMap((p) => {
      const own = members.filter((m) => String(m.person) === String(p._id));
      const given = grants.filter((g) => String(g.person) === String(p._id));
      const roles = [...p.globalRoles, ...given.map((g) => g.role), ...own.map((m) => m.role)];
      return roles.length
        ? [{ username: p.username, name: p.name, roles: [...new Set(roles)], team: own[0] ? team(own[0].team) : '' }]
        : [];
    }),
  };
};
export const localSignIn = async (req: Request) => {
  if (!env.local) throw notFound();
  await signIn(req, req.body.username, req.body.username);
};
export const signOut = (req: Request, res: Response) =>
  new Promise((resolve, reject) => {
    const person = req.session.personId;
    req.session.destroy((err) => {
      if (err) return reject(err);
      res.clearCookie(COOKIE, { path: '/' });
      if (person) resetPerson(person);
      resolve({ ok: true });
    });
  });
