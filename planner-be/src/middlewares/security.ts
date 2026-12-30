import crypto from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { env } from '../config/env';
import { AppError } from '../utils/errors';

export const securityHeaders: RequestHandler = (_req, res, next) => {
  const nonce = crypto.randomBytes(16).toString('base64');
  res.locals.nonce = nonce;
  const ws = env.siteUrl.replace(/^http/, 'ws');
  res.set({
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self'",
      // antd writes its style tags at run time: they carry the nonce. Style attributes come from React.
      `style-src-elem 'self' 'nonce-${nonce}'`,
      "style-src-attr 'unsafe-inline'",
      `style-src 'self' 'nonce-${nonce}'`,
      "img-src 'self' data: blob:",
      "font-src 'self'",
      "media-src 'self'",
      `connect-src 'self' ${ws}`,
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ].join('; '),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  });
  if (!env.local) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
};

/** Answers with personal data are never kept by the browser (iron rule 30). */
export const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

/** A change must come from our own page: another site cannot add this header without our permission. */
export const sameSiteOnly: RequestHandler = (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.path === '/auth/sso/callback') return next();
  const origin = req.get('origin');
  if (req.get('x-planner') !== '1' || (origin && origin !== env.siteUrl)) return next(new AppError('BAD_ORIGIN', 403));
  next();
};

/** A fixed window per address (and per person when signed in). In memory: one server process. */
export const rateLimit = (max: number, seconds: number) => {
  const hits = new Map<string, { n: number; until: number }>();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.until < now) hits.delete(k);
  }, 60_000).unref();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip}|${req.session?.personId ?? ''}`;
    const now = Date.now();
    let hit = hits.get(key);
    if (!hit || hit.until < now) hits.set(key, (hit = { n: 0, until: now + seconds * 1000 }));
    hit.n += 1;
    if (hit.n <= max) return next();
    const wait = Math.ceil((hit.until - now) / 1000);
    res.set('Retry-After', String(wait));
    next(new AppError('TOO_MANY_REQUESTS', 429, { seconds: wait }));
  };
};
