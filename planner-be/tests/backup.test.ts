import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { startTestServer } from './helpers';

let s: Awaited<ReturnType<typeof startTestServer>>;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-backup-test-'));
before(async () => {
  s = await startTestServer();
});
after(async () => {
  await s.stop();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a copy brings back what was there, with the same ids and types, and signs nobody in', async () => {
  const { GrantModel, PersonModel, SessionModel } = await import('../src/models');
  const { backUp, restore } = await import('../src/services/backup.service');
  const at = new Date('2026-12-30T10:00:00Z');
  const p = await PersonModel.create({ username: 'kept', name: 'Kept' });
  await GrantModel.create({ person: p._id, role: 'readonlyLead', teams: [], archivedAt: at });
  const { file } = await backUp(dir);
  await PersonModel.deleteMany({});
  await PersonModel.create({ username: 'later', name: 'Later' });
  const c = await s.client('later');
  assert.equal((await c.get('/me')).status, 200);
  await restore(file);
  const all = await PersonModel.find().lean();
  assert.equal(all.length, 1);
  assert.equal(String(all[0]._id), String(p._id));
  assert.equal((await GrantModel.findOne().lean())!.archivedAt!.getTime(), at.getTime());
  assert.equal(await SessionModel.countDocuments(), 0);
});
test('old copies are removed, and other files in the folder stay', async () => {
  const { KEEP, backUp, listBackups } = await import('../src/services/backup.service');
  fs.writeFileSync(path.join(dir, 'mine.txt'), 'x');
  for (let i = 0; i < KEEP + 3; i += 1)
    fs.writeFileSync(path.join(dir, `planner-2020-01-${String(i + 1).padStart(2, '0')}T00-00-00.json.gz`), 'x');
  await backUp(dir);
  assert.equal((await listBackups(dir)).length, KEEP);
  assert.ok(fs.existsSync(path.join(dir, 'mine.txt')));
});
