import fs from 'node:fs';
import path from 'node:path';
import { gzip } from 'node:zlib';
import type { RequestHandler } from 'express';

/** Smaller answers gain nothing. The build uses the same number for the files of the site. */
const WORTH_IT = 1024;
const ENDINGS = { br: '.br', gzip: '.gz' } as const;

/** Sends the .br or .gz copy that the build wrote beside a file of the site (planner-fe/precompress.ts), when the
 *  browser takes it. Stands before express.static, which still sends the file and its headers. */
export const compressedFiles = (dist: string): RequestHandler => {
  const folder = path.join(dist, 'assets');
  // Read once: a request can only name a file that the build made.
  const files = new Set(fs.existsSync(folder) ? fs.readdirSync(folder).map((n) => `/assets/${n}`) : []);
  return (req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method)) return next();
    const made = (['br', 'gzip'] as const).filter((e) => files.has(req.path + ENDINGS[e]));
    if (!made.length) return next();
    res.vary('Accept-Encoding');
    const encoding = made.find((e) => req.acceptsEncodings(e));
    if (!encoding) return next();
    res.type(path.extname(req.path));
    res.set('Content-Encoding', encoding);
    req.url = req.path + ENDINGS[encoding];
    next();
  };
};

/** Compresses the JSON answers of the API. They hold no secret (the session is only in the cookie), so their
 *  compressed length tells nothing to someone who listens. */
export const compressJson: RequestHandler = (req, res, next) => {
  const plain = res.json.bind(res);
  res.json = (body) => {
    const text = JSON.stringify(body);
    if (!text || Buffer.byteLength(text) < WORTH_IT) return plain(body);
    res.vary('Accept-Encoding');
    if (req.method === 'HEAD' || !req.acceptsEncodings('gzip')) return plain(body);
    gzip(text, (error, zipped) => {
      if (res.headersSent || res.destroyed) return;
      if (error) return void plain(body);
      res.type('json').set({ 'Content-Encoding': 'gzip', 'Content-Length': String(zipped.length) });
      res.end(zipped);
    });
    return res;
  };
  next();
};
