import { makeAutoObservable, runInAction } from 'mobx';
import type { Kind } from '../types/types';
import { today } from '../utils/dates';

const read = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  try {
    const v = localStorage.getItem(key) as T;
    return allowed.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage may be blocked */
  }
};

export type HomeView = 'calendar' | 'horizon' | 'byUser' | 'teams';
export type Range = 'day' | 'week' | 'month';
export type Dialog =
  | { name: 'tasks'; shift: string; date: string; team?: string }
  | { name: 'dayTasks'; date: string }
  | { name: 'notes'; date: string; team: string }
  | { name: 'vacations'; tab?: string }
  | { name: 'openTasks' }
  | { name: 'contact' }
  | { name: 'report'; kind: 'note' | 'task' | 'leadNote' | 'vacation'; target: string; text: string }
  | null;

const WIDE = matchMedia('(min-width: 1200px)');
const firstRange = (): Range => (matchMedia('(max-width: 700px)').matches ? 'day' : 'week');
/** What the person chose to look at. Nothing here comes from the server. */
class UiStore {
  dark = document.documentElement.dataset.theme === 'dark';
  /** Colours that reach WCAG AA, instead of the original's paler ones. */
  highContrast = document.documentElement.dataset.contrast === 'high';
  date = today();
  teamId: string | null = null;
  /** Several teams at once, for the managers' day screen. Empty = all. */
  teamIds: string[] = [];
  homeView: HomeView = read('planner-home-view', ['calendar', 'horizon', 'byUser', 'teams'] as const, 'calendar');
  range: Range = firstRange();
  assignView: 'shift' | 'users' = read('planner-assign-view', ['shift', 'users'] as const, 'shift');
  toolsOpen = WIDE.matches && read('planner-tools', ['open', 'closed'] as const, 'open') === 'open';
  /** The main menu: narrow, or wide with the management pages written out. */
  railOpen = read('planner-menu', ['open', 'closed'] as const, 'closed') === 'open';
  menuOpen = false;
  onlyMine = false;
  /** Shifts and kinds switched off in the filter. */
  hidden: string[] = [];
  shown: Kind[] = ['shift', 'chore', 'absence'];
  onlyOperational = false;
  people: string[] = [];
  /** The person or shift picked up by a tap, waiting for a place. */
  held: { type: 'person'; id: string } | { type: 'shift'; id: string } | null = null;
  selecting = false;
  selected: string[] = [];
  dialog: Dialog = null;

  constructor() {
    makeAutoObservable(this);
    window.addEventListener('storage', (e) => {
      if (e.key === 'planner-theme') this.setDark(e.newValue === 'dark', false);
    });
    WIDE.addEventListener('change', () =>
      runInAction(() => {
        this.toolsOpen = WIDE.matches && read('planner-tools', ['open', 'closed'] as const, 'open') === 'open';
      }),
    );
    // A page opened in a background tab has no width yet: decide again when it gets one.
    if (innerWidth < 320)
      window.addEventListener(
        'resize',
        () =>
          runInAction(() => {
            this.range = firstRange();
            this.toolsOpen = WIDE.matches;
          }),
        { once: true },
      );
  }
  /** What kind of thing is held. Picking another person changes `held`, and not this. */
  get heldType() {
    return this.held?.type;
  }
  setDark(dark: boolean, save = true) {
    this.dark = dark;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')!.content = dark ? 'dark' : 'light';
    if (save) write('planner-theme', dark ? 'dark' : 'light');
  }
  setHighContrast(on: boolean) {
    this.highContrast = on;
    document.documentElement.dataset.contrast = on ? 'high' : 'normal';
    write('planner-contrast', on ? 'high' : 'normal');
  }
  setDate(date: string) {
    this.date = date;
    this.clearSelection();
  }
  setTeam(id: string) {
    this.teamId = id;
    this.people = [];
    this.hidden = [];
    this.held = null;
    this.clearSelection();
  }
  setTeams(ids: string[]) {
    this.teamIds = ids;
  }
  setHomeView(v: HomeView) {
    this.homeView = v;
    write('planner-home-view', v);
  }
  setRange(r: Range) {
    this.range = r;
  }
  setAssignView(v: 'shift' | 'users') {
    this.assignView = v;
    write('planner-assign-view', v);
  }
  setTools(open: boolean) {
    this.toolsOpen = open;
    if (WIDE.matches) write('planner-tools', open ? 'open' : 'closed');
  }
  setRail(open: boolean) {
    this.railOpen = open;
    write('planner-menu', open ? 'open' : 'closed');
  }
  setMenu(open: boolean) {
    this.menuOpen = open;
  }
  setOnlyMine(v: boolean) {
    this.onlyMine = v;
  }
  setOnlyOperational(v: boolean) {
    this.onlyOperational = v;
  }
  setHidden(ids: string[]) {
    this.hidden = ids;
  }
  setShown(kinds: Kind[]) {
    this.shown = kinds;
  }
  setPeople(ids: string[]) {
    this.people = ids;
  }
  togglePerson(id: string) {
    this.people = this.people.includes(id) ? this.people.filter((p) => p !== id) : [...this.people, id];
  }
  hold(h: UiStore['held']) {
    this.held = this.held && h && this.held.id === h.id ? null : h;
  }
  setSelecting(on: boolean) {
    this.selecting = on;
    if (!on) this.selected = [];
  }
  toggleSelected(key: string) {
    this.selected = this.selected.includes(key) ? this.selected.filter((k) => k !== key) : [...this.selected, key];
  }
  clearSelection() {
    this.selected = [];
    this.selecting = false;
  }
  open(d: Dialog) {
    this.dialog = d;
  }
}
export const ui = new UiStore();
