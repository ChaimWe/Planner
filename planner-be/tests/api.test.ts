import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startTestServer } from './helpers';

let s: Awaited<ReturnType<typeof startTestServer>>;
type Client = Awaited<ReturnType<typeof s.client>>;
let admin: Client;
let lead: Client;
let worker: Client;
let other: Client;
let teamA = '';
let teamB = '';
let shifts: any[] = [];
let workerId = '';
let mateId = '';
let onCallId = '';
let m: typeof import('../src/models');
const day = async (n: number) => {
  const { addDays, today } = await import('../src/utils/dates');
  return addDays(today(), n);
};

before(async () => {
  s = await startTestServer();
  m = await import('../src/models');
  await m.PersonModel.create({ username: 'boss', name: 'Boss', globalRoles: ['admin', 'seniorManager'] });
  admin = await s.client('boss');
  const a = await admin.post('/teams', { name: 'Alpha', section: 'אזור ראשי', type: 'web' });
  const b = await admin.post('/teams', { name: 'Beta', section: 'אזור 1', type: 'web' });
  teamA = a.data.id;
  teamB = b.data.id;
  const add = (team: string, username: string, extra = {}) =>
    admin.post(`/teams/${team}/members`, {
      username,
      name: `Name ${username}`,
      profession: 'מקצוע 1',
      section: 'אזור 1',
      ...extra,
    });
  assert.equal((await add(teamA, 'lead', { role: 'teamLead' })).status, 200);
  workerId = (await add(teamA, 'worker')).data.person.id;
  mateId = (await add(teamA, 'mate')).data.person.id;
  onCallId = (await add(teamA, 'oncall', { onCall: true, activeDates: [await day(1)] })).data.person.id;
  await add(teamB, 'other', { role: 'teamLead' });
  lead = await s.client('lead');
  worker = await s.client('worker');
  other = await s.client('other');
  const mk = (body: object) =>
    lead.post('/shifts', {
      kind: 'shift',
      color: '#112233',
      startTime: '08:00',
      endTime: '16:00',
      teams: [teamA],
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      ...body,
    });
  await mk({ title: 'Day' });
  await mk({ title: 'Never', weekdays: [] });
  await mk({ title: 'Extra', optional: true });
  shifts = (await lead.get('/shifts')).data;
});
after(() => s.stop());
const shift = (title: string) => shifts.find((x) => x.title === title).id as string;
const change = (c: Client, op: string, sh: string, date: string, person: string) =>
  c.post('/assignments/changes', { changes: [{ op, shift: sh, date, person }] });

