import type { Request } from 'express';
import dayjs from 'dayjs';
import { AssignmentModel, MemberModel, PersonModel, ShiftModel } from '../models';
import { forbidden } from '../utils/errors';
import { can } from '../utils/policy';
import { listDepartments } from './departments.controllers';

/** Admin statistics of a month. People are numbers here: no name, phone or username leaves the server. */
export const overview = async (req: Request) => {
  if (!can.administer(req.actor)) throw forbidden();
  const month = dayjs(`${req.query.month}-01`);
  const range = { $gte: month.format('YYYY-MM-DD'), $lte: month.endOf('month').format('YYYY-MM-DD') };
  // A week shown on the page can begin in the month before and end in the next.
  const wide = {
    $gte: month.subtract(6, 'day').format('YYYY-MM-DD'),
    $lte: month.endOf('month').add(6, 'day').format('YYYY-MM-DD'),
  };
  const [departments, members, rows, shifts] = await Promise.all([
    listDepartments(),
    MemberModel.find({ archivedAt: null }).lean(),
    AssignmentModel.find({ date: wide, 'people.0': { $exists: true } })
      .select('shift date teams people')
      .lean(),
    ShiftModel.find().select('kind operational').lean(),
  ]);
  const people = new Map(
    (
      await PersonModel.find({ _id: { $in: members.map((m) => m.person) } })
        .select('gender level endDate')
        .lean()
    ).map((p) => [String(p._id), p]),
  );
  const kind = new Map(shifts.map((s) => [String(s._id), s]));
  return {
    departments,
    members: members.map((m) => {
      const p = people.get(String(m.person));
      return {
        person: String(m.person),
        team: String(m.team),
        profession: m.profession,
        onCall: m.onCall,
        activeDates: m.activeDates.filter((d) => d >= range.$gte && d <= range.$lte),
        gender: p?.gender ?? null,
        level: p?.level ?? null,
        endDate: p?.endDate ?? null,
      };
    }),
    assignments: rows.flatMap((a) => {
      const s = kind.get(String(a.shift));
      return s
        ? [
            {
              date: a.date,
              teams: a.teams.map(String),
              people: a.people.map(String),
              kind: s.kind,
              operational: s.operational,
            },
          ]
        : [];
    }),
  };
};
