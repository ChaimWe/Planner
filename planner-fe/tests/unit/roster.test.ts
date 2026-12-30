import assert from 'node:assert/strict';
import test from 'node:test';
import type { Assignment, Shift } from '../../src/types/types';
import { contrast, inkOn, solid } from '../../src/utils/color';
import { balanceOf, countdown, layoutDay, nearest, slotsOf, staffingOf } from '../../src/utils/roster';

const shift = (id: string, extra: Partial<Shift> = {}): Shift => ({
  id,
  title: id,
  notes: '',
  kind: 'shift',
  scope: 'team',
  teams: ['t'],
  section: null,
  color: '#8ECAE6',
  startTime: '08:00',
  endTime: '16:00',
  fullDay: false,
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  optional: false,
  operational: false,
  locked: false,
  order: 1,
  staffing: 1,
  weight: 1,
  dailyTasks: [],
  system: null,
  archivedAt: null,
  ...extra,
});
const put = (id: string, date: string, people: string[]): Assignment => ({
  id: `${id}${date}`,
  shift: id,
  date,
  teams: ['t'],
  people,
  leadNote: '',
  tasks: [],
  department: null,
});
const D = '2026-12-30'; // a Wednesday

test('a day has a card for every fixed shift, written or not, in order; optional last', () => {
  const list = [
    shift('b', { order: 2 }),
    shift('a'),
    shift('o', { optional: true, order: 0 }),
    shift('sun', { weekdays: [0] }),
    shift('gone', { archivedAt: 'x' }),
    shift('c', { kind: 'chore' }),
  ];
  assert.deepEqual(
    slotsOf(D, list, [put('b', D, ['p']), put('o', D, ['p']), put('gone', D, ['p'])]).map((s) => [
      s.shift.id,
      s.people.length,
    ]),
    [
      ['a', 0],
      ['b', 1],
      ['gone', 1],
      ['o', 1],
    ].sort((x, y) => ['a', 'gone', 'b', 'o'].indexOf(x[0] as string) - ['a', 'gone', 'b', 'o'].indexOf(y[0] as string)),
  );
});
test('shifts at the same hour stand side by side, and a night shift is drawn on two days', () => {
  const night = { shift: shift('n', { startTime: '23:00', endTime: '07:00' }), date: D };
  const day = [
    { shift: shift('a'), date: D },
    { shift: shift('b', { startTime: '10:00' }), date: D },
    { shift: shift('c', { startTime: '16:00', endTime: '20:00' }), date: D },
    night,
  ];
  const l = layoutDay(D, day);
  assert.deepEqual(
    l.map((b) => [b.item.shift.id, b.column, b.columns]),
    [
      ['a', 0, 2],
      ['b', 1, 2],
      ['c', 0, 1],
      ['n', 0, 1],
    ],
  );
  assert.equal(l[3].to, 1440);
  assert.deepEqual(
    layoutDay('2026-12-31', [night]).map((b) => [b.from, b.to, b.continues]),
    [[0, 420, 'previous']],
  );
});
test('a short shift knows how much room is free under it, in its own column only', () => {
  const at = (id: string, startTime: string, endTime: string) => ({
    shift: shift(id, { startTime, endTime }),
    date: D,
  });
  const rooms = (list: ReturnType<typeof at>[]) =>
    Object.fromEntries(layoutDay(D, list).map((b) => [b.item.shift.id, b.room]));
  assert.deepEqual(
    rooms([
      at('long', '07:00', '15:00'),
      at('short', '09:00', '10:00'),
      at('later', '12:00', '13:00'),
      at('eve', '15:00', '23:00'),
    ]),
    { long: 480, short: 180, later: 180, eve: 540 },
  );
});
test('nearest: the shift that is on, then the next, then the last', () => {
  const items = [
    { shift: shift('m', { startTime: '07:00', endTime: '15:00' }), date: D },
    { shift: shift('n', { startTime: '23:00', endTime: '07:00' }), date: D },
  ];
  assert.equal(nearest(items, new Date(`${D}T09:00:00`))?.shift.id, 'm');
  assert.equal(nearest(items, new Date(`${D}T16:00:00`))?.shift.id, 'n');
  assert.equal(nearest(items, new Date('2026-12-31T05:00:00'))?.shift.id, 'n');
});
test('balance counts weights of shifts only; staffing has four states', () => {
  const m = new Map([
    ['a', shift('a', { weight: 1.5 })],
    ['c', shift('c', { kind: 'chore' })],
  ]);
  assert.equal(balanceOf('p', [put('a', D, ['p']), put('a', '2026-12-31', ['p']), put('c', D, ['p'])], m), 3);
  assert.deepEqual(
    [
      [0, 0],
      [2, 1],
      [2, 2],
      [2, 3],
    ].map(([staffing, n]) => staffingOf({ staffing }, n)),
    ['none', 'under', 'exact', 'over'],
  );
  assert.equal(countdown(new Date('2026-12-30T12:30:00'), new Date('2026-12-30T10:30:00')), 'בעוד שעתיים');
});
test('text on any shift colour is readable', () => {
  for (let i = 0; i < 4096; i += 7) {
    const c = `#${[i >> 8, (i >> 4) & 15, i & 15].map((x) => x.toString(16) + x.toString(16)).join('')}`;
    assert.ok(contrast(c, inkOn(c)) >= 4.5, c);
  }
  assert.equal(solid('#00000080'), '#7f7f7f');
});
