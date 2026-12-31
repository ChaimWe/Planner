import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
// First: it writes the settings that the next imports read.
import { startTestServer } from './helpers';
import { colorOf, convert, dayOf, trackOf } from '../scripts/migrate/convert';
import { OLD_COLLECTIONS, type OldData } from '../scripts/migrate/old.types';
import type { Id } from '../src/types/types';

const id = () => new mongoose.Types.ObjectId() as Id;
const day = (d: string) => new Date(d);
const empty = (): OldData => ({
  users: [],
  teams: [],
  departments: [],
  shifts: [],
  slots: [],
  slotTasks: [],
  notifications: [],
  vacations: [],
  tables: [],
  requests: [],
});
const shiftBase = {
  type: 'shift',
  color: '#00D252',
  startTime: '07:00',
  endTime: '15:00',
  isFullDay: false,
  isActive: true,
  archives: false,
};

/** A small old database with made-up people, written the way the old server wrote it. */
const sample = () => {
  const old = empty();
  const [teamA, teamB, dep] = [id(), id(), id()];
  const u = { lead: id(), leadAsWorker: id(), worker: id(), onCall: id(), head: id(), admin: id(), visitor: id() };
  const s = { morning: id(), vacation: id(), back: id(), night: id(), contact: id(), both: id(), gone: id() };
  const slot = { first: id(), second: id(), contact: id() };
  const inA = { teamViewPermissions: [teamA], archive: [{ team: teamA, state: false }] };
  old.departments.push({ _id: dep, name: 'Dep', section: 'אזור ראשי', subject: 'x', color: '#8ECAE6', teams: [teamA] });
  old.teams.push(
    {
      _id: teamA,
      name: 'Alpha',
      section: 'אזור ראשי',
      type: 'web',
      isVisibleValue: true,
      permitTaskAssign: true,
      display: { active: true, date: day('2026-06-10T09:30:00Z') },
      members: [u.lead, u.worker],
    },
    { _id: teamB, name: 'Beta', section: 'אזור 1', type: 'סוג 1', display: { active: false, date: day('2026-06-10') } },
  );
  old.users.push(
    { _id: u.lead, username: 'Lead1', name: 'Lead', role: 'teamLead', active: true, phone: '050', ...inA },
    { _id: u.leadAsWorker, username: 'lead1', name: 'Lead', role: 'readonly', active: true, ...inA },
    {
      _id: u.worker,
      username: 'worker1',
      name: 'Worker',
      role: 'readonly',
      active: true,
      profession: 'מקצוע 1',
      vacationGroup: 'onceEveryTwoWeeks',
      vacationType: 'fourDays',
      vacationTypeVersion: 2,
      vacationGroupIndex: 1,
      teamViewPermissions: [teamA],
      archive: [
        { team: teamB, state: true },
        { team: teamA, state: false },
      ],
    },
    {
      _id: u.onCall,
      username: 'reserve1',
      name: 'Reserve',
      role: 'readonly',
      active: true,
      isonCall: true,
      vacationGroup: 'everyweeks',
      ...inA,
      activeDates: [{ team: teamA, date: [day('2026-06-14T21:00:00Z'), day('2026-06-13T21:00:00Z')] }],
    },
    { _id: u.head, username: 'head1', name: 'Head', role: 'departmentHead', teamViewPermissions: [teamA, teamB] },
    { _id: u.admin, username: 'admin1', name: 'Admin', role: 'admin', teamViewPermissions: [teamA] },
    { _id: u.visitor, username: 'visitor1', role: 'visitor', vacationGroup: 'everyweeks' },
  );
  old.shifts.push(
    {
      ...shiftBase,
      _id: s.morning,
      title: 'Morning',
      team: [teamA],
      daysOfWeek: ['monday', 'sunday'],
      prioritization: 1,
      isOperational: true,
      staffing: 2,
      dailyTasks: [{ day: 'sunday', tasks: ['Check'] }],
    },
    { ...shiftBase, _id: s.vacation, type: 'absence', title: 'חופשה', team: [teamA], blocked: true },
    { ...shiftBase, _id: s.back, type: 'absence', title: 'חזרה מחופשה', team: [teamA], blocked: true },
    // As the old `addDefaultShift` made it: of a team, and marked as the section's.
    {
      ...shiftBase,
      _id: s.night,
      title: 'תורנות לילה',
      color: 'gray',
      team: [teamA],
      issection: true,
      section: 'אזור ראשי',
      scaleValue: 40,
    },
    { ...shiftBase, _id: s.contact, title: 'אחראי קשר', team: [], issection: true, section: 'אזור ראשי' },
    { ...shiftBase, _id: s.both, title: 'Both', team: [teamA, teamB], isDepartment: true, archives: true },
  );
  old.slots.push(
    {
      _id: slot.first,
      shift: s.morning,
      date: day('2026-06-13T21:00:00Z'),
      users: [u.leadAsWorker],
      teamLeadNote: 'Note',
      globalTasks: [{ task: 'Check', completed: false }],
    },
    // The same shift and day, once more: the old database allowed it.
    {
      _id: slot.second,
      shift: s.morning,
      date: day('2026-06-13T22:10:00Z'),
      users: [u.worker, u.lead],
      globalTasks: [{ task: 'Check', completed: true }],
    },
    { _id: slot.contact, shift: s.contact, date: day('2026-01-04T22:00:00Z'), users: [], departmentResponsible: dep },
  );
  old.slotTasks.push({
    _id: id(),
    slotId: slot.second,
    taskByUser: [{ user: u.worker, tasks: [{ task: 'Report', completed: true }] }],
  });
  old.notifications.push({ _id: id(), team: teamA, date: day('2026-06-13T21:00:00Z'), messages: ['One', ' ', 'Two'] });
  old.vacations.push({
    _id: id(),
    requestedBy: u.worker,
    teamId: teamA,
    title: 'חופשה',
    description: 'Family',
    startDate: day('2026-06-20T18:00:00Z'),
    endDate: day('2026-06-21T18:00:00Z'),
    status: 'approved',
  });
  old.tables.push(
    { _id: id(), name: 'Screen', isBlock: true, teams: [teamA, teamB], groups: [], createdBy: u.admin },
    { _id: id(), name: 'Grid', isBlock: false, teams: [teamA], groups: [{ name: 'G', shifts: [s.morning, s.gone] }] },
  );
  old.requests.push(
    { _id: id(), username: 'new1', fullname: 'New', teamName: 'T', cause: 'c', status: 'canceld' },
    { _id: id(), username: 'new1', fullname: 'New', teamName: 'T', cause: 'c', status: 'progress' },
    { _id: id(), username: 'worker1', fullname: 'Worker', teamName: 'T', cause: 'c', status: 'confirm' },
  );
  return { old, teamA, teamB, dep, u, s, slot };
};
const same = (a: unknown, b: unknown) => assert.equal(String(a), String(b));

