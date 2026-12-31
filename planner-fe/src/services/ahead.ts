import { dataStore } from '../stores/data.store';
import { ui, type Range } from '../stores/ui.store';
import type { TableView, Team, Topic } from '../types/types';
import { addDays, today, weekStart } from '../utils/dates';
import { load } from '../utils/pages';
import { rangeOf } from '../utils/range';
import { withQuery } from './api';

/** Reads that a page is about to ask for, a moment before it is opened. The addresses must be the ones the page itself uses:
 *  another address does no harm, and only gains nothing. The server checks every one of them as always. */
type Read = [url: string, ...topics: Topic[]];
const roster = (from: string, to: string, teams: string[]): Read => [
  withQuery('/assignments', { from, to, teams }),
  'assignments',
  'shifts',
];
const notes = (from: string, to: string, teams: string[]): Read => [withQuery('/notes', { from, to, teams }), 'notes'];
const shifts = (teams: string[]): Read => [withQuery('/shifts', { teams }), 'shifts'];
const members = (teams: string[]): Read => [withQuery('/members', { teams }), 'members'];
const read = (list: Read[]) => list.forEach(([url, ...topics]) => void dataStore.ahead(url, topics));

const calendar = (range: Range, date: string, ids: string[]): Read[] => {
  const { days } = rangeOf(range, date);
  // The month by person or by day reads only its own days, and is not worth another rule here.
  return [roster(addDays(days[0], -1), days.at(-1)!, ids), notes(days[0], days.at(-1)!, ids)];
};
const board = (date: string, ids: string[]): Read[] => {
  const from = weekStart(date);
  return [roster(from, addDays(from, 13), ids), notes(from, addDays(from, 13), ids)];
};

/** The screen of several teams opens on its first table, so the table says which teams to read. */
const screenAhead = async () => {
  const tables = await dataStore.ahead<TableView[]>('/tables?view=screen', ['tables']);
  const seen = await dataStore.ahead<Team[]>('/teams', ['teams']);
  const ids = tables?.[0]?.teams.filter((id) => seen?.some((t) => t.id === id)) ?? [];
  const from = weekStart(ui.date);
  if (ids.length) read([roster(addDays(from, -1), addDays(from, 6), ids), shifts(ids)]);
};

/** What every page of the menu needs: its code and its data. */
const PAGES: Record<string, (ids: string[]) => Read[]> = {
  '/': (ids) => [...calendar(ui.range, ui.date, ids), shifts(ids), members(ids)],
  '/protected/excel': (ids) => {
    void load.Excel();
    const from = weekStart(ui.date);
    return [roster(from, addDays(from, 28), ids), shifts(ids), members(ids)];
  },
  '/protected/shifts': (ids) => [board(ui.date, ids)[0], shifts(ids), members(ids)],
  '/protected/shibutzByUsers': (ids) => [...board(ui.date, ids), shifts(ids), members(ids)],
  '/protected/statistics': (ids) => {
    void load.Statistics();
    const { days } = rangeOf(ui.range, ui.date);
    return [
      roster(days[0], days.at(-1)!, ids),
      shifts(ids),
      members(ids),
      [withQuery('/vacations', { teams: ids }), 'vacations'],
    ];
  },
  '/protected/users': (ids) => {
    void load.Users();
    return [shifts(ids), members(ids), [`/teams/${ids[0]}/managers`, 'members']];
  },
  '/protected/config': (ids) => {
    void load.Config();
    return [shifts(ids), [withQuery('/shifts', { teams: ids, archived: true }), 'shifts'], members(ids)];
  },
  '/private/adminPage': () => {
    void load.AdminPage();
    return [
      ['/join-requests', 'joinRequests'],
      ['/reports', 'reports'],
    ];
  },
  '/private/adminStatistics': () => {
    void load.AdminStatistics();
    return [[`/admin/overview?month=${today().slice(0, 7)}`, 'assignments', 'members', 'departments', 'teams']];
  },
  '/protected/admin/day': () => {
    void load.DayScreen();
    void screenAhead();
    return [];
  },
  '/protected/duty': () => {
    void load.Duty();
    const from = weekStart(ui.date);
    return [[withQuery('/duty', { from, to: addDays(from, 6) }), 'assignments', 'shifts', 'departments', 'teams']];
  },
};
/** The mouse or the keyboard stands on a page of the menu. */
export const pageAhead = (to: string, team: Team | undefined) => {
  if (team) read(PAGES[to]?.([team.id]) ?? []);
};

/** The weeks beside the one on screen, once it is there and the browser is free. */
const whenFree = (work: () => void) => {
  if (!('requestIdleCallback' in window)) {
    const t = setTimeout(work, 300);
    return () => clearTimeout(t);
  }
  const t = requestIdleCallback(work, { timeout: 2000 });
  return () => cancelIdleCallback(t);
};
export const calendarAhead = (team: string, range: Range, date: string) =>
  whenFree(() => {
    // A month is six weeks of data; the next one is read when it is asked for.
    if (range === 'month') return;
    const step = range === 'week' ? 7 : 1;
    read([-step, step].flatMap((n) => calendar(range, addDays(date, n), [team])));
  });
export const boardAhead = (team: string, date: string, withNotes: boolean) =>
  whenFree(() => read([-7, 7].flatMap((n) => board(addDays(date, n), [team]).slice(0, withNotes ? 2 : 1))));
