// Fails when a package we ship carries a licence that is not on the allow-list (docs/compliance.md, row C4).
// A new kind of licence stops here. A person decides about it, and the reason is written in docs/compliance.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ALLOWED = new Set([
  '0BSD',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'BlueOak-1.0.0',
  'CC0-1.0',
  'ISC',
  'MIT',
  'MIT-0',
  'Unlicense',
  'Python-2.0',
  'Zlib',
  'MIT/X11',
]);
/** Packages whose package.json names no licence. A person read them; the reason is written here. */
const READ_BY_HAND = {
  'pause@0.0.1': 'MIT, written in its Readme.md',
  'buffers@0.1.1':
    'names no licence. It is used only by the Node reader of exceljs; the site ships dist/exceljs.min.js, which does not contain it',
};

/** Understands "MIT", "(MIT OR GPL-3.0)" (one side is enough) and "A AND B" (both are needed). */
export const isAllowed = (expression) => {
  const text = String(expression ?? '')
    .replace(/[()]/g, ' ')
    .trim();
  if (!text) return false;
  if (/\sOR\s/.test(text)) return text.split(/\sOR\s/).some(isAllowed);
  if (/\sAND\s/.test(text)) return text.split(/\sAND\s/).every(isAllowed);
  return ALLOWED.has(text);
};
const licenceOf = (p) =>
  (typeof p.license === 'string' ? p.license : p.license?.type) ??
  (Array.isArray(p.licenses) ? p.licenses.map((l) => l.type ?? l).join(' OR ') : (p.licenses?.type ?? p.licenses));

/** Walks the lock file, so that packages used only for building and testing are left out. */
export const check = (folder) => {
  const lock = JSON.parse(fs.readFileSync(path.join(folder, 'package-lock.json'), 'utf8'));
  const found = [];
  let total = 0;
  for (const [at, meta] of Object.entries(lock.packages)) {
    if (!at || meta.dev || meta.link) continue;
    const file = path.join(folder, at, 'package.json');
    if (!fs.existsSync(file)) {
      if (!meta.optional) found.push(`${at}: not installed`);
      continue;
    }
    total += 1;
    const p = JSON.parse(fs.readFileSync(file, 'utf8'));
    const licence = licenceOf(p);
    if (!isAllowed(licence) && !(`${p.name}@${p.version}` in READ_BY_HAND))
      found.push(`${p.name}@${p.version}: ${licence ?? 'no licence written'}`);
  }
  return { total, found };
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let bad = false;
  for (const part of ['planner-be', 'planner-fe']) {
    const { total, found } = check(path.join(root, part));
    console.log(`${part}: ${total} packages checked, ${found.length} not allowed`);
    for (const f of found) console.error(`  ${f}`);
    if (!total || found.length) bad = true;
  }
  process.exit(bad ? 1 : 0);
}
