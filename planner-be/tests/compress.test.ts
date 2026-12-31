import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { brotliCompressSync, brotliDecompressSync, gunzipSync, gzipSync } from 'node:zlib';
import express from 'express';
import { compressJson, compressedFiles } from '../src/middlewares/compress';

const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-dist-'));
const code = 'console.log("שלום");'.repeat(200);
const big = { list: Array.from({ length: 200 }, (_, i) => ({ id: i, name: 'דוגמה' })) };
let server: http.Server;

before(async () => {
  fs.mkdirSync(path.join(dist, 'assets'));
  fs.writeFileSync(path.join(dist, 'assets', 'a.js'), code);
  fs.writeFileSync(path.join(dist, 'assets', 'a.js.br'), brotliCompressSync(code));
  fs.writeFileSync(path.join(dist, 'assets', 'a.js.gz'), gzipSync(code));
  fs.writeFileSync(path.join(dist, 'assets', 'small.js'), '1');
  fs.writeFileSync(path.join(dist, 'secret.br'), 'x');
  const app = express();
  app.get('/big', compressJson, (_req, res) => res.json(big));
  app.get('/small', compressJson, (_req, res) => res.json({ ok: true }));
  app.get('/refused', compressJson, (_req, res) => res.status(409).json(big));
  app.use(compressedFiles(dist), express.static(dist, { index: false }));
  server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
});
after(() => {
  server.close();
  fs.rmSync(dist, { recursive: true, force: true });
});

/** Not fetch: it opens the answer by itself, and here the bytes on the way are what is checked. */
const get = (url: string, accept?: string, method = 'GET') =>
  new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    const { port } = server.address() as AddressInfo;
    http
      .request(
        { port, host: '127.0.0.1', path: url, method, headers: accept ? { 'Accept-Encoding': accept } : {} },
        (res) => {
          const parts: Buffer[] = [];
          res.on('data', (p) => parts.push(p));
          res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(parts) }));
        },
      )
      .once('error', reject)
      .end();
  });

test('a file of the site: the smallest copy the browser takes, with the type of the file itself', async () => {
  const br = await get('/assets/a.js', 'gzip, deflate, br');
  assert.equal(br.headers['content-encoding'], 'br');
  assert.match(br.headers['content-type']!, /javascript/);
  assert.match(br.headers.vary!, /Accept-Encoding/);
  assert.equal(brotliDecompressSync(br.body).toString(), code);
  const gz = await get('/assets/a.js', 'gzip');
  assert.equal(gz.headers['content-encoding'], 'gzip');
  assert.equal(gunzipSync(gz.body).toString(), code);
});
test('a browser that takes no compression, or refuses it, gets the file as it is', async () => {
  for (const accept of [undefined, 'identity', 'br;q=0, gzip;q=0']) {
    const r = await get('/assets/a.js', accept);
    assert.equal(r.headers['content-encoding'], undefined);
    assert.match(r.headers.vary!, /Accept-Encoding/);
    assert.equal(r.body.toString(), code);
  }
});
test('a file without a copy is sent as it is, and only files of assets/ are looked for', async () => {
  assert.equal((await get('/assets/small.js', 'br')).body.toString(), '1');
  assert.equal((await get('/secret', 'br')).status, 404);
  assert.equal((await get('/assets/../secret', 'br')).status, 404);
});
test('answers: a big one is compressed, also a refusal; a small one is not', async () => {
  const r = await get('/big', 'gzip, br');
  assert.equal(r.headers['content-encoding'], 'gzip');
  assert.match(r.headers['content-type']!, /application\/json; charset=utf-8/);
  assert.equal(Number(r.headers['content-length']), r.body.length);
  assert.deepEqual(JSON.parse(gunzipSync(r.body).toString()), big);
  assert.equal((await get('/refused', 'gzip')).status, 409);
  assert.equal((await get('/small', 'gzip')).headers['content-encoding'], undefined);
  assert.deepEqual(JSON.parse((await get('/big')).body.toString()), big);
  assert.equal((await get('/big', 'gzip', 'HEAD')).status, 200);
});
