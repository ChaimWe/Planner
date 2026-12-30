import type { Request } from 'express';
import {
  AssignmentModel,
  DepartmentModel,
  GrantModel,
  MemberModel,
  PersonModel,
  ShiftModel,
  TeamModel,
} from '../models';
import { MAIN_SECTION } from '../types/types';
import { AppError, forbidden, notFound } from '../utils/errors';
import { can } from '../utils/policy';
import { directory } from '../services/integrations.service';
import { findOrCreatePerson, publicPerson } from '../services/people.service';
import { announce } from '../services/realtime.service';
import { toDto } from '../utils/dto';

export const readDuty = async (req: Request) => {
  if (!can.readDuty(req.actor)) throw forbidden();
  const { from, to } = req.query as { from: string; to: string };
  const phones = can.seePhones(req.actor);
  const [shifts, departments] = await Promise.all([
    ShiftModel.find({ scope: 'section', archivedAt: null }).sort({ order: 1, startTime: 1 }).lean(),
    DepartmentModel.find({ section: MAIN_SECTION }).sort({ name: 1 }).lean(),
  ]);
  const teams = await TeamModel.find().sort({ name: 1 }).lean();
  const night = await ShiftModel.find({ system: 'nightDuty', archivedAt: null }).lean();
  const rows = await AssignmentModel.find({
    shift: { $in: [...shifts, ...night].map((s) => s._id) },
    date: { $gte: from, $lte: to },
  }).lean();
  const people = await PersonModel.find({ _id: { $in: rows.flatMap((r) => r.people) } }).lean();
  const nightOf = (t: (typeof teams)[number]) => {
    const own = night.filter((s) => s.teams.some((x) => String(x) === String(t._id))).map((s) => String(s._id));
    return {
      id: String(t._id),
      name: t.name,
      type: t.type,
      night: rows
        .filter((r) => own.includes(String(r.shift)))
        .map((r) => ({ date: r.date, people: r.people.map(String) })),
    };
  };
  const listed = new Set(departments.map((d) => String(d._id)));
  // Teams outside the departments above still have a night duty: one group more, only with those who are on it.
  const others = teams
    .filter((t) => !t.department || !listed.has(String(t.department)))
    .map(nightOf)
    .filter((t) => t.night.some((n) => n.people.length));
  return {
    shifts: shifts.map((s) => ({ ...toDto(s), mayEdit: can.editDuty(req.actor, s.system) })),
    duties: rows
      .filter((r) => shifts.some((s) => String(s._id) === String(r.shift)))
      .map((r) => ({
        shift: String(r.shift),
        date: r.date,
        people: r.people.map(String),
        department: r.department ? String(r.department) : null,
      })),
    departments: departments.map((d) => ({
      ...toDto(d),
      teams: teams.filter((t) => String(t.department) === String(d._id)).map(nightOf),
    })),
    others,
    people: people.map((p) => publicPerson(p, phones)),
  };
};
export const dutyCandidates = async (req: Request) => {
  const s = await ShiftModel.findById(req.query.shift).lean();
  if (!s || s.scope !== 'section') throw notFound();
  if (!can.editDuty(req.actor, s.system)) throw forbidden();
  switch (s.system) {
    case 'dutyMorning':
    case 'dutyEvening':
      return directory('coordinators');
    case 'dutyNight':
      return directory('managers');
    case 'dutyGeneral':
    case 'dutyField': {
      const professions = s.system === 'dutyGeneral' ? ['מקצוע 1'] : ['מקצוע 2', 'מקצוע 3'];
      const members = await MemberModel.find({
        section: s.section ?? MAIN_SECTION,
        profession: { $in: professions },
        onCall: false,
        active: true,
        archivedAt: null,
      }).lean();
      return (
        await PersonModel.find({ _id: { $in: members.map((m) => m.person) } })
          .sort({ name: 1 })
          .lean()
      ).map((p) => ({ username: p.username, name: p.name }));
    }
    default: {
      const leads = [
        ...(await GrantModel.find({ role: { $ne: 'taskAssigner' }, archivedAt: null }).distinct('person')),
        ...(await MemberModel.find({ role: 'teamLead', archivedAt: null }).distinct('person')),
      ];
      return (
        await PersonModel.find({ _id: { $in: leads } })
          .sort({ name: 1 })
          .lean()
      ).map((p) => ({ username: p.username, name: p.name }));
    }
  }
};
export const setDuty = async (req: Request) => {
  const { shift, date, people, department } = req.body as {
    shift: string;
    date: string;
    people: { username: string; name: string }[];
    department: string | null;
  };
  const s = await ShiftModel.findById(shift).lean();
  if (!s || s.scope !== 'section') throw notFound();
  if (!can.editDuty(req.actor, s.system)) throw forbidden();
  // A name can only come from the list the server itself offered.
  const offered = people.length
    ? await dutyCandidates({ ...req, actor: req.actor, query: { shift } } as unknown as Request)
    : [];
  const now = await AssignmentModel.findOne({ shift, date }).lean();
  const already = await PersonModel.find({ _id: { $in: now?.people ?? [] } })
    .select('username name')
    .lean();
  const ids: string[] = [];
  for (const p of people) {
    const known = [...offered, ...already].find((o) => o.username === p.username);
    if (!known) throw new AppError('INVALID_INPUT', 400);
    ids.push(String((await findOrCreatePerson({ username: known.username, name: known.name }))._id));
  }
  if (department && !(await DepartmentModel.exists({ _id: department }))) throw notFound();
  if (!ids.length && !department) await AssignmentModel.deleteOne({ shift, date });
  else await AssignmentModel.updateOne({ shift, date }, { $set: { people: ids, department } }, { upsert: true });
  announce('assignments');
};
