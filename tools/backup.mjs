// Copies the local data to backups/, and puts a copy back.
//   node tools/backup.mjs                 makes a copy
//   node tools/backup.mjs --try           puts the newest copy into an empty throw-away database and compares every count
//   node tools/backup.mjs --restore <file>  replaces the local data with the copy
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { DB, PORTS, root, startMongo } from './lib.mjs';

const dir = process.env.BACKUP_DIR || path.join(root, 'backups');
const be = path.join(root, 'planner-be');
// Not spawnSync: this process also reads the log of the database it started, and the database stops when nobody reads it.
const run = (mongo, ...args) =>
  new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [path.join(be, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'scripts/backup.ts', ...args],
      { cwd: be, env: { ...process.env, MONGO: mongo } },
    );
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => {
      out += d;
    });
    child.stderr.on('data', (d) => {
      err += d;
    });
    child.once('close', (code) =>
      code === 0 ? resolve(JSON.parse(out.trim().split('\n').pop())) : reject(new Error(err)),
    );
  });
const isOpen = await new Promise((resolve) => {
  const s = net.connect(PORTS.db, '127.0.0.1');
  s.once('connect', () => {
    s.destroy();
    resolve(true);
  });
  s.once('error', () => resolve(false));
});
const withDb = async (work) => {
  const own = isOpen ? null : await startMongo();
  try {
    return await work();
  } finally {
    await own?.stop({ doCleanup: false });
  }
};

const at = process.argv.indexOf('--restore');
if (at > 0) {
  const file = process.argv[at + 1];
  if (!file || !fs.existsSync(file)) {
    console.error('Write the file to restore: node tools/backup.mjs --restore backups/<file>');
    process.exit(1);
  }
  await withDb(async () => {
    console.log('The data as it is now is copied first:', (await run(DB, 'backup', dir)).file);
    console.log('Restored:', (await run(DB, 'restore', path.resolve(file))).counts);
  });
} else if (process.argv.includes('--try')) {
  const copy = await withDb(() => run(DB, 'backup', dir));
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-restore-'));
  const other = await startMongo(temp, PORTS.db + 1);
  try {
    const { counts } = await run(`mongodb://127.0.0.1:${PORTS.db + 1}/planner`, 'restore', copy.file);
    const same = JSON.stringify(counts) === JSON.stringify(copy.counts);
    console.log(
      copy.file,
      '\n',
      counts,
      same ? '\nEvery count is the same: the copy can be restored.' : '\nThe counts are different!',
    );
    if (!same) process.exitCode = 1;
  } finally {
    await other.stop({ doCleanup: false });
    fs.rmSync(temp, { recursive: true, force: true });
  }
} else await withDb(async () => console.log(await run(DB, 'backup', dir)));
