import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server-core';

process.env.ENV = 'local';
process.env.MONGO = 'mongodb://127.0.0.1:1/unused';
process.env.SITE_URL = 'http://localhost:3200';
process.env.SESSION_SECRET = crypto.randomBytes(32).toString('hex');

export const MONGOD =
  process.env.MONGOD ?? path.resolve('..', '..', 'local-run', 'mongodb', 'mongod-x64-win32-7.0.24.exe');

/** A real server on a throw-away database. */
export const startTestServer = async () => {
  const mongo = await MongoMemoryServer.create({
    binary: { systemBinary: MONGOD, version: '7.0.24' },
    instance: { launchTimeout: 90_000 },
  });
  await mongoose.connect(mongo.getUri('planner-test'));
  const { createApp } = await import('../src/app');
  const { ALL_MODELS } = await import('../src/models');
  await Promise.all(ALL_MODELS.map((m) => m.init()));
  const server = http.createServer(createApp());
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const client = async (username?: string) => {
    let cookie = '';
    const call = async (method: string, url: string, body?: unknown, headers: Record<string, string> = {}) => {
      const res = await fetch(base + url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Planner': '1',
          ...(cookie ? { Cookie: cookie } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const set = res.headers.getSetCookie?.().find((c) => c.startsWith('planner.sid'));
      if (set) cookie = set.split(';')[0];
      const text = await res.text();
      return {
        status: res.status,
        headers: res.headers,
        data: text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text,
        cookie,
        setCookie: set,
      };
    };
    if (username) await call('POST', '/auth/local', { username });
    return {
      call,
      get: (u: string) => call('GET', u),
      post: (u: string, b: unknown = {}) => call('POST', u, b),
      put: (u: string, b: unknown = {}) => call('PUT', u, b),
      patch: (u: string, b: unknown = {}) => call('PATCH', u, b),
      del: (u: string) => call('DELETE', u),
    };
  };
  return {
    base,
    client,
    stop: async () => {
      server.closeAllConnections();
      server.close();
      await mongoose.disconnect();
      await mongo.stop();
    },
  };
};