test('a new team starts with its default shifts, and the main section with the night duty', () => {
  assert.ok(shifts.some((x) => x.system === 'vacation'));
  assert.ok(shifts.some((x) => x.system === 'nightDuty'));
});
test('without a session: 401, and no-store on every answer', async () => {
  const nobody = await s.client();
  const r = await nobody.get('/teams');
  assert.equal(r.status, 401);
  assert.equal(r.data.code, 'NOT_SIGNED_IN');
  assert.equal(r.headers.get('cache-control'), 'no-store');
});
test('a change without our header, or from another site, is refused', async () => {
  const c = await s.client('lead');
  assert.equal((await c.call('POST', '/notes', {}, { 'X-Planner': '' })).status, 403);
  assert.equal((await c.call('POST', '/notes', {}, { Origin: 'https://evil.example' })).status, 403);
});
test('the cookie cannot be read by a script', async () => {
  const c = await s.client();
  const r = await c.post('/auth/local', { username: 'lead' });
  assert.match(r.setCookie ?? '', /HttpOnly/);
  assert.match(r.setCookie ?? '', /SameSite=Lax/);
});
test('assigning: works once, copies the weekday tasks, and an emptied shift disappears', async () => {
  const date = await day(2);
  await lead.put(`/shifts/${shift('Day')}/daily-tasks`, {
    dailyTasks: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, tasks: ['check'] })),
  });
  assert.equal((await change(lead, 'add', shift('Day'), date, workerId)).data.results[0].changed, true);
  assert.equal((await change(lead, 'add', shift('Day'), date, workerId)).data.results[0].changed, false);
  const read = async () => (await lead.get(`/assignments?from=${date}&to=${date}&teams=${teamA}`)).data.assignments;
  const [a] = await read();
  assert.equal(a.tasks[0].text, 'check');
  assert.deepEqual(a.people, [workerId]);
  await change(lead, 'remove', shift('Day'), date, workerId);
  assert.equal((await read()).length, 0);
});
test('ten people at the same moment make one assignment', async () => {
  const date = await day(3);
  await Promise.all(
    [workerId, mateId, workerId, mateId, workerId, mateId].map((p) => change(lead, 'add', shift('Day'), date, p)),
  );
  const rows = await m.AssignmentModel.find({ shift: shift('Day'), date }).lean();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].people.length, 2);
});
test('guards: on-call outside the active dates, a day the shift does not have, another team', async () => {
  assert.equal((await change(lead, 'add', shift('Day'), await day(1), onCallId)).data.results[0].ok, true);
  assert.equal(
    (await change(lead, 'add', shift('Day'), await day(2), onCallId)).data.results[0].code,
    'ONCALL_INACTIVE',
  );
  assert.equal(
    (await change(lead, 'add', shift('Never'), await day(2), workerId)).data.results[0].code,
    'SHIFT_NOT_ON_DAY',
  );
  assert.equal((await change(lead, 'add', shift('Extra'), await day(2), workerId)).data.results[0].ok, true);
  assert.equal((await change(other, 'add', shift('Day'), await day(2), workerId)).data.results[0].code, 'FORBIDDEN');
  assert.equal((await change(worker, 'add', shift('Day'), await day(2), workerId)).data.results[0].code, 'FORBIDDEN');
});
test('another team cannot be read', async () => {
  const d = await day(1);
  for (const u of [
    `/assignments?from=${d}&to=${d}&teams=${teamA}`,
    `/members?teams=${teamA}`,
    `/shifts?teams=${teamA}`,
    `/notes?from=${d}&to=${d}&teams=${teamA}`,
  ])
    assert.equal((await other.get(u)).status, 403, u);
});
test('a worker permitted by the team assigns chores only', async () => {
  const chore = shifts.find((x) => x.kind === 'chore').id;
  assert.equal((await change(worker, 'add', chore, await day(4), workerId)).data.results[0].ok, false);
  await lead.patch(`/teams/${teamA}`, { allowTaskAssign: true });
  assert.equal((await change(worker, 'add', chore, await day(4), workerId)).data.results[0].ok, true);
  assert.equal((await change(worker, 'add', shift('Day'), await day(4), workerId)).data.results[0].ok, false);
});
test('personal tasks: only their person or a lead, and another worker does not see them', async () => {
  const date = await day(5);
  await change(lead, 'add', shift('Day'), date, workerId);
  await change(lead, 'add', shift('Day'), date, mateId);
  const id = (await lead.get(`/assignments?from=${date}&to=${date}`)).data.assignments[0].id;
  const task = (await lead.post(`/assignments/${id}/tasks`, { text: 'mine', person: workerId })).data.task;
  const mate = await s.client('mate');
  assert.equal((await mate.patch(`/assignments/${id}/tasks/${task.id}`, { done: true })).status, 403);
  assert.equal((await worker.patch(`/assignments/${id}/tasks/${task.id}`, { done: true })).status, 200);
  assert.equal((await worker.patch(`/assignments/${id}/tasks/${task.id}`, { text: 'x' })).status, 403);
  assert.ok(
    !(await mate.get(`/assignments?from=${date}&to=${date}`)).data.assignments[0].tasks.some(
      (t: any) => t.id === task.id,
    ),
  );
  assert.equal((await worker.post(`/assignments/${id}/tasks`, { text: 'x' })).status, 403);
});
test('the view lock hides the roster and the notes from workers only', async () => {
  const d = await day(5);
  await lead.post('/notes', { team: teamA, date: d, text: 'hello' });
  assert.equal((await worker.get(`/notes?from=${d}&to=${d}`)).data.length, 1);
  await lead.patch(`/teams/${teamA}`, { viewLock: { active: true, from: d } });
  assert.equal((await worker.get(`/assignments?from=${d}&to=${d}`)).data.assignments.length, 0);
  assert.equal((await worker.get(`/notes?from=${d}&to=${d}`)).data.length, 0);
  assert.equal((await lead.get(`/assignments?from=${d}&to=${d}`)).data.assignments.length, 1);
  await lead.patch(`/teams/${teamA}`, { viewLock: { active: false, from: null } });
});
test('a shared table shows the rows of every team in it, without phones, tasks or the right to change them', async () => {
  const beta = (
    await other.post('/shifts', {
      kind: 'shift',
      color: '#223344',
      title: 'Beta day',
      startTime: '08:00',
      endTime: '16:00',
      teams: [teamB],
      weekdays: [0, 1, 2, 3, 4, 5, 6],
    })
  ).data.id;
  const date = await day(4);
  const range = `from=${date}&to=${date}`;
  const otherId = (await m.PersonModel.findOne({ username: 'other' }).lean())!._id;
  assert.equal((await change(other, 'add', beta, date, String(otherId))).data.results[0].ok, true);
  const table = (
    await admin.post('/tables', {
      name: 'Both',
      view: 'grid',
      teams: [teamA, teamB],
      groups: [{ name: 'g', shifts: [shift('Day'), beta] }],
    })
  ).data.id;
  const r = await lead.get(`/tables/${table}/data?${range}`);
  assert.equal(r.status, 200);
  assert.equal(r.data.shifts.length, 2);
  assert.deepEqual(r.data.assignments[0].people, [String(otherId)]);
  assert.equal('phone' in r.data.people[0], false);
  assert.deepEqual(r.data.assignments[0].tasks, []);
  assert.equal((await change(lead, 'add', beta, date, workerId)).data.results[0].code, 'FORBIDDEN');
  assert.equal((await worker.get(`/tables/${table}/data?${range}`)).status, 403);
  const mine = (await other.post('/tables', { name: 'x', view: 'grid', teams: [teamB], groups: [] })).status;
  assert.equal(mine, 403);
  const betaOnly = (await admin.post('/tables', { name: 'Beta only', view: 'grid', teams: [teamB], groups: [] })).data
    .id;
  assert.equal((await lead.get(`/tables/${betaOnly}/data?${range}`)).status, 403);
});
test('night duty of a team outside the main departments is still in the duty table', async () => {
  const night = shifts.find((x) => x.system === 'nightDuty').id;
  const date = await day(5);
  assert.equal((await change(lead, 'add', night, date, workerId)).data.results[0].ok, true);
  const r = await worker.get(`/duty?from=${date}&to=${date}`);
  assert.equal(r.data.others.length, 1);
  assert.equal(r.data.others[0].id, teamA);
});
test('a system shift: its weight may change, its hours may not', async () => {
  const night = shifts.find((x) => x.system === 'nightDuty').id;
  assert.equal((await lead.patch(`/shifts/${night}`, { weight: 2 })).status, 200);
  assert.equal((await lead.patch(`/shifts/${night}`, { startTime: '10:00' })).data.code, 'SHIFT_LOCKED');
});
test('a vacation: asked by the worker, approved by the lead, on the board, and off it again', async () => {
  const absence = shifts.find((x) => x.system === 'vacation').id;
  const [from, to] = [await day(8), await day(9)];
  const v = (await worker.post('/vacations', { team: teamA, shift: absence, startDate: from, endDate: to })).data;
  assert.equal((await worker.put(`/vacations/${v.id}/status`, { status: 'approved' })).status, 403);
  assert.equal((await other.put(`/vacations/${v.id}/status`, { status: 'approved' })).status, 403);
  await lead.put(`/vacations/${v.id}/status`, { status: 'approved' });
  assert.equal(
    await m.AssignmentModel.countDocuments({ shift: absence, people: workerId, date: { $gte: from, $lte: to } }),
    2,
  );
  await lead.put(`/vacations/${v.id}/status`, { status: 'rejected' });
  assert.equal(
    await m.AssignmentModel.countDocuments({ shift: absence, people: workerId, date: { $gte: from, $lte: to } }),
    0,
  );
  assert.equal(
    (await worker.post('/vacations', { team: teamA, startDate: from, endDate: from })).data.code,
    'HOURS_REQUIRED',
  );
});
test('a department head: runs the granted teams and their shared tables, and nothing beyond them', async () => {
  const give = (c: Client, team: string, username: string, role: string) =>
    c.post(`/teams/${team}/managers`, { username, name: `Name ${username}`, role });
  assert.equal((await give(admin, teamA, 'dephead', 'departmentHead')).status, 200);
  const head = await s.client('dephead');
  const date = await day(9);
  const me = (await head.get('/me')).data;
  assert.equal(me.role, 'departmentHead');
  assert.equal(me.allTeams, false);
  assert.deepEqual(
    (await head.get('/teams')).data.map((t: any) => t.id),
    [teamA],
  );
  // The granted team
  assert.equal((await change(head, 'add', shift('Day'), date, workerId)).data.results[0].ok, true);
  const [row] = (await head.get(`/assignments?from=${date}&to=${date}&teams=${teamA}`)).data.assignments;
  assert.equal((await head.put(`/assignments/${row.id}/lead-note`, { text: 'note' })).status, 200);
  assert.equal((await head.post('/notes', { team: teamA, date, text: 'hello' })).status, 200);
  assert.equal(
    (
      await head.post(`/teams/${teamA}/members`, {
        username: 'headmate',
        name: 'Head mate',
        profession: 'מקצוע 1',
        section: 'אזור 1',
      })
    ).status,
    200,
  );
  const extra = {
    kind: 'shift',
    color: '#445566',
    startTime: '08:00',
    endTime: '16:00',
    teams: [teamA],
    weekdays: [0],
  };
  assert.equal((await head.post('/shifts', { ...extra, title: 'Shared', scope: 'department' })).status, 200);
  const table = await head.post('/tables', { name: 'Of the head', view: 'grid', teams: [teamA], groups: [] });
  assert.equal(table.status, 200);
  assert.equal((await head.del(`/tables/${table.data.id}`)).status, 200);
  assert.equal((await give(head, teamA, 'sub1', 'departmentLead')).status, 200);
  assert.equal((await give(head, teamA, 'sub2', 'departmentHead')).status, 200);
  const asked = await worker.post('/vacations', {
    shift: shifts.find((x) => x.system === 'vacation').id,
    team: teamA,
    startDate: await day(20),
    endDate: await day(20),
  });
  assert.equal(asked.status, 200);
  assert.equal((await head.put(`/vacations/${asked.data.id}/status`, { status: 'rejected' })).status, 200);
  const added = await head.post(`/assignments/${row.id}/tasks`, { text: 'task', person: workerId });
  assert.equal(added.status, 200);
  assert.equal(
    (await head.patch(`/assignments/${row.id}/tasks/${added.data.task.id}`, { text: 'other', done: true })).status,
    200,
  );
  assert.equal((await head.del(`/assignments/${row.id}/tasks/${added.data.task.id}`)).status, 200);
  assert.equal((await other.post(`/assignments/${row.id}/tasks`, { text: 'task' })).status, 403);
  // Kept for the team lead and the admin, as in the old system
  assert.equal((await head.patch(`/shifts/${shift('Day')}`, { weight: 2 })).status, 403);
  // Above the role, or another team
  for (const role of ['seniorManager', 'admin'])
    assert.equal((await give(head, teamA, 'sub3', role)).status, 403, role);
  assert.equal((await head.get('/admin/overview?month=2026-12')).status, 403);
  assert.equal((await head.post('/teams', { name: 'New', section: 'אזור 1', type: 'web' })).status, 403);
  assert.equal((await head.post('/shifts', { ...extra, title: 'Zone', scope: 'section', teams: [] })).status, 403);
  assert.equal((await head.post('/notes', { team: teamB, date, text: 'hello' })).status, 403);
  assert.equal(
    (
      await head.post(`/teams/${teamB}/members`, {
        username: 'nope',
        name: 'No pe',
        profession: 'מקצוע 1',
        section: 'אזור 1',
      })
    ).status,
    403,
  );
  assert.equal((await give(head, teamB, 'sub4', 'readonlyLead')).status, 403);
  assert.equal((await head.get(`/assignments?from=${date}&to=${date}&teams=${teamB}`)).status, 403);
});
test('roles: nobody gives a role above their own, and the only lead stays', async () => {
  assert.equal(
    (await lead.post(`/teams/${teamA}/managers`, { username: 'mate', name: 'Xx', role: 'admin' })).status,
    403,
  );
  assert.equal(
    (await lead.post(`/teams/${teamA}/managers`, { username: 'mate', name: 'Xx', role: 'departmentLead' })).status,
    403,
  );
  assert.equal(
    (await lead.post(`/teams/${teamA}/managers`, { username: 'viewer', name: 'Viewer', role: 'readonlyLead' })).status,
    200,
  );
  const row = (await lead.get(`/members?teams=${teamA}`)).data.find((x: any) => x.role === 'teamLead');
  assert.equal((await lead.put(`/members/${row.id}/archived`, { archived: true })).data.code, 'ONLY_LEAD');
  assert.equal((await worker.put('/me/role', { role: 'admin' })).status, 403);
});
test('a permanent worker belongs to one team', async () => {
  const r = await admin.post(`/teams/${teamB}/members`, {
    username: 'worker',
    name: 'Xx',
    profession: 'אחר',
    section: 'אחר',
  });
  assert.equal(r.data.code, 'IN_OTHER_TEAM');
  assert.equal(r.data.params.team, 'Alpha');
});
test('input: unknown fields, operators and wrong ids are refused with a code only', async () => {
  assert.equal((await lead.post('/notes', { team: teamA, date: await day(1), text: 'a', admin: true })).status, 400);
  assert.equal(
    (await lead.post('/notes', { team: { $ne: null }, date: await day(1), text: 'a' })).data.code,
    'INVALID_INPUT',
  );
  assert.deepEqual(Object.keys((await lead.patch('/shifts/zzz', { title: 'a' })).data), ['code', 'params']);
});
test('a blocked word is refused, and a text can be reported to the admin', async () => {
  const d = await day(1);
  assert.equal((await lead.post('/notes', { team: teamA, date: d, text: 'you shit' })).data.code, 'BLOCKED_WORD');
  const n = (await lead.post('/notes', { team: teamA, date: d, text: 'fine' })).data;
  assert.equal((await worker.post('/reports', { kind: 'note', target: n.id })).status, 200);
  assert.equal((await other.post('/reports', { kind: 'note', target: n.id })).status, 403);
  const [r] = (await admin.get('/reports')).data;
  await admin.put(`/reports/${r.id}/closed`, { remove: true });
  assert.equal(await m.NoteModel.countDocuments({ _id: n.id }), 0);
});
test('a visitor sees nothing but their own request', async () => {
  const v = await s.client('stranger');
  assert.equal((await v.get('/me')).data.visitor, true);
  assert.equal((await v.get('/teams')).status, 403);
  assert.equal((await v.get('/join-requests')).status, 403);
  assert.equal(
    (await v.post('/join-requests', { fullName: 'Str Anger', teamName: 'New', reason: 'why not' })).status,
    200,
  );
  assert.equal(
    (await v.post('/join-requests', { fullName: 'Str Anger', teamName: 'New', reason: 'why not' })).data.code,
    'REQUEST_EXISTS',
  );
});
test('sign-out ends the session on the server, and an old cookie is dead', async () => {
  const c = await s.client('mate');
  const { cookie } = await c.get('/me');
  assert.equal((await c.post('/auth/logout')).status, 200);
  assert.equal((await fetch(`${s.base}/me`, { headers: { Cookie: cookie } })).status, 401);
});
test('a finished tour is remembered for the person, and only known tours', async () => {
  const c = await s.client('mate');
  assert.equal((await c.put('/me/tours', { id: 'home' })).status, 200);
  await c.put('/me/tours', { id: 'home' });
  assert.deepEqual((await c.get('/me')).data.tours, ['home']);
  assert.equal((await c.put('/me/tours', { id: 'other' })).status, 400);
});
test('my data: everything about me and nothing about another person', async () => {
  const { status, data } = await (await s.client('worker')).get('/me/data');
  assert.equal(status, 200);
  assert.equal(data.person.username, 'worker');
  assert.equal(data.teams[0].team, 'Alpha');
  assert.ok(!JSON.stringify(data).includes(mateId));
});
test('deleting my data leaves nothing with my id', async () => {
  const c = await s.client('worker');
  assert.equal((await c.del('/me')).status, 200);
  assert.equal(await m.PersonModel.countDocuments({ username: 'worker' }), 0);
  for (const [model, q] of [
    [m.MemberModel, { person: workerId }],
    [m.VacationModel, { person: workerId }],
    [m.AssignmentModel, { people: workerId }],
    [m.AssignmentModel, { 'tasks.person': workerId }],
    [m.SessionModel, { person: workerId }],
  ] as const) {
    assert.equal(await (model as any).countDocuments(q), 0, model.modelName);
  }
});
test('archiving a shift clears the days after today and keeps the past', async () => {
  const past = await day(-1);
  await m.AssignmentModel.create({ shift: shift('Day'), date: past, teams: [teamA], people: [mateId] });
  await lead.put(`/shifts/${shift('Day')}/archived`, { archived: true });
  assert.equal(await m.AssignmentModel.countDocuments({ shift: shift('Day'), date: { $gt: await day(0) } }), 0);
  assert.equal((await lead.get(`/assignments?from=${past}&to=${past}`)).data.shifts[0].title, 'Day');
});
test('too many sign-ins are stopped', async () => {
  const c = await s.client();
  let last = 0;
  for (let i = 0; i < 31; i += 1) last = (await c.get('/auth/options')).status;
  assert.equal(last, 429);
});
