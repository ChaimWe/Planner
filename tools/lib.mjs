import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mms from 'mongodb-memory-server-core';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PORTS = { db: 27217, api: 4200, site: 3200 };
export const SITE = `http://localhost:${PORTS.site}`;
export const dataDir = path.join(root, 'data');
export const DB = `mongodb://127.0.0.1:${PORTS.db}/planner`;

/** The local MongoDB. The program that the old local run already downloaded is used when it is there; otherwise it is downloaded once. */
export const startMongo = async (dbPath = dataDir, port = PORTS.db) => {
  fs.mkdirSync(dbPath, { recursive: true });
  const existing = path.resolve(root, '..', 'local-run', 'mongodb', 'mongod-x64-win32-7.0.24.exe');
  return mms.MongoMemoryServer.create({
    instance: {
      launchTimeout: 90000,
      ip: '127.0.0.1',
      port,
      portGeneration: false,
      dbName: 'planner',
      dbPath,
      storageEngine: 'wiredTiger',
    },
    binary: fs.existsSync(existing)
      ? { systemBinary: existing, version: '7.0.24' }
      : { version: '7.0.24', downloadDir: path.join(root, 'mongodb') },
  });
};
