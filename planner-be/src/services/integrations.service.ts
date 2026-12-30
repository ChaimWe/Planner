import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { env } from '../config/env';
import { MemberModel, PersonModel } from '../models';

/** The outside systems. Each is off until its settings exist; the local run never calls any of them. */
const on = (...values: string[]) => !env.local && values.every(Boolean);

export const syncFromHr = async (usernames: string[]) => {
  if (!on(env.hr.url, env.hr.cookie)) return 0;
  let updated = 0;
  for (const username of usernames) {
    try {
      const res = await fetch(`${env.hr.url}/api/search`, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
        headers: { 'Content-Type': 'application/json', Cookie: `Authorization=${env.hr.cookie}` },
        body: JSON.stringify({ query: username, hierarchies: [], levels: [], exact: false, ignoreInactive: false }),
      });
      if (!res.ok) continue;
      const [found] = (await res.json()) as { sex?: string; endDate?: string; level?: string; phoneNumber?: string }[];
      if (!found) continue;
      await PersonModel.updateOne(
        { username },
        {
          gender: found.sex === 'ז' ? 'male' : 'female',
          level: found.level,
          phone: found.phoneNumber,
          endDate: found.endDate ? new Date(found.endDate).toISOString().slice(0, 10) : null,
        },
      );
      updated += 1;
    } catch (e) {
      console.error('HR lookup failed', (e as Error).message);
    }
  }
  return updated;
};
export const syncEveryoneFromHr = async () => {
  const ids = await MemberModel.distinct('person', { archivedAt: null });
  return syncFromHr(
    (
      await PersonModel.find({ _id: { $in: ids } })
        .select('username')
        .lean()
    ).map((p) => p.username),
  );
};

let s3: S3Client | undefined;
export const pictureOf = async (username: string) => {
  if (!on(env.s3.endpoint, env.s3.accessKey, env.s3.secretKey)) return null;
  s3 ??= new S3Client({
    endpoint: env.s3.endpoint,
    region: 'us-east-1',
    forcePathStyle: true,
    credentials: { accessKeyId: env.s3.accessKey, secretAccessKey: env.s3.secretKey },
  });
  try {
    const out = await s3.send(new GetObjectCommand({ Bucket: 'pictures', Key: `${username}.jpg` }));
    return out.Body ? Buffer.from(await out.Body.transformToByteArray()) : null;
  } catch {
    return null;
  }
};

export interface DirectoryPerson {
  username: string;
  name: string;
}
/** Local run: made-up people, so the duty table can be tried. */
const LOCAL: Record<'coordinators' | 'managers', DirectoryPerson[]> = {
  coordinators: [
    { username: 'coord1', name: 'רכז דוגמה א' },
    { username: 'coord2', name: 'רכזת דוגמה ב' },
    { username: 'coord3', name: 'רכז דוגמה ג' },
  ],
  managers: [
    { username: 'mng1', name: 'מנהלת דוגמה א' },
    { username: 'mng2', name: 'מנהל דוגמה ב' },
  ],
};
export const directory = async (group: 'coordinators' | 'managers'): Promise<DirectoryPerson[]> => {
  if (env.local) return LOCAL[group];
  if (!on(env.directory.url, env.directory[group])) return [];
  try {
    const res = await fetch(`${env.directory.url.replace(/\/$/, '')}/members?recursive=true`, {
      headers: { 'x-api-key': env.directory[group] },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return [];
    return ((await res.json()) as { samaccountname: string; displayname: string }[]).map((p) => ({
      username: p.samaccountname,
      name: p.displayname,
    }));
  } catch {
    return [];
  }
};
