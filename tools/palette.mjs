// The colours are those of the original Planner (planner-fe/src/theme/tokens.css). Run: node tools/palette.mjs
// This checks what can be computed: with "high contrast" on, every pair reaches WCAG AA; without it, ordinary text does.
// The original's teal with white on it does not (2.2:1). That is known, written in docs/compliance.md, and is why high contrast exists.
import fs from 'node:fs';
import path from 'node:path';
import { root } from './lib.mjs';

const css = fs.readFileSync(path.join(root, 'planner-fe/src/theme/tokens.css'), 'utf8');
const block = (selector) => {
  const at = css.indexOf(`\n${selector} {`);
  if (at < 0) throw new Error(`No ${selector} in tokens.css`);
  return Object.fromEntries(
    [...css.slice(at, css.indexOf('\n}', at)).matchAll(/--([\w-]+): ([^;]+);/g)].map((m) => [m[1], m[2]]),
  );
};
const light = block(':root');
const dark = { ...light, ...block(":root[data-theme='dark']") };
const high = block(":root[data-contrast='high']");
const SETS = {
  light,
  dark,
  'light, high contrast': { ...light, ...high },
  'dark, high contrast': { ...dark, ...high, ...block(":root[data-theme='dark'][data-contrast='high']") },
};

const rgba = (v) => {
  if (v[0] === '#') return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)).concat(1);
  const n = v.match(/[\d.]+%?/g).map((x) => (x.endsWith('%') ? parseFloat(x) / 100 : Number(x)));
  return [n[0], n[1], n[2], n[3] ?? 1];
};
const over = (top, under) => {
  const [r, g, b, a] = rgba(top);
  const u = rgba(under);
  return [r, g, b].map((c, i) => c * a + u[i] * (1 - a));
};
const lum = (c) => {
  const [r, g, b] = c.map((x) => {
    const v = x / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [x, y] = [lum(over(a, b)), lum(over(b, '#ffffff'))].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

const ALWAYS = ['text', 'text-2']
  .flatMap((t) => ['bg', 'surface', 'surface-2'].map((b) => [t, b, 4.5]))
  .concat([
    ['text', 'selected', 4.5],
    ['focus', 'bg', 3],
    ['focus', 'surface', 3],
    ['danger', 'surface', 4.5],
  ]);
const HIGH = [
  ['faint', 'surface', 4.5],
  ['primary', 'surface', 4.5],
  ['primary', 'bg', 4.5],
  ['on-primary', 'primary', 4.5],
  ['on-primary', 'primary-hover', 4.5],
  ['line-strong', 'surface', 3],
  ['line-strong', 'bg', 3],
];
let bad = 0;
for (const [name, set] of Object.entries(SETS))
  for (const [a, b, min] of [...ALWAYS, ...(name.includes('high') ? HIGH : [])]) {
    const c = contrast(set[a], set[b]);
    if (c < min) {
      bad += 1;
      console.error(`${name}: ${a} on ${b} is ${c.toFixed(2)}, needs ${min}`);
    }
  }
process.exit(bad ? 1 : 0);
