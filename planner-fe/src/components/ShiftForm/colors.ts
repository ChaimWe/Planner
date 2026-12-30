import { SHIFT_ROWS } from '../../theme/shiftColors';

/** Ready colours, from the lightest to the darkest. */
export const PRESETS: { label: string; colors: string[]; only?: 'locked' | 'chore' }[] = [
  ...SHIFT_ROWS,
  {
    label: 'טבעי',
    only: 'locked',
    colors: ['#A88070', '#B89BA8', '#9D8FB0', '#7A78A5', '#7591AD', '#8CB5B0', '#839A7A', '#B8A880'],
  },
  {
    label: 'טבעי',
    only: 'chore',
    colors: ['#f0e2d0', '#ede4d8', '#e8dccf', '#e2d5c5', '#dfd0c1', '#d4c5b4', '#caa896', '#c4b0a3'],
  },
];
export const presetsFor = (kind: string, locked: boolean) =>
  PRESETS.filter((p) => !p.only || (p.only === 'locked' ? locked : kind === 'chore'));
