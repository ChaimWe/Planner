import type { Request, Response } from 'express';
import { env } from '../config/env';
import { AssignmentModel, GrantModel, MemberModel, NoteModel, PersonModel, TeamModel, VacationModel } from '../models';
import type { Role } from '../types/types';
import { AppError, forbidden } from '../utils/errors';
import { erasePerson } from '../services/members.service';
import { rolesOf } from '../services/people.service';
import { signOut } from './auth.controllers';

/** The version of the documents a person accepts. A change of the texts moves it, and everyone is asked again. */
export const TERMS_VERSION = '2026-12-30';

export const me = async (req: Request) => {
  const { actor } = req;
  const config = { termsVersion: TERMS_VERSION, contact: env.contact, local: env.local, idleMinutes: env.idleMinutes };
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
    consent: p.consent ?? null,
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
export const accept = async (req: Request) => {
  if (req.body.version !== TERMS_VERSION) throw new AppError('TERMS_CHANGED', 409);
  await PersonModel.updateOne({ _id: req.actor.personId }, { consent: { version: TERMS_VERSION, at: new Date() } });
};
/** Everything kept about the person, in one file they can take. */
export const myData = async (req: Request) => {
  const person = req.actor.personId;
  const [p, members, grants, assignments, notes, vacations, teams] = await Promise.all([
    PersonModel.findById(person).lean(),
    MemberModel.find({ person }).lean(),
    GrantModel.find({ person }).lean(),
    AssignmentModel.find({ $or: [{ people: person }, { 'tasks.person': person }] })
      .sort({ date: 1 })
      .lean(),
    NoteModel.find({ author: person }).lean(),
    VacationModel.find({ person }).lean(),
    TeamModel.find().select('name').lean(),
  ]);
  const team = (id: unknown) => teams.find((t) => String(t._id) === String(id))?.name ?? '';
  const { _id, ...rest } = p!;
  return {
    person: { ...rest, id: String(_id) },
    teams: members.map((m) => ({
      team: team(m.team),
      role: m.role,
      profession: m.profession,
      section: m.section,
      onCall: m.onCall,
      activeDates: m.activeDates,
      track: m.track,
      archived: Boolean(m.archivedAt),
    })),
    permissions: grants.map((g) => ({ role: g.role, teams: g.teams.map(team), archived: Boolean(g.archivedAt) })),
    assignments: assignments.map((a) => ({
      date: a.date,
      teams: a.teams.map(team),
      onShift: a.people.some((x) => String(x) === person),
      tasks: a.tasks.filter((t) => String(t.person) === person).map((t) => ({ text: t.text, done: t.done })),
    })),
    notes: notes.map((n) => ({ team: team(n.team), date: n.date, text: n.text })),
    vacations: vacations.map((v) => ({
      team: team(v.team),
      title: v.title,
      description: v.description,
      startDate: v.startDate,
      endDate: v.endDate,
      status: v.status,
    })),
  };
};
export const eraseMe = async (req: Request, res: Response) => {
  await erasePerson(req.actor.personId);
  return signOut(req, res);
};
