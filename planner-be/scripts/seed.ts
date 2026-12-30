// LOCAL RUN ONLY: fills an empty local database with made-up people and shifts.
import mongoose from 'mongoose';
import { DEFAULT_SHIFTS, NIGHT_DUTY } from '../src/config/defaultShifts';
import { checkEnv, env } from '../src/config/env';
import {
  ALL_MODELS,
  AssignmentModel,
  DepartmentModel,
  GrantModel,
  JoinRequestModel,
  MemberModel,
  NoteModel,
  PersonModel,
  ShiftModel,
  TableModel,
  TeamModel,
  VacationModel,
} from '../src/models';
import { putPerson } from '../src/services/assignments.service';
import { fillTrack } from '../src/services/vacations.service';
import type { Shift, VacationTrack } from '../src/types/types';
import { addDays, today, weekdayOf } from '../src/utils/dates';

checkEnv();
if (!env.local) throw new Error('the seed only runs against the local database');
await mongoose.connect(env.mongo);
await Promise.all(ALL_MODELS.map((m) => m.init()));
if (await PersonModel.countDocuments()) {
  console.log('Local data already exists, nothing added.');
} else {
  await seed();
  console.log('Made-up data added.');
}
await mongoose.disconnect();

async function seed() {
  const d = (n: number) => addDays(today(), n);
  const ALL = [0, 1, 2, 3, 4, 5, 6];
  const [depA, depB] = await DepartmentModel.create([
    { name: 'מחלקה צפון (דוגמה)', section: 'אזור ראשי', subject: 'תפעול', color: '#8ECAE6' },
    { name: 'מחלקה דרום (דוגמה)', section: 'אזור ראשי', subject: 'שירות', color: '#F4C095' },
  ]);
  const teams = await TeamModel.create([
    { name: 'צוות אלון (דוגמה)', section: 'אזור ראשי', type: 'web', department: depA._id, showBalance: true },
    { name: 'צוות ברוש (דוגמה)', section: 'אזור ראשי', type: 'סוג 1', department: depA._id, allowTaskAssign: true },
    { name: 'צוות גפן (דוגמה)', section: 'אזור 1', type: 'סוג 4', department: depB._id },
  ]);

  let n = 0;
  const LEVELS = ['רמה 1', 'רמה 2', 'רמה 4', 'רמה 9', undefined];
  const person = (name: string, username: string, extra = {}) =>
    PersonModel.create({
      name,
      username,
      workId: String(1000000 + (n += 1)),
      phone: '0500000000',
      gender: n % 2 ? 'female' : 'male',
      level: LEVELS[n % 5],
      endDate: d(n * 4 - 6),
      ...extra,
    });
  const demo = await person('משתמש הדגמה', 'demo', { globalRoles: ['admin', 'seniorManager'], isMonitor: true });
  await GrantModel.create([
    { person: demo._id, role: 'departmentHead', teams: teams.map((t) => t._id) },
    { person: demo._id, role: 'departmentLead', teams: [teams[0]._id, teams[1]._id] },
    { person: demo._id, role: 'readonlyLead', teams: [teams[0]._id] },
    { person: demo._id, role: 'taskAssigner', teams: [teams[0]._id] },
  ]);
  const deptLead = await person('שני ראש-מחלקה', 'deptlead');
  await GrantModel.create({ person: deptLead._id, role: 'departmentLead', teams: [teams[0]._id, teams[1]._id] });
  const assigner = await person('גיא משבץ', 'assigner');
  await GrantModel.create({ person: assigner._id, role: 'taskAssigner', teams: [teams[0]._id] });
  const viewer = await person('הדס צופה', 'viewer');
  await GrantModel.create({ person: viewer._id, role: 'readonlyLead', teams: [teams[1]._id] });

  const NAMES = [
    ['נועה דוגמה', 'עידו דוגמה', 'מאיה דוגמה', 'יונתן דוגמה', 'תמר דוגמה', 'איתי דוגמה', 'אלה דוגמה'],
    ['רוני הדגמה', 'אורי הדגמה', 'שירה הדגמה', 'דניאל הדגמה', 'ליאור הדגמה', 'יעל הדגמה'],
    ['עומר ניסיון', 'הילה ניסיון', 'רועי ניסיון', 'מיכל ניסיון'],
  ];
  const TRACKS: VacationTrack[] = ['three-a', 'three-b', 'two-a', 'two-b', 'four-a-early', 'three-c', 'weekly'];
  const crews: string[][] = [];
  let w = 0;
  for (const [t, names] of NAMES.entries()) {
    const crew: string[] = [];
    for (const [i, name] of names.entries()) {
      const p = await person(name, i === 0 ? `lead${t + 1}` : `worker${(w += 1)}`);
      const onCall = i === names.length - 1;
      await MemberModel.create({
        person: p._id,
        team: teams[t]._id,
        role: i === 0 ? 'teamLead' : 'readonly',
        profession: `מקצוע ${(i % 4) + 1}`,
        section: teams[t].section,
        onCall,
        activeDates: onCall ? [0, 1, 2, 5, 6, 9, 12, 13].map(d) : [],
        track: onCall ? null : TRACKS[i % TRACKS.length],
      });
      if (!onCall) crew.push(String(p._id));
    }
    crews.push(crew);
  }
  // The demo user also works in the first team, as a second lead.
  await MemberModel.create({
    person: demo._id,
    team: teams[0]._id,
    role: 'teamLead',
    profession: 'מקצוע 1',
    section: 'אזור ראשי',
  });

  const all: Shift[][] = [];
  for (const team of teams) {
    const common = { teams: [team._id], kind: 'shift', weekdays: ALL };
    const main = await ShiftModel.create(
      [
        {
          ...common,
          title: 'בוקר',
          color: '#8ECAE6',
          startTime: '07:00',
          endTime: '15:00',
          operational: true,
          order: 1,
          staffing: 2,
          dailyTasks: ALL.map((weekday) => ({ weekday, tasks: ['בדיקת עמדה', 'עדכון יומן'] })),
        },
        {
          ...common,
          title: 'ערב',
          color: '#FFB703',
          startTime: '15:00',
          endTime: '23:00',
          operational: true,
          order: 2,
          staffing: 1,
        },
        {
          ...common,
          title: 'לילה',
          color: '#9D8DF1',
          startTime: '23:00',
          endTime: '07:00',
          order: 3,
          staffing: 1,
          weight: 2,
        },
        {
          ...common,
          title: 'תגבור',
          color: '#A3D9C9',
          startTime: '10:00',
          endTime: '14:00',
          optional: true,
          weekdays: [],
          notes: 'לפי הצורך',
        },
        {
          ...common,
          title: 'ישיבת צוות',
          color: '#D8C4F0',
          startTime: '09:00',
          endTime: '10:00',
          optional: true,
          weekdays: [],
          archivedAt: new Date(),
        },
        ...DEFAULT_SHIFTS.map((x) => ({ ...x, teams: [team._id] })),
        ...(team.section === 'אזור ראשי' ? [{ ...NIGHT_DUTY, teams: [team._id], weekdays: ALL, order: 4 }] : []),
      ] as never[],
      { ordered: true },
    );
    all.push(main.map((s) => (s as unknown as { toObject(): Shift }).toObject()));
  }
  const both = await ShiftModel.create({
    title: 'כוננות משותפת',
    kind: 'shift',
    scope: 'department',
    teams: [teams[0]._id, teams[1]._id],
    color: '#F7B7A3',
    startTime: '18:00',
    endTime: '22:00',
    weekdays: [1, 3],
    staffing: 1,
    order: 5,
  });
  const duty = (title: string, system: string, startTime: string, endTime: string, color: string, order: number) => ({
    title,
    system,
    startTime,
    endTime,
    color,
    order,
    kind: 'shift',
    scope: 'section',
    section: 'אזור ראשי',
    weekdays: ALL,
  });
  const duties = await ShiftModel.create(
    [
      duty('תורנות בוקר', 'dutyMorning', '07:00', '15:00', '#FFECAB', 1),
      duty('תורנות ערב', 'dutyEvening', '15:00', '23:00', '#FFECAB', 2),
      duty('תורנות לילה', 'dutyNight', '23:00', '07:00', '#C9D6F2', 3),
      duty('תורנות כללית', 'dutyGeneral', '08:00', '20:00', '#D5EAD8', 4),
      duty('תורנות שדה', 'dutyField', '08:00', '20:00', '#E5DDF3', 5),
      duty('אחראי קשר', 'contactLead', '08:00', '17:00', '#FFFFFF', 6),
      duty('אחראי לילה', 'nightLead', '20:00', '08:00', '#FFFFFF', 7),
    ] as never[],
    { ordered: true },
  );

  // Two weeks back to three weeks ahead; some evenings are left open on purpose.
  const pickShift = (t: number, title: string) => all[t].find((s) => s.title === title)!;
  for (const t of teams.keys()) {
    const crew = crews[t];
    for (let day = -14; day <= 21; day += 1) {
      const date = d(day);
      const pick = (k: number) => crew[(day + 14 + k) % crew.length];
      await putPerson(pickShift(t, 'בוקר'), date, pick(0));
      if (day % 4 !== 2) await putPerson(pickShift(t, 'בוקר'), date, pick(1));
      if (day % 5 !== 3) await putPerson(pickShift(t, 'ערב'), date, pick(2));
      await putPerson(pickShift(t, 'לילה'), date, pick(3));
      if (day % 3 === 0) await putPerson(pickShift(t, 'סידור המחסן'), date, pick(1));
      if (t < 2 && day % 2 === 0) await putPerson(pickShift(t, 'תורנות לילה'), date, pick(4));
      if (t === 0 && [1, 3].includes(weekdayOf(date))) await putPerson(both.toObject(), date, pick(4));
      await AssignmentModel.updateOne({ shift: pickShift(t, 'בוקר')._id, date }, {
        $push: {
          tasks: {
            $each: [
              { person: pick(0), text: 'העברת משמרת', done: day < 0 },
              { person: pick(0), text: 'דיווח סיכום', done: false },
            ],
          },
        },
        ...(day === 0 ? { leadNote: 'להתחיל בעמדה 2' } : {}),
      } as never);
      if (day < 0)
        await AssignmentModel.updateOne(
          { shift: pickShift(t, 'בוקר')._id, date },
          { $set: { 'tasks.$[g].done': true } },
          { arrayFilters: [{ 'g.person': null }] },
        );
    }
    for (const person of crew.slice(1, 4)) {
      const m = await MemberModel.findOne({ person, team: teams[t]._id }).lean();
      if (m) await fillTrack(m);
    }
    await NoteModel.create([
      { team: teams[t]._id, date: today(), text: 'זו הודעה לדוגמה: נפגשים ב-09:00.', author: crew[0] },
      { team: teams[t]._id, date: d(1), text: 'מחר יש ביקור בעמדה.', author: crew[0] },
    ]);
  }
  await MemberModel.updateMany({ onCall: false }, { filledTo: today() });

  const absence = (title: string) => pickShift(0, title)._id;
  await VacationModel.create([
    {
      person: crews[0][1],
      team: teams[0]._id,
      shift: absence('חופשה'),
      title: 'חופשה',
      description: 'אירוע משפחתי',
      startDate: d(16),
      endDate: d(17),
    },
    {
      person: crews[0][2],
      team: teams[0]._id,
      shift: null,
      title: 'אחר',
      description: 'סידור אישי',
      startDate: d(4),
      endDate: d(4),
      startTime: '10:00',
      endTime: '13:00',
    },
    {
      person: crews[0][3],
      team: teams[0]._id,
      shift: absence('חופשה'),
      title: 'חופשה',
      startDate: d(-20),
      endDate: d(-19),
      status: 'approved',
      decidedBy: crews[0][0],
      decidedAt: new Date(),
    },
    {
      person: crews[0][1],
      team: teams[0]._id,
      shift: absence('חופשה'),
      title: 'חופשה',
      description: 'טיול',
      startDate: d(-9),
      endDate: d(-8),
      status: 'rejected',
      decidedBy: crews[0][0],
      decidedAt: new Date(),
    },
  ]);
  const ids = teams.map((t) => t._id);
  await TableModel.create([
    { name: 'כל הצוותים (דוגמה)', view: 'screen', teams: ids, createdBy: demo._id },
    {
      name: 'טבלה משותפת (דוגמה)',
      view: 'grid',
      teams: ids,
      createdBy: demo._id,
      groups: [
        { name: 'בקרים', shifts: all.map((s) => s[0]._id) },
        { name: 'ערבים', shifts: all.map((s) => s[1]._id) },
      ],
    },
  ]);
  await JoinRequestModel.create({
    username: 'newcomer1',
    fullName: 'מצטרף לדוגמה',
    workId: '2000001',
    role: 'ראש צוות',
    teamName: 'צוות חדש',
    reason: 'המליצו לי עליו',
  });
  const coord = await PersonModel.create({ username: 'coord1', name: 'רכז דוגמה א' });
  await AssignmentModel.create([
    { shift: duties[0]._id, date: today(), people: [coord._id] },
    { shift: duties[3]._id, date: today(), people: [crews[0][0]] },
    { shift: duties[5]._id, date: today(), people: [], department: depA._id },
  ]);
}
