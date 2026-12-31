import type { Assignment, Kind, Member, PersonLite, Shift } from '../types/types';
import { addDays, weekdayOf } from './dates';

/** What the star means. The word is written only here. */
export const KEY_SHIFT = 'משמרת עיקרית';
export const KEY_SHIFTS = 'משמרות עיקריות';
export const KIND_NAMES: Record<Kind, string> = { shift: 'משמרות', chore: 'מטלות', absence: 'חופשים' };
export const KIND_ONE: Record<Kind, string> = { shift: 'משמרת', chore: 'מטלה', absence: 'חופשה' };
export const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
export const slotKey = (shift: string, date: string) => `${shift}|${date}`;
export const parseKey = (key: string) => {
  const [shift, date] = key.split('|');
  return { shift, date };
};

const KIND_ORDER: Record<Kind, number> = { shift: 0, chore: 1, absence: 2 };
/** Shifts first by the order the team chose, then optional ones, then chores and absences. */
export const byOrder = (a: Shift, b: Shift) =>
  KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
  Number(a.optional) - Number(b.optional) ||
  a.order - b.order ||
  a.startTime.localeCompare(b.startTime) ||
  a.title.localeCompare(b.title, 'he');
/** In a list of one person's day: operational, other shifts, chores, absences. */
export const byImportance = (a: Shift, b: Shift) =>
  KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || Number(b.operational) - Number(a.operational) || a.order - b.order;

/** What one person has on a day, the important first. `own` is the assignments of that person. */
export const itemsOn = (date: string, own: Assignment[], shifts: Map<string, Shift>) =>
  own
    .filter((a) => a.date === date)
    .flatMap((a) => {
      const s = shifts.get(a.shift);
      return s ? [{ a, s }] : [];
    })
    .sort((x, y) => byImportance(x.s, y.s));

export const recurs = (s: Shift, date: string) =>
  s.kind === 'shift' && !s.optional && !s.archivedAt && s.scope !== 'section' && s.weekdays.includes(weekdayOf(date));

export interface Slot {
  key: string;
  shift: Shift;
  date: string;
  assignment: Assignment | null;
  people: string[];
}
const NOBODY: string[] = [];
/** The cards of a day: what is written, and an empty card for every fixed shift nobody was put on yet. */
export const slotsOf = (date: string, shifts: Shift[], assignments: Assignment[]): Slot[] => {
  const byId = new Map(shifts.map((s) => [s.id, s]));
  const written = assignments.filter((a) => a.date === date && byId.has(a.shift));
  const have = new Set(written.map((a) => a.shift));
  return [
    ...written.map((a) => ({
      key: slotKey(a.shift, date),
      shift: byId.get(a.shift)!,
      date,
      assignment: a,
      people: a.people,
    })),
    ...shifts
      .filter((s) => recurs(s, date) && !have.has(s.id))
      .map((s) => ({ key: slotKey(s.id, date), shift: s, date, assignment: null, people: NOBODY })),
  ].sort((a, b) => byOrder(a.shift, b.shift));
};

export type Staffing = 'none' | 'under' | 'exact' | 'over';
export const staffingOf = (s: Pick<Shift, 'staffing'>, count: number): Staffing =>
  !s.staffing ? 'none' : count < s.staffing ? 'under' : count === s.staffing ? 'exact' : 'over';

export const isAvailable = (m: Pick<Member, 'onCall' | 'activeDates' | 'active'>, date: string) =>
  m.active && (!m.onCall || m.activeDates.includes(date));

/** Sum of the shifts' weights. Absences and chores do not count towards the balance. */
export const balanceOf = (person: string, assignments: Assignment[], shifts: Map<string, Shift>) =>
  assignments.reduce((sum, a) => {
    const s = shifts.get(a.shift);
    return s?.kind === 'shift' && a.people.includes(person) ? sum + s.weight : sum;
  }, 0);