test('a day is the day in Israel, in summer and in winter', () => {
  assert.equal(dayOf(day('2026-06-13T21:00:00Z')), '2026-06-14');
  assert.equal(dayOf(day('2026-01-04T22:00:00Z')), '2026-01-05');
  assert.equal(dayOf(day('2026-01-05T00:00:00Z')), '2026-01-05');
  assert.equal(dayOf('nonsense'), null);
});
test('every one of the ten vacation tracks is recognised', () => {
  const t = (
    vacationGroup: string,
    vacationGroupIndex: number,
    vacationType = 'threeDays',
    vacationTypeVersion?: number,
  ) => trackOf({ _id: id(), vacationGroup, vacationGroupIndex, vacationType, vacationTypeVersion });
  const [three, two] = ['onceEveryThreeWeeks', 'onceEveryTwoWeeks'];
  assert.deepEqual([t(three, 0), t(three, 1), t(three, 2)], ['three-a', 'three-b', 'three-c']);
  assert.deepEqual([t(two, 0), t(two, 1)], ['two-a', 'two-b']);
  assert.deepEqual([t(two, 0, 'fourDays', 1), t(two, 1, 'fourDays')], ['four-a-early', 'four-b-early']);
  assert.deepEqual([t(two, 0, 'fourDays', 2), t(two, 1, 'fourDays', 2)], ['four-a-late', 'four-b-late']);
  assert.equal(t('everyweeks', 0), 'weekly');
  assert.equal(t(two, 2), null);
});
test('colours become hex, or nothing', () => {
  assert.equal(colorOf('rgb(1, 2, 255)'), '#0102ff');
  assert.equal(colorOf('#abc'), '#aabbcc');
  assert.equal(colorOf('nice'), null);
});

