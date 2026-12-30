// Used by tools/backup.mjs:  backup <folder>  |  restore <file>
import mongoose from 'mongoose';
import { ALL_MODELS } from '../src/models';
import { backUp, restore } from '../src/services/backup.service';

const [what, where] = process.argv.slice(2);
await mongoose.connect(process.env.MONGO!);
await Promise.all(ALL_MODELS.map((m) => m.init()));
console.log(JSON.stringify(what === 'restore' ? { counts: await restore(where) } : await backUp(where)));
await mongoose.disconnect();
