// Moves the data of the old system into an empty database of the new one. See docs/migration.md.
//   npm run migrate                                   reads, checks and reports; writes nothing
//   npm run migrate -- --write                        writes, when nothing would be lost
//   npm run migrate -- --write --accept-losses        writes, after the list of losses was read
//   npm run migrate -- --report <file>                also writes the full list, as ids without names
// OLD_MONGO is the old database, which is only read. MONGO is the new one.
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import mongoose, { type Model } from 'mongoose';
import {
  ALL_MODELS,
  AssignmentModel,
  DepartmentModel,
  GrantModel,
  JoinRequestModel,
  MemberModel,
  NoteModel,
  PersonModel,
  ShiftModel,
  TableModel,
  TeamModel,
  VacationModel,
} from '../src/models';
import { convert, type Level, type NewData } from './migrate/convert';
import { OLD_COLLECTIONS, type OldData } from './migrate/old.types';

const { values: args } = parseArgs({
  options: {
    write: { type: 'boolean', default: false },
    'accept-losses': { type: 'boolean', default: false },
    report: { type: 'string' },
  },
});
const { OLD_MONGO, MONGO } = process.env;

const MODELS = {
  departments: DepartmentModel,
  teams: TeamModel,
  people: PersonModel,
  members: MemberModel,
  grants: GrantModel,
  shifts: ShiftModel,
  assignments: AssignmentModel,
  notes: NoteModel,
  vacations: VacationModel,
  tables: TableModel,
  joinRequests: JoinRequestModel,
} as unknown as Record<keyof NewData, Model<unknown>>;
const NAMES = Object.keys(MODELS) as (keyof NewData)[];
const HEADINGS: Record<Level, string> = {
  lost: 'LOST - does not reach the new database',
  changed: 'Changed on the way',
  check: 'Arrives as it was, a person should check',
  left: 'Left out, not needed in the new system',
};

const readOld = async (url: string): Promise<OldData> => {
  const db = await mongoose.createConnection(url, { autoCreate: false, autoIndex: false }).asPromise();
  try {
    const there = new Set((await db.db!.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
    if (!there.has('users') || !there.has('slots')) throw new Error('OLD_MONGO is not a database of the old system');
    const known = new Set<string>(Object.values(OLD_COLLECTIONS));
    const extra = [...there].filter((c) => !known.has(c) && !c.startsWith('system.'));
    if (extra.length) console.log(`Collections that are not read: ${extra.join(', ')}`);
    const rows = await Promise.all(
      Object.entries(OLD_COLLECTIONS).map(async ([k, c]) => [
        k,
        await db.collection(c).find({}).sort({ _id: 1 }).toArray(),
      ]),
    );
    return Object.fromEntries(rows) as OldData;
  } finally {
    await db.close();
  }
};

/** This also stops the same address in both settings: the old database is not empty. */
const assertEmpty = async () => {
  const db = mongoose.connection.db!;
  for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray())
    if (!name.startsWith('system.') && (await db.collection(name).findOne({}, { projection: { _id: 1 } })))
      throw new Error(`The new database is not empty (${name}). Nothing was written`);
};

type Rows = Record<keyof NewData, mongoose.mongo.Document[]>;
/** Every row goes through its model once: defaults and types are filled in, and what does not fit is listed. */
const checked = async (data: NewData) => {
  const rows = {} as Rows;
  const bad: string[] = [];
  for (const n of NAMES) {
    rows[n] = [];
    for (const row of data[n]) {
      const doc = new MODELS[n](row);
      try {
        await doc.validate();
        rows[n].push({ ...(doc.toObject() as object), __v: 0 });
      } catch (e) {
        if (!(e instanceof mongoose.Error.ValidationError)) throw e;
        bad.push(`${n}/${doc._id}: ${Object.keys(e.errors).join(', ')}`);
      }
    }
  }
  return { rows, bad };
};

const write = async (all: Rows) => {
  // The connection creates nothing by itself, so that a trial leaves no trace. The unique indexes come before the rows.
  await Promise.all(ALL_MODELS.map((m) => m.createIndexes()));
  try {
    for (const n of NAMES) {
      const rows = all[n];
      for (let i = 0; i < rows.length; i += 1000) await MODELS[n].collection.insertMany(rows.slice(i, i + 1000));
      const count = await MODELS[n].countDocuments();
      if (count !== rows.length) throw new Error(`${n}: ${rows.length} to write, ${count} in the database`);
    }
  } catch (e) {
    // The database was empty before this run, so everything in these collections is ours.
    for (const n of NAMES) await MODELS[n].deleteMany({});
    throw new Error('Writing failed. What was written was removed, the new database is empty again', { cause: e });
  }
};

const main = async () => {
  if (!OLD_MONGO || !MONGO)
    throw new Error('Set OLD_MONGO (the old database, only read) and MONGO (the new, empty one)');
  const old = await readOld(OLD_MONGO);
  const { data, issues } = convert(old);

  console.log('\nOld:', Object.fromEntries(Object.entries(old).map(([k, v]) => [k, v.length])));
  console.log('New:', Object.fromEntries(NAMES.map((n) => [n, data[n].length])));
  for (const level of Object.keys(HEADINGS) as Level[]) {
    const counts = new Map<string, number>();
    for (const i of issues) if (i.level === level) counts.set(i.what, (counts.get(i.what) ?? 0) + 1);
    if (!counts.size) continue;
    console.log(`\n${HEADINGS[level]}`);
    for (const [what, n] of counts) console.log(`  ${String(n).padStart(6)}  ${what}`);
  }
  if (args.report) {
    fs.writeFileSync(args.report, JSON.stringify(issues, null, 2), { mode: 0o600 });
    console.log(`\nThe full list: ${args.report}`);
  }

  const { rows, bad } = await checked(data);
  if (bad.length)
    throw new Error(
      `${bad.length} rows do not fit the new models, nothing was written:\n${bad.slice(0, 20).join('\n')}`,
    );
  await mongoose.connect(MONGO, { autoCreate: false, autoIndex: false });
  await assertEmpty();
  if (!args.write) return void console.log('\nA trial: nothing was written. Add --write to write.');
  if (issues.some((i) => i.level === 'lost') && !args['accept-losses'])
    throw new Error('Something would be lost, nothing was written. Read the list, then add --accept-losses');
  await write(rows);
  console.log('\nWritten, and every count was checked.');
};

try {
  await main();
} catch (e) {
  console.error(`\n${(e as Error).message}`);
  if ((e as Error).cause) console.error((e as Error).cause);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