test('the users of one person become one person, with memberships and roles', () => {
  const { old, teamA, teamB, u } = sample();
  const { data, issues } = convert(old);
  assert.deepEqual(data.people.map((p) => p.username).sort(), ['admin1', 'head1', 'lead1', 'reserve1', 'worker1']);
  const of = (name: string) => data.people.find((p) => p.username === name)!;
  const placesOf = (name: string) => data.members.filter((m) => String(m.person) === String(of(name)._id));
  assert.equal(of('lead1').phone, '050');
  assert.deepEqual(
    placesOf('lead1').map((m) => m.role),
    ['teamLead'],
  );
  const [first, second] = placesOf('worker1').sort((a) => (a.archivedAt ? 1 : -1));
  same(first.team, teamA);
  assert.equal(first.track, 'four-b-late');
  assert.equal(first.archivedAt, null);
  same(second.team, teamB);
  assert.ok(second.archivedAt);
  assert.deepEqual(placesOf('reserve1')[0].activeDates, ['2026-06-14', '2026-06-15']);
  assert.equal(placesOf('reserve1')[0].track, null);
  assert.deepEqual(of('admin1').globalRoles, ['admin']);
  assert.equal(placesOf('admin1').length, 0);
  assert.equal(data.grants.length, 1);
  assert.equal(data.grants[0].teams.length, 2);
  assert.ok(issues.some((i) => i.level === 'left' && i.ref === `users/${u.visitor}`));
});
test('shifts keep their meaning, and the title gives the system code', () => {
  const { old, s } = sample();
  const { data } = convert(old);
  const of = (x: unknown) => data.shifts.find((y) => String(y._id) === String(x))!;
  assert.deepEqual(of(s.morning).weekdays, [0, 1]);
  assert.deepEqual(of(s.morning).dailyTasks, [{ weekday: 0, tasks: ['Check'] }]);
  assert.equal(of(s.vacation).system, 'vacation');
  const night = of(s.night);
  assert.deepEqual([night.system, night.scope, night.teams.length, night.weight], ['nightDuty', 'team', 1, 1]);
  assert.deepEqual([of(s.contact).system, of(s.contact).scope], ['contactLead', 'section']);
  assert.equal(of(s.both).scope, 'department');
  assert.ok(of(s.both).archivedAt);
});
test('two records of one shift and day become one, with everyone and every task', () => {
  const { old, u, s, dep } = sample();
  const { data, issues } = convert(old);
  assert.equal(data.assignments.length, 2);
  const a = data.assignments.find((x) => String(x.shift) === String(s.morning))!;
  assert.equal(a.date, '2026-06-14');
  assert.equal(a.people.length, 2);
  assert.equal(a.leadNote, 'Note');
  assert.deepEqual(
    a.tasks.map((t) => [t.person && String(t.person), t.text, t.done]),
    [
      [null, 'Check', true],
      [String(u.worker), 'Report', true],
    ],
  );
  same(data.assignments.find((x) => x.date === '2026-01-05')!.department, dep);
  assert.equal(issues.filter((i) => i.level === 'lost').length, 0);
});
test('what cannot be carried is reported, by id only', () => {
  const { old, s, u } = sample();
  old.slots.push({ _id: id(), shift: s.gone, date: day('2026-06-13T21:00:00Z'), users: [u.worker] });
  old.slots.push({ _id: id(), shift: s.morning, date: day('2026-06-20T21:00:00Z'), users: [id()] });
  old.slotTasks.push({
    _id: id(),
    slotId: old.slots[0]._id,
    taskByUser: [{ user: u.onCall, tasks: [{ task: 'Secret task' }] }],
  });
  old.shifts[0].notes = 'n'.repeat(31);
  old.teams[1].members = [u.worker, u.onCall];
  const { issues } = convert(old);
  assert.equal(issues.filter((i) => i.level === 'lost').length, 5);
  assert.ok(issues.every((i) => /^\w+\/[0-9a-f]{24}$/.test(i.ref)));
  assert.ok(!/Secret|Worker|worker1/.test(JSON.stringify(issues)));
});

