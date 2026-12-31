import assert from 'node:assert/strict';
import test from 'node:test';
import { groupSame, keepSame } from '../../src/utils/keepSame';

const read = () => ({
  assignments: [
    { id: 'a', people: ['p', 'q'], tasks: [{ id: 't', done: false }] },
    { id: 'b', people: ['r'], tasks: [] },
  ],
  shifts: [{ id: 's', title: 'x', archivedAt: null }],
});

test('the same answer again is the same object', () => {
  const old = read();
  assert.equal(keepSame(old, read()), old);
});
test('a change replaces only what holds it, and the result is always the new answer', () => {
  const old = read();
  const next = read();
  next.assignments[0].tasks[0].done = true;
  const made = keepSame(old, next);
  assert.deepEqual(made, next);
  assert.notEqual(made.assignments[0], old.assignments[0]);
  assert.equal(made.assignments[0].people, old.assignments[0].people);
  assert.equal(made.assignments[1], old.assignments[1]);
  assert.equal(made.shifts, old.shifts);
});
test('things with an id are matched by it when one was added, removed or moved', () => {
  const [a, b] = read().assignments;
  const c = { ...b, id: 'c' };
  assert.deepEqual(keepSame([a, b], structuredClone([b])), [b]);
  assert.equal(keepSame([a, b], structuredClone([b]))[0], b);
  const made = keepSame([a, b], structuredClone([c, b, a]));
  assert.deepEqual(made, [c, b, a]);
  assert.equal(made[1], b);
  assert.equal(made[2], a);
});
test('a field that appears, disappears or changes its type is taken from the new answer', () => {
  for (const [old, next] of [
    [{ a: 1 }, { a: 1, b: undefined }],
    [{ a: 1, b: 2 }, { a: 1 }],
    [{ a: null }, { a: {} }],
    [{ a: [] }, { a: {} }],
    [[1, 2], [1]],
    [undefined, [1]],
    [[], []],
  ])
    assert.deepEqual(keepSame(old, next), next);
});
test('groups: only the list that changed is a new one, and an emptied one is gone', () => {
  const keys = (x: { d: string[] }) => x.d;
  const one = { d: ['x', 'y'] };
  const two = { d: ['y'] };
  const three = { d: ['z'] };
  const old = groupSame([one, two, three], keys, new Map());
  assert.deepEqual(old.get('y'), [one, two]);
  const next = groupSame([one], keys, old);
  assert.equal(next.get('x'), old.get('x'));
  assert.deepEqual(next.get('y'), [one]);
  assert.equal(next.has('z'), false);
});
