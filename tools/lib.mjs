import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mms from 'mongodb-memory-server-core';
import { mongoBinary } from './mongoBinary.mjs';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PORTS = { db: 27217, api: 4200, site: 3200 };
export const SITE = `http://localhost:${PORTS.site}`;
export const dataDir = path.join(root, 'data');
export const DB = `mongodb://127.0.0.1:${PORTS.db}/planner`;

/** The local MongoDB. */
export const startMongo = async (dbPath = dataDir, port = PORTS.db) => {
  fs.mkdirSync(dbPath, { recursive: true });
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
    binary: mongoBinary(),
  });
};
