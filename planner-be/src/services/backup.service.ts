import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import mongoose from 'mongoose';
import { ALL_MODELS, SessionModel } from '../models';

const { EJSON } = mongoose.mongo.BSON;
const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);
const NAME = /^planner-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.json\.gz$/;
/** How many files are kept. A person who was deleted disappears from the copies after this many days. */
export const KEEP = 14;
// Sessions are not copied: a restored copy must not sign anybody in.
const MODELS = ALL_MODELS.filter((m) => m !== (SessionModel as unknown));

export type Counts = Record<string, number>;
export const listBackups = async (dir: string) =>
  (await fs.readdir(dir).catch(() => [] as string[])).filter((f) => NAME.test(f)).sort();

/** One compressed file with every collection. It is written under another name first, so a half-written file is never taken for a copy. */
export const backUp = async (dir: string) => {
  await fs.mkdir(dir, { recursive: true });
  const all: Record<string, unknown[]> = {};
  const counts: Counts = {};
  for (const m of MODELS) {
    const c = m.collection.collectionName;
    all[c] = await m.collection.find({}).toArray();
    counts[c] = all[c].length;
  }
  const file = path.join(dir, `planner-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json.gz`);
  await fs.writeFile(`${file}.part`, await gzip(EJSON.stringify(all, { relaxed: false })), { mode: 0o600 });
  await fs.rename(`${file}.part`, file);
  for (const old of (await listBackups(dir)).slice(0, -KEEP)) await fs.unlink(path.join(dir, old));
  return { file, counts };
};

/** Puts the copy back. Everything that is in the database now is replaced. */
export const restore = async (file: string) => {
  const all = EJSON.parse((await gunzip(await fs.readFile(file))).toString('utf8'), { relaxed: false }) as Record<
    string,
    mongoose.mongo.Document[]
  >;
  const counts: Counts = {};
  for (const m of MODELS) {
    const c = m.collection.collectionName;
    const rows = all[c];
    if (!rows) throw new Error(`The copy has no ${c}`);
    await m.collection.deleteMany({});
    if (rows.length) await m.collection.insertMany(rows);
    counts[c] = await m.collection.countDocuments();
  }
  await SessionModel.deleteMany({});
  return counts;
};