// --- The real script, on a real database --------------------------------------------------------------------------------
let server: Awaited<ReturnType<typeof startTestServer>>;
let base = '';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-migrate-test-'));
before(async () => {
  server = await startTestServer();
  base = `mongodb://127.0.0.1:${mongoose.connection.port}`;
});
after(async () => {
  await server.stop();
  fs.rmSync(dir, { recursive: true, force: true });
});
const run = (from: string, to: string, ...args: string[]) =>
  new Promise<{ code: number | null; out: string }>((resolve) => {
    const child = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'scripts/migrate.ts', ...args], {
      env: { ...process.env, OLD_MONGO: `${base}/${from}`, MONGO: `${base}/${to}` },
    });
    let out = '';
    for (const s of [child.stdout, child.stderr]) s.on('data', (d) => (out += d));
    child.once('close', (code) => resolve({ code, out }));
  });
const db = (name: string) => mongoose.connection.getClient().db(name);
const fill = async (name: string, old: OldData) => {
  for (const [k, c] of Object.entries(OLD_COLLECTIONS)) {
    const rows = old[k as keyof OldData] as unknown as mongoose.mongo.Document[];
    if (rows.length) await db(name).collection(c).insertMany(rows);
  }
};
const dump = async (name: string) => {
  const out: Record<string, unknown> = {};
  for (const c of (await db(name).listCollections().toArray()).map((x) => x.name).sort())
    out[c] = await db(name).collection(c).find().sort({ _id: 1 }).toArray();
  return JSON.stringify(out);
};

test('a trial writes nothing; writing fills the new database, and the site works with it', async () => {
  const { old, teamA } = sample();
  await fill('old', old);
  const untouched = await dump('old');

  const trial = await run('old', 'trial', '--report', path.join(dir, 'report.json'));
  assert.equal(trial.code, 0, trial.out);
  assert.match(trial.out, /nothing was written/);
  assert.equal((await db('trial').listCollections().toArray()).length, 0);
  assert.ok(JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8')).length);

  const real = await run('old', 'planner-test', '--write');
  assert.equal(real.code, 0, real.out);
  assert.equal(await dump('old'), untouched);

  const lead = await server.client('lead1');
  const me = await lead.get('/me');
  assert.equal(me.status, 200);
  assert.match(JSON.stringify(me.data), /teamLead/);
  const roster = await lead.get(`/assignments?from=2026-06-14&to=2026-06-14&teams=${teamA}`);
  assert.equal(roster.status, 200, JSON.stringify(roster.data));
  assert.equal(roster.data.assignments[0].people.length, 2);
  // The unique indexes are there.
  await assert.rejects(db('planner-test').collection('people').insertOne({ username: 'lead1' }), /E11000/);

  const again = await run('old', 'planner-test', '--write');
  assert.equal(again.code, 1);
  assert.match(again.out, /not empty/);
});
test('it refuses the same database twice, a wrong source, and losses nobody accepted', async () => {
  const { old, s } = sample();
  old.slots.push({ _id: id(), shift: s.gone, date: day('2026-06-13T21:00:00Z'), users: [] });
  await fill('old-losses', old);
  const [itself, wrong, losses] = await Promise.all([
    run('old-losses', 'old-losses', '--write', '--accept-losses'),
    run('nothing-here', 'target-1', '--write'),
    run('old-losses', 'target-2', '--write'),
  ]);
  assert.deepEqual([itself.code, wrong.code, losses.code], [1, 1, 1]);
  assert.match(itself.out, /not empty/);
  assert.match(wrong.out, /not a database of the old system/);
  assert.match(losses.out, /--accept-losses/);
  assert.equal((await db('target-2').listCollections().toArray()).length, 0);
  const accepted = await run('old-losses', 'target-2', '--write', '--accept-losses');
  assert.equal(accepted.code, 0, accepted.out);
  assert.equal(await db('target-2').collection('assignments').countDocuments(), 2);
});
test('when writing fails in the middle, the new database is empty again', async () => {
  await fill('old-fails', sample().old);
  // The last collection refuses every row, after all the others were written.
  await db('target-3').createCollection('joinrequests', { validator: { never: { $exists: true } } });
  const r = await run('old-fails', 'target-3', '--write');
  assert.equal(r.code, 1);
  assert.match(r.out, /empty again/);
  for (const c of await db('target-3').listCollections().toArray())
    assert.equal(await db('target-3').collection(c.name).countDocuments(), 0, c.name);
});