export interface Block<T> {
  item: T;
  from: number;
  to: number;
  column: number;
  columns: number;
  /** Minutes from its start until the next shift that stands under it. */ room: number;
  continues: 'none' | 'next' | 'previous';
}
/** Places the shifts of one day on a 24-hour column. A shift past midnight is drawn in two parts; shifts at the same hour stand side by side. */
export const layoutDay = <T extends { shift: Shift; date: string }>(date: string, items: T[]): Block<T>[] => {
  const blocks: Block<T>[] = [];
  for (const item of items) {
    const s = item.shift;
    const from = s.fullDay ? 0 : minutes(s.startTime);
    const to = s.fullDay ? 1440 : minutes(s.endTime);
    const overnight = to <= from;
    if (item.date === date)
      blocks.push({
        item,
        from,
        to: overnight ? 1440 : to,
        column: 0,
        columns: 1,
        room: 0,
        continues: overnight && to > 0 ? 'next' : 'none',
      });
    else if (overnight && to > 0 && addDays(item.date, 1) === date)
      blocks.push({ item, from: 0, to, column: 0, columns: 1, room: 0, continues: 'previous' });
  }
  blocks.sort((a, b) => a.from - b.from || b.to - a.to);
  let group: Block<T>[] = [];
  let end = -1;
  // Inside a group that meets, the longest stands first, as in the original.
  const close = () => {
    const ends: number[] = [];
    for (const b of [...group].sort((x, y) => y.to - y.from - (x.to - x.from) || x.from - y.from)) {
      const free = ends.findIndex((e) => e <= b.from);
      b.column = free < 0 ? ends.length : free;
      ends[b.column] = b.to;
    }
    group.forEach((b) => {
      b.columns = ends.length;
    });
    group = [];
  };
  for (const b of blocks) {
    if (b.from >= end) {
      close();
      end = -1;
    }
    group.push(b);
    end = Math.max(end, b.to);
  }
  close();
  for (const b of blocks) {
    const under = blocks.filter(
      (o) =>
        o.from > b.from &&
        o.column / o.columns < (b.column + 1) / b.columns - 0.001 &&
        (o.column + 1) / o.columns > b.column / b.columns + 0.001,
    );
    b.room = Math.min(1440, ...under.map((o) => o.from)) - b.from;
  }
  return blocks;
};

/** Moment a shift starts and ends, in local time. */
export const momentsOf = (s: Shift, date: string) => {
  const start = new Date(`${date}T${s.fullDay ? '00:00' : s.startTime}:00`);
  const overnight = !s.fullDay && minutes(s.endTime) <= minutes(s.startTime);
  return { start, end: new Date(`${overnight ? addDays(date, 1) : date}T${s.fullDay ? '23:59' : s.endTime}:00`) };
};
/** The shift that is on now, or else the one that starts next, or else the last one. */
export const nearest = <T extends { shift: Shift; date: string }>(items: T[], now = new Date()): T | undefined => {
  const withTimes = items
    .map((item) => ({ item, ...momentsOf(item.shift, item.date) }))
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  return (
    withTimes.find((x) => x.start <= now && now < x.end) ??
    withTimes.find((x) => x.start > now) ??
    withTimes.at(-1)
  )?.item;
};
export const countdown = (to: Date, now = new Date()) => {
  const m = Math.max(0, Math.round((to.getTime() - now.getTime()) / 60_000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  if (d) return `בעוד ${d === 1 ? 'יום' : d === 2 ? 'יומיים' : `${d} ימים`}${h ? ` ו-${h} שעות` : ''}`;
  if (h) return `בעוד ${h === 1 ? 'שעה' : h === 2 ? 'שעתיים' : `${h} שעות`}${m % 60 ? ` ו-${m % 60} דקות` : ''}`;
  return `בעוד ${m % 60} דקות`;
};

/** The people of a shift by name. Someone who was erased still has a place in old shifts. */
export const nameOf = (id: string, people: PersonLite[]) => people.find((p) => p.id === id)?.name ?? 'משתמש שנמחק';
export const namesOf = (s: Slot, people: PersonLite[]) => s.people.map((id) => nameOf(id, people)).join(', ');
