// Every automatic check, one after another where they are heavy: types, lint, format, tests, palette, licences, build.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { root } from './lib.mjs';

const step = (name, where, args) =>
  new Promise((resolve) => {
    const began = Date.now();
    const child = spawn(process.execPath, args, { cwd: path.join(root, where) });
    let out = '';
    for (const s of [child.stdout, child.stderr])
      s.on('data', (d) => {
        out += d;
      });
    child.once('close', (code) => {
      console.log(`${code ? 'FAILED' : 'ok    '} ${name} (${Math.round((Date.now() - began) / 1000)}s)`);
      if (code) console.log(out.slice(-4000));
      resolve(!code);
    });
  });
const tsc = 'node_modules/typescript/bin/tsc';
const tsx = 'node_modules/tsx/dist/cli.mjs';
const results = [
  ...(await Promise.all([
    step('palette', '.', ['tools/palette.mjs', '--check']),
    step('licences', '.', ['tools/check-licenses.mjs']),
    step('format', '.', ['node_modules/prettier/bin/prettier.cjs', '--check', '.']),
    step('types: server', 'planner-be', [tsc, '--noEmit']),
    step('types: site', 'planner-fe', [tsc, '--noEmit']),
  ])),
  ...(await Promise.all([
    step('tests: server', 'planner-be', [
      tsx,
      '--test',
      'tests/api.test.ts',
      'tests/policy.test.ts',
      'tests/vacationTracks.test.ts',
      'tests/backup.test.ts',
      'tests/migrate.test.ts',
      'tests/compress.test.ts',
    ]),
    step('lint', '.', ['node_modules/eslint/bin/eslint.js', '.', '--max-warnings', '0']),
    step('tests: site', 'planner-fe', [
      tsx,
      '--test',
      'tests/unit/ahead.test.ts',
      'tests/unit/dates.test.ts',
      'tests/unit/keepSame.test.ts',
      'tests/unit/roster.test.ts',
    ]),
  ])),
  await step('build', 'planner-fe', ['node_modules/vite/bin/vite.js', 'build']),
];
process.exit(results.every(Boolean) ? 0 : 1);
