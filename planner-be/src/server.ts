import http from 'node:http';
import mongoose from 'mongoose';
import cron from 'node-cron';
import { createApp, sessionMiddleware } from './app';
import { checkEnv, env } from './config/env';
import { ALL_MODELS } from './models';
import { backUp } from './services/backup.service';
import { syncEveryoneFromHr } from './services/integrations.service';
import { startRealtime } from './services/realtime.service';
import { fillAllTracks } from './services/vacations.service';

checkEnv();
await mongoose.connect(env.mongo);
await Promise.all(ALL_MODELS.map((m) => m.init()));

const server = http.createServer(createApp());
startRealtime(server, sessionMiddleware);

const job = (name: string, run: () => Promise<number>) => () => {
  run()
    .then((n) => console.log(new Date().toISOString(), name, n))
    .catch((e) => console.error(name, 'failed', e));
};
const timezone = 'Asia/Jerusalem';
cron.schedule('0 3 * * 0', job('vacation tracks', fillAllTracks), { timezone });
cron.schedule(
  '0 4 1-7 * 0',
  () => {
    if (new Date().getDay() === 0) job('HR update', syncEveryoneFromHr)();
  },
  { timezone },
);
if (env.backupDir)
  cron.schedule(
    '30 2 * * *',
    job('backup', async () => Object.values((await backUp(env.backupDir)).counts).reduce((a, b) => a + b, 0)),
    { timezone },
  );

server.listen(env.port, env.local ? '127.0.0.1' : undefined, () => console.log(`Planner server on port ${env.port}`));
const stop = () => {
  server.close();
  void mongoose.disconnect().then(() => process.exit(0));
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
