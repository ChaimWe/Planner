// The rules of the move from the old database to the new one. Nothing here touches a database.
import type {
  Assignment,
  Department,
  Grant,
  GrantRole,
  Id,
  JoinRequest,
  Member,
  Note,
  Person,
  Shift,
  SystemCode,
  TableView,
  Task,
  Team,
  Vacation,
  VacationTrack,
} from '../../src/types/types';
import { GRANT_ROLES, KINDS, MAIN_SECTION, PROFESSIONS, SECTIONS } from '../../src/types/types';
import { hasBlockedWord } from '../../src/utils/wordFilter';
import type { OldData, OldShift, OldTask, OldUser } from './old.types';

/**
 * lost: something real does not reach the new database. changed: it arrives, but not as it was.
 * check: it arrives as it was, and a person should look at it. left: not needed in the new system.
 */
export type Level = 'lost' | 'changed' | 'check' | 'left';
/** `ref` is a collection and an id, never a name or a text: the list may be kept or sent. */
export interface Issue {
  level: Level;
  what: string;
  ref: string;
}
type Row<T> = Omit<T, '_id'>;
export interface NewData {
  people: Person[];
  members: Row<Member>[];
  grants: Row<Grant>[];
  teams: Team[];
  departments: Department[];
  shifts: Shift[];
  assignments: (Omit<Assignment, 'tasks'> & { tasks: Row<Task>[] })[];
  notes: Row<Note>[];
  vacations: Vacation[];
  tables: TableView[];
  joinRequests: JoinRequest[];
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** The old code recognised these by their title. The only place where the new system reads a title. */
const ABSENCE_CODES: Record<string, SystemCode> = {
  חופשה: 'vacation',
  'חזרה מחופשה': 'vacationReturn',
  'יציאה לחופשה צהריים': 'leaveNoon',
  'יציאה לחופשה בוקר': 'leaveMorning',
  'יציאה לחופשה שבועית': 'leaveWeekly',
};
const NIGHT = 'תורנות לילה';
const SECTION_CODES: Record<string, SystemCode> = {
  'תורנות בוקר': 'dutyMorning',
  'אחראי בוקר': 'dutyMorning',
  'תורנות ערב': 'dutyEvening',
  'אחראי ערב': 'dutyEvening',
  [NIGHT]: 'dutyNight',
  'תורנות כללית': 'dutyGeneral',
  'תורנות שדה': 'dutyField',
  'אחראי קשר': 'contactLead',
  'אחראי לילה': 'nightLead',
};
const OTHER = 'אחר';
const GREY = '#A7B0B4';

const israel = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jerusalem',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
/** The old system kept a day as midnight in Israel, which is 21:00 or 22:00 of the day before in UTC. */
export const dayOf = (d: Date | string | null | undefined) => {
  const at = d ? new Date(d) : null;
  return at && !Number.isNaN(at.getTime()) ? israel.format(at) : null;
};

/** The same choice of days as `calculateVacationSlots` of the old server. */
export const trackOf = (u: OldUser): VacationTrack | null => {
  const i = u.vacationGroupIndex ?? -1;
  if (u.vacationGroup === 'everyweeks') return 'weekly';
  if (u.vacationGroup === 'onceEveryThreeWeeks') return (['three-a', 'three-b', 'three-c'] as const)[i] ?? null;
  if (u.vacationGroup !== 'onceEveryTwoWeeks') return null;
  if (u.vacationType !== 'fourDays') return (['two-a', 'two-b'] as const)[i] ?? null;
  return u.vacationTypeVersion === 2
    ? ((['four-a-late', 'four-b-late'] as const)[i] ?? null)
    : ((['four-a-early', 'four-b-early'] as const)[i] ?? null);
};

export const colorOf = (c: string | null | undefined): string | null => {
  const s = (c ?? '').trim();
  if (/^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return s;
  if (/^#[0-9a-f]{3}$/i.test(s)) return `#${[...s.slice(1)].map((x) => x + x).join('')}`;
  const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/.exec(s);
  if (rgb)
    return `#${rgb
      .slice(1)
      .map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0'))
      .join('')}`;
  return null;
};

/** The teams of a user, and whether the user is in the archive there. The last word of the archive list counts, as in the old code. */
const teamsOf = (u: OldUser) => {
  const out = new Map<string, boolean>();
  for (const t of u.teamViewPermissions ?? []) if (t) out.set(String(t), false);
  for (const a of u.archive ?? []) if (a?.team) out.set(String(a.team), Boolean(a.state));
  return out;
};

export const convert = (old: OldData, now = new Date()): { data: NewData; issues: Issue[] } => {
  const issues: Issue[] = [];
  const say = (level: Level, what: string, collection: keyof OldData, id: unknown) =>
    issues.push({ level, what, ref: `${collection}/${id}` });
  /** Trimmed, and no longer than the new field allows. */
  const cut = (v: string | null | undefined, max: number, field: string, collection: keyof OldData, id: unknown) => {
    const s = String(v ?? '').trim();
    if (s.length <= max) return s;
    say('lost', `${field}: only the first ${max} characters fit`, collection, id);
    return s.slice(0, max).trim();
  };
  const read = (v: string, collection: keyof OldData, id: unknown) => {
    if (hasBlockedWord(v)) say('check', 'a text has a blocked word', collection, id);
    return v;
  };
  const sectionOf = (v: string | null | undefined, collection: keyof OldData, id: unknown) => {
    const s = (v ?? '').trim();
    if (s && !(SECTIONS as readonly string[]).includes(s))
      say('check', 'the section is not in the list of the new system', collection, id);
    return s || OTHER;
  };

  // --- Departments and teams ----------------------------------------------------------------------------------------
  const departments = new Map<string, Department>();
  const departmentIds = new Map<string, Id>();
  const departmentOfTeam = new Map<string, Id>();
  for (const d of old.departments) {
    const name = cut(d.name, 40, 'department name', 'departments', d._id) || `? ${d._id}`;
    const section = sectionOf(d.section, 'departments', d._id);
    const key = `${name}|${section}`;
    const twin = departments.get(key);
    if (twin) say('changed', 'joined with a department of the same name and section', 'departments', d._id);
    else {
      const color = colorOf(d.color);
      if (!color) say('changed', 'the colour was not readable and is now grey', 'departments', d._id);
      departments.set(key, {
        _id: d._id,
        name,
        section,
        subject: cut(d.subject, 60, 'department subject', 'departments', d._id),
        color: color ?? GREY,
      });
    }
    const id = departments.get(key)!._id;
    departmentIds.set(String(d._id), id);
    for (const t of d.teams ?? []) {
      const other = departmentOfTeam.get(String(t));
      if (!other) departmentOfTeam.set(String(t), id);
      else if (String(other) !== String(id))
        say('lost', 'a team was in two departments and stays in the first', 'teams', t);
    }
  }

  const teams = new Map<string, Team>();
  const teamNames = new Set<string>();
  for (const t of old.teams) {
    let name = cut(t.name, 40, 'team name', 'teams', t._id) || `? ${t._id}`;
    if (teamNames.has(name)) {
      say('changed', 'the team name was taken and got a number', 'teams', t._id);
      const base = name.slice(0, 35);
      for (let n = 2; teamNames.has(name); n += 1) name = `${base} (${n})`;
    }
    teamNames.add(name);
    const from = t.display?.active ? dayOf(t.display.date) : null;
    if (t.display?.active && !from) say('check', 'the view lock has no date and is off', 'teams', t._id);
    if (!t.type) say('changed', 'the team had no type and is now "web"', 'teams', t._id);
    teams.set(String(t._id), {
      _id: t._id,
      name,
      section: sectionOf(t.section, 'teams', t._id),
      type: t.type ?? 'web',
      department: departmentOfTeam.get(String(t._id)) ?? null,
      viewLock: { active: Boolean(from), from },
      showBalance: Boolean(t.isVisibleValue),
      allowTaskAssign: Boolean(t.permitTaskAssign),
    });
  }
  const knownTeams = (ids: (Id | null | undefined)[] | undefined) =>
    [...new Set((ids ?? []).filter(Boolean).map(String))].flatMap((id) => teams.get(id)?._id ?? []);

  // --- People: one record for all the users of one username ---------------------------------------------------------
  const byUsername = new Map<string, OldUser[]>();
  for (const u of old.users) {
    const username = (u.username ?? '').trim().toLowerCase();
    if (!username || username.length > 60) {
      say('lost', 'a user without a usable username', 'users', u._id);
      continue;
    }
    byUsername.set(username, [...(byUsername.get(username) ?? []), u]);
  }
  const people = new Map<string, Person>();
  /** Old user id -> the person. */
  const personOf = new Map<string, Id>();
  /** People who are kept: with a role, or named somewhere in the roster. */
  const needed = new Set<string>();
  const members: Row<Member>[] = [];
  const grants: Row<Grant>[] = [];

  for (const [username, unsorted] of byUsername) {
    // The newest record speaks first; an empty field is filled from the others.
    const users = [...unsorted].sort((a, b) => (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0));
    const main = users[0];
    const id = main._id;
    const first = <K extends keyof OldUser>(k: K) =>
      users.map((u) => u[k]).find((v) => v !== undefined && v !== null && v !== '');
    for (const k of ['name', 'workId', 'phone'] as const)
      if (new Set(users.map((u) => (u[k] ?? '').trim()).filter(Boolean)).size > 1)
        say('check', `the users of one person had a different ${k}; the newest was kept`, 'users', id);
    const short = (k: 'workId' | 'phone', max: number) => {
      const v = String(first(k) ?? '').trim();
      if (v.length > max) say('lost', `${k} is longer than ${max} and was left empty`, 'users', id);
      return v && v.length <= max ? v : undefined;
    };
    const gender = first('gender');
    const admin = users.some((u) => u.role === 'admin');
    if (admin) say('check', 'an admin: make sure this person should still be one', 'users', id);
    people.set(String(id), {
      _id: id,
      username,
      name: cut(first('name') as string | undefined, 60, 'name', 'users', id) || username,
      workId: short('workId', 7),
      phone: short('phone', 20),
      gender: gender === 'male' || gender === 'female' ? gender : null,
      level: first('level') as string | undefined,
      endDate: dayOf(first('endDate') as Date | undefined),
      isMonitor: users.some((u) => u.isMonitor),
      globalRoles: admin ? ['admin'] : [],
      tours: [],
    });
    for (const u of users) personOf.set(String(u._id), id);
    if (admin) needed.add(String(id));

    // A worker or a lead: one membership for each team.
    const own = new Map<string, Row<Member>>();
    for (const u of users.filter((x) => x.role === 'readonly' || x.role === 'teamLead')) {
      const onCall = Boolean(u.isonCall);
      const track = onCall ? null : trackOf(u);
      if (!onCall && u.vacationGroup && !track)
        say('lost', 'the vacation track is not one of the ten and was left empty', 'users', u._id);
      if (track && !track.startsWith('four') && u.vacationType === 'fourDays')
        say('check', 'a four-day vacation on a track that has none: compare the days', 'users', u._id);
      const profession = u.profession ?? OTHER;
      if (!(PROFESSIONS as readonly string[]).includes(profession))
        say('check', 'the profession is not in the list of the new system', 'users', u._id);
      for (const [t, archived] of teamsOf(u)) {
        const team = teams.get(t);
        if (!team) {
          say('left', 'a place in a team that no longer exists', 'users', u._id);
          continue;
        }
        const dates = (u.activeDates ?? [])
          // Dates of no known team counted in every team of the person.
          .filter((a) => !a?.team || !teams.has(String(a.team)) || String(a.team) === t)
          .flatMap((a) => a?.date ?? [])
          .flatMap((d) => dayOf(d) ?? []);
        const m: Row<Member> = {
          person: id,
          team: team._id,
          role: u.role as Member['role'],
          profession,
          section: u.section ? sectionOf(u.section, 'users', u._id) : team.section,
          active: u.active !== false,
          onCall,
          activeDates: onCall ? [...new Set(dates)].sort() : [],
          archivedAt: archived ? (u.updatedAt ?? now) : null,
          track,
          filledTo: null,
        };
        const twin = own.get(t);
        if (!twin) own.set(t, m);
        else {
          say('changed', 'two users of one person in one team became one member', 'users', u._id);
          const rank = (x: Row<Member>) =>
            (x.archivedAt ? 0 : 4) + (x.active ? 2 : 0) + (x.role === 'teamLead' ? 1 : 0);
          if (rank(m) > rank(twin)) own.set(t, m);
        }
      }
    }
    members.push(...own.values());

    for (const role of GRANT_ROLES) {
      const all = users
        .filter((u) => u.role === role)
        .flatMap((u) => [...teamsOf(u)].map(([t, archived]) => ({ t, archived, active: u.active !== false })))
        .filter((x) => teams.has(x.t));
      if (!all.length) continue;
      const live = all.filter((x) => !x.archived && x.active);
      // One role has one archive mark for all its teams, so teams in the archive stay only when nothing else is left.
      const use = live.length ? live : all;
      if (use.length < all.length) say('changed', 'a role lost the teams where it was in the archive', 'users', id);
      grants.push({
        person: id,
        role: role as GrantRole,
        teams: knownTeams(use.map((x) => teams.get(x.t)!._id)),
        archivedAt: use.some((x) => !x.archived) ? null : (main.updatedAt ?? now),
        active: use.some((x) => x.active),
      });
    }
  }
  for (const x of [...members, ...grants]) needed.add(String(x.person));
  const placed = new Set(members.map((m) => `${m.person}|${m.team}`));
  const workers = new Set(
    old.users.filter((u) => u.role === 'readonly' || u.role === 'teamLead').map((u) => String(u._id)),
  );
  for (const t of old.teams)
    for (const u of t.members ?? [])
      if (workers.has(String(u)) && personOf.has(String(u)) && !placed.has(`${personOf.get(String(u))}|${t._id}`))
        say('lost', 'listed in a team without a permission for it: not a member there', 'users', u);

  // --- Shifts --------------------------------------------------------------------------------------------------------
  const shifts = new Map<string, Shift>();
  const timeOf = (v: string | undefined, id: Id) => {
    const s = (v ?? '').trim().replace(/^(\d):/, '0$1:');
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) return s;
    say('changed', 'an hour was not readable and is now 00:00', 'shifts', id);
    return '00:00';
  };
  const convertShift = (s: OldShift): Shift | null => {
    const kind = KINDS.find((k) => k === s.type);
    const own = knownTeams(s.team);
    const title = (s.title ?? '').trim();
    // The night duty of a team was marked as a shift of the section too, but it always belonged to its team.
    const section = Boolean(s.issection) && !(title === NIGHT && own.length);
    if (!kind) say('lost', 'a shift of a kind that does not exist any more', 'shifts', s._id);
    else if (!section && !own.length) say('lost', 'a shift of a team that no longer exists', 'shifts', s._id);
    if (!kind || (!section && !own.length)) return null;

    let system: SystemCode | null = null;
    if (section) system = SECTION_CODES[title] ?? null;
    else if (kind === 'absence') system = ABSENCE_CODES[title] ?? null;
    else if (kind === 'shift' && title === NIGHT) system = 'nightDuty';
    if (section && !system)
      say('check', 'a section shift with an unknown title: only an admin can fill it', 'shifts', s._id);

    const color = s.color === 'gray' ? GREY : colorOf(s.color);
    if (!color) say('changed', 'the colour was not readable and is now grey', 'shifts', s._id);
    const weight = s.scaleValue ?? 1;
    const goodWeight = [0, 0.5, 1, 1.5, 2].includes(weight);
    if (!goodWeight) say('changed', 'the weight was outside 0-2 and is now 1', 'shifts', s._id);
    const staffing = Math.min(30, Math.max(0, Math.round(s.staffing ?? 0)));
    if (staffing !== (s.staffing ?? 0)) say('changed', 'the staffing was outside 0-30', 'shifts', s._id);

    const daily = new Map<number, string[]>();
    for (const d of s.dailyTasks ?? []) {
      const weekday = WEEKDAYS.indexOf((d?.day ?? '').toLowerCase());
      const tasks = (d?.tasks ?? []).map((t) => cut(t, 60, 'daily task', 'shifts', s._id)).filter(Boolean);
      if (!tasks.length) continue;
      if (weekday < 0) say('lost', 'daily tasks without a day', 'shifts', s._id);
      else daily.set(weekday, [...(daily.get(weekday) ?? []), ...tasks]);
    }
    return {
      _id: s._id,
      title: cut(title, 25, 'shift title', 'shifts', s._id) || '?',
      notes: cut(s.notes, 30, 'shift notes', 'shifts', s._id),
      kind,
      scope: section ? 'section' : s.isDepartment ? 'department' : 'team',
      teams: section ? [] : own,
      section: section ? (s.section ?? MAIN_SECTION) : null,
      color: color ?? GREY,
      startTime: timeOf(s.startTime, s._id),
      endTime: timeOf(s.endTime, s._id),
      fullDay: Boolean(s.isFullDay),
      weekdays: [...new Set((s.daysOfWeek ?? []).map((d) => WEEKDAYS.indexOf(d)))].filter((d) => d >= 0).sort(),
      optional: Boolean(s.nonRecurring),
      operational: Boolean(s.isOperational),
      locked: Boolean(s.blocked) || system !== null,
      order: Math.max(0, s.prioritization ?? 0),
      staffing,
      weight: goodWeight ? weight : 1,
      dailyTasks: [...daily].sort(([a], [b]) => a - b).map(([weekday, tasks]) => ({ weekday, tasks })),
      system,
      // The old site hid a shift that was in the archive or not active.
      archivedAt: s.archives || s.isActive === false ? (s.updatedAt ?? now) : null,
    };
  };
  const codes = new Set<string>();
  for (const s of old.shifts) {
    const made = convertShift(s);
    if (!made) continue;
    shifts.set(String(s._id), made);
    if (!made.system || made.scope === 'section' || made.archivedAt) continue;
    for (const t of made.teams) {
      const key = `${t}|${made.system}`;
      if (codes.has(key)) say('check', 'a team has two shifts with the same system role', 'shifts', s._id);
      codes.add(key);
    }
  }
  const onTrack = new Set(members.filter((m) => m.track && !m.archivedAt && m.active).map((m) => String(m.team)));
  for (const t of onTrack)
    if (!codes.has(`${t}|vacation`) || !codes.has(`${t}|vacationReturn`))
      say('check', 'workers are on vacation tracks, but the vacation shifts were not recognised by title', 'teams', t);

  // --- The roster ---------------------------------------------------------------------------------------------------
  type NewAssignment = NewData['assignments'][number];
  const assignments = new Map<string, NewAssignment>();
  const assignmentOfSlot = new Map<string, NewAssignment>();
  const personIn = (u: Id | undefined, collection: keyof OldData, id: Id) => {
    const p = u && personOf.get(String(u));
    if (!p) say('lost', 'names a user that no longer exists', collection, id);
    else needed.add(String(p));
    return p || null;
  };
  /** Tasks that an earlier record already brought are not written twice. */
  const addTasks = (
    a: NewAssignment,
    person: Id | null,
    list: OldTask[] | undefined,
    from: 'slots' | 'slotTasks',
    id: Id,
  ) => {
    const before = a.tasks.filter((t) => String(t.person) === String(person));
    for (const t of list ?? []) {
      const text = read(cut(t?.task, 60, 'task', from, id), from, id);
      if (!text) continue;
      const twin = before.find((b) => b.text === text);
      if (twin) twin.done ||= Boolean(t.completed);
      else a.tasks.push({ person, text, done: Boolean(t.completed) });
    }
  };
  for (const s of old.slots) {
    const shift = shifts.get(String(s.shift));
    const date = dayOf(s.date);
    if (!shift || !date) {
      say(
        'lost',
        shift ? 'a day of the roster without a date' : 'a day of the roster whose shift is gone',
        'slots',
        s._id,
      );
      continue;
    }
    const key = `${shift._id}|${date}`;
    let a = assignments.get(key);
    if (a) say('changed', 'joined with another record of the same shift and date', 'slots', s._id);
    else {
      a = {
        _id: s._id,
        shift: shift._id,
        date,
        teams: shift.teams,
        people: [],
        leadNote: '',
        tasks: [],
        department: null,
      };
      assignments.set(key, a);
    }
    assignmentOfSlot.set(String(s._id), a);
    for (const u of s.users ?? []) {
      const p = personIn(u, 'slots', s._id);
      if (p && !a.people.some((x) => String(x) === String(p))) a.people.push(p);
    }
    const note = (s.teamLeadNote ?? '').trim();
    if (note && note !== a.leadNote)
      a.leadNote = read(
        cut(a.leadNote ? `${a.leadNote} | ${note}` : note, 50, 'lead note', 'slots', s._id),
        'slots',
        s._id,
      );
    addTasks(a, null, s.globalTasks, 'slots', s._id);
    if (s.departmentResponsible) {
      const d = departmentIds.get(String(s.departmentResponsible));
      if (!d) say('lost', 'names a department that no longer exists', 'slots', s._id);
      else a.department ??= d;
    }
  }
  for (const s of old.slotTasks) {
    const some = (s.taskByUser ?? []).filter((e) => e?.tasks?.some((t) => t?.task?.trim()));
    if (!some.length) continue;
    const a = assignmentOfSlot.get(String(s.slotId));
    if (!a) {
      say('lost', 'personal tasks of a day that is gone', 'slotTasks', s._id);
      continue;
    }
    for (const e of some) {
      const p = personIn(e.user, 'slotTasks', s._id);
      if (!p) continue;
      if (a.people.some((x) => String(x) === String(p))) addTasks(a, p, e.tasks, 'slotTasks', s._id);
      else say('lost', 'personal tasks of someone who is not on the shift', 'slotTasks', s._id);
    }
  }

  // --- Notes, vacations, tables, requests ---------------------------------------------------------------------------
  const notes: Row<Note>[] = [];
  for (const n of old.notifications) {
    const texts = (n.messages ?? []).filter((m) => m?.trim());
    if (!texts.length) continue;
    const team = teams.get(String(n.team));
    const date = dayOf(n.date);
    if (!team || !date) {
      say('lost', 'messages without a team or a date', 'notifications', n._id);
      continue;
    }
    for (const m of texts)
      notes.push({
        team: team._id,
        date,
        text: read(cut(m, 500, 'message', 'notifications', n._id), 'notifications', n._id),
        author: null,
        createdAt: n._id.getTimestamp(),
        editedAt: null,
      });
  }

  const vacations: Vacation[] = [];
  const today = dayOf(now)!;
  for (const v of old.vacations) {
    const person = personIn(v.requestedBy, 'vacations', v._id);
    if (!person) continue;
    const places = members.filter((m) => String(m.person) === String(person));
    const open = places.filter((m) => !m.archivedAt);
    const team =
      teams.get(String(v.teamId))?._id ??
      (open.length === 1 ? open[0].team : places.length === 1 ? places[0].team : null);
    let startDate = dayOf(v.startDate);
    let endDate = dayOf(v.endDate);
    if (!team || !startDate || !endDate) {
      say('lost', 'a vacation request without a known team or dates', 'vacations', v._id);
      continue;
    }
    if (endDate < startDate) {
      say('changed', 'the dates of a vacation request were in the wrong order', 'vacations', v._id);
      [startDate, endDate] = [endDate, startDate];
    }
    const title = (v.title ?? '').trim();
    const named = [...shifts.values()].filter(
      (s) => s.kind === 'absence' && s.teams.some((t) => String(t) === String(team)) && s.title === title,
    );
    const shift = named.find((s) => !s.archivedAt) ?? named[0] ?? null;
    if (!shift && title !== OTHER)
      say('check', 'the kind of a vacation request was not found by its title', 'vacations', v._id);
    const status = v.status === 'approved' || v.status === 'rejected' ? v.status : 'pending';
    // The old system did not put an approved request on the board, and the move does not change the roster.
    if (status === 'approved' && endDate >= today)
      say('check', 'an approved vacation that is still ahead: see that it is on the board', 'vacations', v._id);
    const hour = (t: string | undefined) => (t && /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : null);
    vacations.push({
      _id: v._id,
      person,
      team,
      shift: shift?._id ?? null,
      title: cut(title, 40, 'vacation title', 'vacations', v._id) || OTHER,
      description: read(cut(v.description, 300, 'vacation description', 'vacations', v._id), 'vacations', v._id),
      startDate,
      endDate,
      startTime: hour(v.startTime),
      endTime: hour(v.endTime),
      status,
      decidedBy: null,
      decidedAt: null,
      createdAt: v.createdAt ?? v._id.getTimestamp(),
    });
  }

  const tables: TableView[] = [];
  for (const t of old.tables) {
    const own = knownTeams(t.teams);
    if (!own.length) {
      say('lost', 'a saved table with no team that exists', 'tables', t._id);
      continue;
    }
    const groups = (t.groups ?? []).map((g) => ({
      name: cut(g.name, 40, 'group name', 'tables', t._id) || '?',
      shifts: [...new Set((g.shifts ?? []).map(String))].flatMap((id) => shifts.get(id)?._id ?? []),
    }));
    if (groups.some((g) => !g.shifts.length))
      say('left', 'a group of a table with no shift that exists', 'tables', t._id);
    const by = personOf.get(String(t.createdBy));
    tables.push({
      _id: t._id,
      name: cut(t.name, 40, 'table name', 'tables', t._id) || '?',
      view: t.isBlock ? 'screen' : 'grid',
      teams: own,
      groups: groups.filter((g) => g.shifts.length),
      createdBy: by && needed.has(String(by)) ? by : null,
    });
  }

  const withRole = new Set([
    ...[...members, ...grants].map((x) => String(x.person)),
    ...[...people.values()].filter((p) => p.globalRoles.length).map((p) => String(p._id)),
  ]);
  const roleNames = new Set([...people.values()].filter((p) => withRole.has(String(p._id))).map((p) => p.username));
  const requests = new Map<string, JoinRequest>();
  // The open request of a username comes first, then the newest: the new system keeps one.
  const order = [...old.requests].sort(
    (a, b) =>
      Number(a.status === 'canceld') - Number(b.status === 'canceld') ||
      b._id.getTimestamp().getTime() - a._id.getTimestamp().getTime(),
  );
  for (const r of order) {
    const username = (r.username ?? '').trim().toLowerCase();
    if (!username) say('lost', 'a join request without a username', 'requests', r._id);
    else if (roleNames.has(username))
      say('left', 'a join request of someone who already has a role', 'requests', r._id);
    else if (requests.has(username)) say('left', 'an older join request of the same person', 'requests', r._id);
    else
      requests.set(username, {
        _id: r._id,
        username,
        fullName: cut(r.fullname, 60, 'full name', 'requests', r._id) || username,
        workId: cut(r.workId, 7, 'workId', 'requests', r._id),
        role: cut(r.role, 40, 'role', 'requests', r._id),
        teamName: cut(r.teamName, 40, 'team name', 'requests', r._id) || '?',
        reason: read(cut(r.cause, 300, 'reason', 'requests', r._id), 'requests', r._id) || '?',
        status: r.status === 'canceld' ? 'canceled' : r.status === 'confirm' ? 'confirm' : 'progress',
        createdAt: r._id.getTimestamp(),
      });
  }

  // Iron rule L8: whoever only opened the old site once, or left nothing behind, is not copied.
  for (const id of people.keys())
    if (!needed.has(id)) {
      people.delete(id);
      say('left', 'a user with no role and no place in the roster', 'users', id);
    }

  return {
    data: {
      people: [...people.values()],
      members,
      grants,
      teams: [...teams.values()],
      departments: [...departments.values()],
      shifts: [...shifts.values()],
      assignments: [...assignments.values()],
      notes,
      vacations,
      tables,
      joinRequests: [...requests.values()],
    },
    issues,
  };
};
