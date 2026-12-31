import { dataStore } from '../stores/data.store';
import type { Assignment, PersonLite, Roster, Shift, Task } from '../types/types';
import { fmtShort } from '../utils/dates';
import { api } from './api';
import { codeText } from './errors';
import { notify } from './notify';
import { notifyUndo } from './undo';

export interface Change {
  op: 'add' | 'remove';
  shift: string;
  date: string;
  person: string;
}
interface Result {
  ok: boolean;
  code?: string;
  params?: Record<string, unknown>;
  changed?: boolean;
}
export const reverse = (list: Change[]): Change[] =>
  [...list].reverse().map((c) => ({ ...c, op: c.op === 'add' ? 'remove' : 'add' }));

let temp = 0;
const patchRoster = (change: (r: Roster) => Roster) => dataStore.patch<Roster>('/assignments', change);
const mapOne = (id: string, change: (a: Assignment) => Assignment) =>
  patchRoster((r) => ({ ...r, assignments: r.assignments.map((a) => (a.id === id ? change(a) : a)) }));

const inRange = (url: string, date: string) => {
  const q = new URLSearchParams(url.split('?')[1]);
  return date >= (q.get('from') ?? '') && date <= (q.get('to') ?? '');
};
/** Draws the changes before the server answers. `shifts` and `people` are what the page already knows. */
const showNow = (changes: Change[], shifts: Shift[], people: PersonLite[]) => {
  for (const [url, e] of dataStore.entries) {
    if (!e.data || !url.startsWith('/assignments?')) continue;
    const teams = new URLSearchParams(url.split('?')[1]).get('teams')?.split(',') ?? [];
    dataStore.patch<Roster>(url, (r) => {
      const next = { assignments: [...r.assignments], shifts: [...r.shifts], people: [...r.people] };
      for (const c of changes) {
        const shift = next.shifts.find((s) => s.id === c.shift) ?? shifts.find((s) => s.id === c.shift);
        if (!shift || !inRange(url, c.date) || !shift.teams.some((t) => teams.includes(t))) continue;
        const i = next.assignments.findIndex((a) => a.shift === c.shift && a.date === c.date);
        const a = next.assignments[i];
        if (c.op === 'add') {
          if (a?.people.includes(c.person)) continue;
          if (a) next.assignments[i] = { ...a, people: [...a.people, c.person] };
          else
            next.assignments.push({
              id: `new-${(temp += 1)}`,
              shift: c.shift,
              date: c.date,
              teams: shift.teams,
              people: [c.person],
              leadNote: '',
              tasks: [],
              department: null,
            });
          if (!next.shifts.some((s) => s.id === c.shift)) next.shifts.push(shift);
          const p = people.find((x) => x.id === c.person);
          if (p && !next.people.some((x) => x.id === p.id)) next.people.push(p);
        } else if (a?.people.includes(c.person)) {
          const left = a.people.filter((x) => x !== c.person);
          if (left.length)
            next.assignments[i] = { ...a, people: left, tasks: a.tasks.filter((t) => t.person !== c.person) };
          else next.assignments.splice(i, 1);
        }
      }
      return next;
    });
  }
};

/** Puts people on shifts or takes them off. Resolves to the changes that really happened, for undo. */
export const applyChanges = async (
  changes: Change[],
  known: { shifts: Shift[]; people: PersonLite[] },
  options: { quiet?: boolean; undo?: boolean } = {},
): Promise<Change[]> => {
  if (!changes.length) return [];
  showNow(changes, known.shifts, known.people);
  try {
    const { results } = await api.post<{ results: Result[] }>('/assignments/changes', { changes });
    const done = changes.filter((_, i) => results[i].ok && results[i].changed);
    const failed = results.filter((r) => !r.ok);
    if (failed.length)
      notify.error(
        failed.length === 1
          ? codeText(failed[0].code, failed[0].params)
          : `${failed.length} שיבוצים לא נשמרו. ${codeText(failed[0].code, failed[0].params)}`,
      );
    else if (!done.length && changes.every((c) => c.op === 'add'))
      notify.info(changes.length === 1 ? 'המשתמש שובץ כבר למשמרת הנוכחית' : 'המשתמש שובץ כבר בכל המשמרות מהבחירה');
    if (!options.quiet && done.length) {
      const name = (id: string) => known.people.find((p) => p.id === id)?.name ?? 'העובד';
      const c = done[0];
      const shift = known.shifts.find((s) => s.id === c.shift)?.title ?? '';
      const already = changes.length - failed.length - done.length;
      const text =
        done.length === 1
          ? c.op === 'add'
            ? `${name(c.person)} שובץ ל${shift}, ${fmtShort(c.date)}`
            : `${name(c.person)} הוסר מ${shift}, ${fmtShort(c.date)}`
          : c.op === 'add'
            ? `נשמרו ${done.length} שיבוצים${already > 0 ? `. ב-${already} מהבחירה כבר היה שיבוץ` : ''}`
            : `הוסרו ${done.length} שיבוצים`;
      if (options.undo === false) notify.success(text);
      else
        notifyUndo(text, () => {
          void applyChanges(reverse(done), known, { quiet: true });
        });
    }
    return done;
  } catch (e) {
    notify.error(e);
    return [];
  } finally {
    dataStore.invalidate('assignments');
  }
};

