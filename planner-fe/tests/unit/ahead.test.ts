import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { api } from '../../src/services/api';
import { dataStore } from '../../src/stores/data.store';

let asked: string[] = [];
let answer: (value: unknown) => void = () => {};
beforeEach(() => {
  dataStore.clear();
  asked = [];
  api.get = ((url: string) => {
    asked.push(url);
    return new Promise<unknown>((done) => {
      answer = done;
    });
  }) as typeof api.get;
});
const wait = (ms: number) =>
  new Promise((done) => {
    setTimeout(done, ms);
  });

test('an address is read ahead once, and its answer waits for the page', async () => {
  const first = dataStore.ahead('/shifts?teams=a', ['shifts']);
  void dataStore.ahead('/shifts?teams=a', ['shifts']);
  answer([{ id: '1' }]);
  assert.deepEqual(await first, [{ id: '1' }]);
  void dataStore.ahead('/shifts?teams=a', ['shifts']);
  assert.deepEqual(asked, ['/shifts?teams=a']);
  assert.equal(dataStore.entries.get('/shifts?teams=a')?.stale, false);
});
test('a change on the server throws away what was read ahead', async () => {
  const read = dataStore.ahead('/shifts?teams=a', ['shifts']);
  answer([]);
  await read;
  dataStore.invalidate('shifts');
  await wait(160);
  assert.equal(dataStore.entries.has('/shifts?teams=a'), false);
});
test('nothing read ahead is left after signing out, also when the answer comes later', async () => {
  const read = dataStore.ahead('/members?teams=a', ['members']);
  dataStore.clear();
  answer([{ id: 'person' }]);
  await read;
  assert.equal(dataStore.entries.size, 0);
});
