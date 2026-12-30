import dotenv from 'dotenv';
dotenv.config();

const e = process.env;
const list = (v?: string) =>
  (v ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

export const env = {
  local: e.ENV === 'local',
  production: e.NODE_ENV === 'production',
  mongo: e.MONGO ?? '',
  port: Number(e.PORT ?? 4200),
  siteUrl: e.SITE_URL ?? 'http://localhost:3200',
  sessionSecret: e.SESSION_SECRET ?? '',
  trustProxy: Number(e.TRUST_PROXY_HOPS ?? 0),
  idleMinutes: Number(e.SESSION_IDLE_MINUTES ?? 60),
  absoluteHours: Number(e.SESSION_ABSOLUTE_HOURS ?? 12),
  sso: {
    entryPoint: e.SSO_ENTRY_POINT ?? '',
    issuer: e.SERVER_URL ?? '',
    callback: e.CALLBACK_URL ?? '',
    cert: e.SSO_CERT ?? '',
    context: e.SSO_AUTHN_CONTEXT,
  },
  hr: { url: e.HR_API_URL ?? '', cookie: e.HR_API_COOKIE ?? '' },
  directory: {
    url: e.DIRECTORY_API ?? '',
    coordinators: e.API_KEY_COORDINATORS ?? '',
    managers: e.API_KEY_MANAGERS ?? '',
  },
  s3: { endpoint: e.S3_ENDPOINT ?? '', accessKey: e.ACCESS_KEY ?? '', secretKey: e.SECRET_KEY ?? '' },
  contact: {
    support: e.CONTACT_SUPPORT ?? '',
    product: e.CONTACT_PRODUCT ?? '',
    accessibility: e.CONTACT_ACCESSIBILITY ?? '',
    operator: e.OPERATOR_DETAILS ?? '',
  },
  /** A folder outside the site, on another disk. Empty: no daily copy. */
  backupDir: e.BACKUP_DIR ?? '',
  blockedWords: list(e.BLOCKED_WORDS),
};

/** Wrong settings stop the server at the start, not in the middle of a request. */
export const checkEnv = () => {
  const missing: string[] = [];
  if (!env.mongo) missing.push('MONGO');
  if (env.sessionSecret.length < 32) missing.push('SESSION_SECRET (32 characters at least)');
  if (env.local) {
    if (!env.mongo.startsWith('mongodb://127.0.0.1:')) missing.push('MONGO on 127.0.0.1 (ENV=local)');
    if (env.production) missing.push('ENV=local cannot run with NODE_ENV=production');
  } else {
    if (!env.siteUrl.startsWith('https://')) missing.push('SITE_URL with https');
    for (const k of ['entryPoint', 'issuer', 'callback', 'cert'] as const) if (!env.sso[k]) missing.push(`SSO ${k}`);
  }
  if (missing.length) throw new Error(`Settings missing or wrong: ${missing.join(', ')}`);
};