const run = async (work: () => Promise<unknown>) => {
  try {
    await work();
    return true;
  } catch (e) {
    notify.error(e);
    return false;
  } finally {
    dataStore.invalidate('assignments');
  }
};
export const openSlots = async (shift: Shift, dates: string[]) => {
  try {
    const r = await api.post<{ created: string[]; existing: string[] }>('/assignments', { shift: shift.id, dates });
    if (r.created.length)
      notify.success(
        r.created.length === 1
          ? `${shift.title} נוספה ליום ${fmtShort(r.created[0])}`
          : `${shift.title} נוספה ל-${r.created.length} ימים`,
      );
    else notify.info(`${shift.title} קיימת כבר ביום הזה`);
  } catch (e) {
    notify.error(e);
  } finally {
    dataStore.invalidate('assignments');
  }
};
export const removeSlot = async (a: Assignment, title: string, known: { shifts: Shift[]; people: PersonLite[] }) => {
  patchRoster((r) => ({ ...r, assignments: r.assignments.filter((x) => x.id !== a.id) }));
  if (await run(() => api.del(`/assignments/${a.id}`))) {
    notifyUndo(`${title} הוסרה מ-${fmtShort(a.date)}`, () => {
      if (a.people.length)
        void applyChanges(
          a.people.map((person) => ({ op: 'add', shift: a.shift, date: a.date, person })),
          known,
          { quiet: true },
        );
      else void run(() => api.post('/assignments', { shift: a.shift, dates: [a.date] }));
    });
  }
};
export const saveLeadNote = (a: Assignment, text: string) => {
  mapOne(a.id, (x) => ({ ...x, leadNote: text }));
  return run(() => api.put(`/assignments/${a.id}/lead-note`, { text }));
};
export const addTask = (a: Assignment, text: string, person: string | null) => {
  mapOne(a.id, (x) => ({ ...x, tasks: [...x.tasks, { id: `new-${(temp += 1)}`, person, text, done: false }] }));
  return run(() => api.post(`/assignments/${a.id}/tasks`, { text, person }));
};
export const changeTask = (a: Assignment, task: Task, patch: Partial<Pick<Task, 'text' | 'done'>>) => {
  mapOne(a.id, (x) => ({ ...x, tasks: x.tasks.map((t) => (t.id === task.id ? { ...t, ...patch } : t)) }));
  return run(() => api.patch(`/assignments/${a.id}/tasks/${task.id}`, patch));
};
export const removeTask = async (a: Assignment, task: Task) => {
  mapOne(a.id, (x) => ({ ...x, tasks: x.tasks.filter((t) => t.id !== task.id) }));
  if (await run(() => api.del(`/assignments/${a.id}/tasks/${task.id}`)))
    notifyUndo('המשימה נמחקה', () => {
      void addTask(a, task.text, task.person!);
    });
};
/** Opens the empty shift first when needed: tasks and the lead's note live on a written assignment. */
export const ensureAssignment = async (shift: string, date: string) => {
  try {
    await api.post('/assignments', { shift, dates: [date] });
  } catch (e) {
    notify.error(e);
  } finally {
    dataStore.invalidate('assignments');
  }
};
