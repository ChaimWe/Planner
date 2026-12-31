// Starts the local database, the server and the site, on this computer only. Ctrl+C stops all three.
// --reset-data starts from fresh made-up data; --no-open does not open a browser; --built serves the built site from the server.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { DB, PORTS, SITE, dataDir, root, startMongo } from './lib.mjs';
import { openBrowser } from './openBrowser.mjs';

const has = (flag) => process.argv.includes(flag);
const built = has('--built');
const site = built ? `http://localhost:${PORTS.api}` : SITE;
const isOpen = (port) =>
  new Promise((resolve) => {
    const s = net.connect({ port, host: 'localhost', autoSelectFamily: true }); // Vite may listen on ::1 only
    s.once('connect', () => {
      s.destroy();
      resolve(true);
    });
    s.once('error', () => resolve(false));
  });
for (const port of Object.values(PORTS)) {
  if (await isOpen(port)) {
    console.error(`Port ${port} is already in use. Planner is probably already running: ${site}`);
    process.exit(1);
  }
}
if (has('--reset-data')) fs.rmSync(dataDir, { recursive: true, force: true });

console.log('Starting the local database...');
const mongo = await startMongo();
// The secret is random on every start; nothing real is stored in this folder.
const env = {
  ...process.env,
  ENV: 'local',
  NODE_ENV: 'development',
  MONGO: DB,
  PORT: String(PORTS.api),
  SITE_URL: site,
  BACKUP_DIR: path.join(root, 'backups'),
  SESSION_SECRET: crypto.randomBytes(32).toString('hex'),
};
const children = [];
let stopping = false;
const stop = async (code = 0) => {
  if (stopping) return;
  stopping = true;
  for (const c of children) c.kill();
  await mongo.stop({ doCleanup: false });
  process.exit(code);
};
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => stop());

const be = path.join(root, 'planner-be');
const fe = path.join(root, 'planner-fe');
const tsx = path.join(be, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const run = (cwd, args) => spawn(process.execPath, args, { cwd, env, stdio: 'inherit' });
if ((await new Promise((r) => run(be, [tsx, 'scripts/seed.ts']).once('exit', r))) !== 0) await stop(1);

// The site opens only after the server answers: a page that loads earlier would show an error.
const answers = () =>
  fetch(`http://localhost:${PORTS.api}/api/me`).then(
    (r) => r.status < 500,
    () => false,
  );
const until = async (ready) => {
  for (let i = 0; i < 240; i += 1) {
    if (await ready()) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  console.error('Planner did not start within a minute.');
  await stop(1);
};
const start = (cwd, args) => {
  const child = run(cwd, args);
  child.once('exit', (code) => {
    if (!stopping) {
      console.error('A part of Planner stopped.');
      void stop(code || 1);
    }
  });
  children.push(child);
};
start(be, [tsx, 'src/server.ts']);
await until(answers);
if (!built) {
  start(fe, [path.join(fe, 'node_modules', 'vite', 'bin', 'vite.js')]);
  await until(() => isOpen(PORTS.site));
}
console.log(`\nPlanner is running: ${site}\nKeep this window open. Press Ctrl+C to stop.\n`);
if (!has('--no-open')) openBrowser(site);
