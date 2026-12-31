import type { Request } from 'express';
import { env } from '../config/env';
import { PersonModel } from '../models';
import type { Role } from '../types/types';
import { forbidden } from '../utils/errors';
import { rolesOf } from '../services/people.service';

export const me = async (req: Request) => {
  const { actor } = req;
  const config = { contact: env.contact, local: env.local, idleMinutes: env.idleMinutes };
  if (actor.role === 'visitor') return { visitor: true, username: actor.username, config };
  const p = (await PersonModel.findById(actor.personId).lean())!;
  const roles = await rolesOf(actor.personId, p.globalRoles);
  return {
    visitor: false,
    id: actor.personId,
    username: p.username,
    name: p.name,
    phone: p.phone ?? '',
    isMonitor: p.isMonitor,
    role: actor.role,
    allTeams: actor.all,
    roles: roles.map((r) => r.role),
    tours: p.tours ?? [],
    config,
  };
};
export const chooseRole = async (req: Request) => {
  const p = await PersonModel.findById(req.actor.personId).lean();
  if (!p) throw forbidden();
  const roles = await rolesOf(p._id, p.globalRoles);
  if (!roles.some((r) => r.role === req.body.role)) throw forbidden();
  req.session.role = req.body.role as Role;
};
export const tourSeen = async (req: Request) => {
  await PersonModel.updateOne({ _id: req.actor.personId }, { $addToSet: { tours: req.body.id } });
};
