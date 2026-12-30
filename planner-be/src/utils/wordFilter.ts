import { env } from '../config/env';
import { AppError } from './errors';

// A short basic list; the operator adds more with BLOCKED_WORDS.
const BASE = [
  'מטומטם',
  'מטומטמת',
  'אידיוט',
  'אידיוטית',
  'מפגר',
  'מפגרת',
  'זונה',
  'שרמוטה',
  'חרא',
  'כוסאמק',
  'fuck',
  'shit',
  'bitch',
  'asshole',
];
const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\u0591-\u05C7]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ');

export const hasBlockedWord = (text: string) => {
  const words = new Set(clean(text).split(' ').filter(Boolean));
  return [...BASE, ...env.blockedWords].some((w) => words.has(clean(w).trim()));
};
/** Text other people will read. */
export const checkText = (...texts: (string | undefined | null)[]) => {
  if (texts.some((t) => t && hasBlockedWord(t))) throw new AppError('BLOCKED_WORD', 422);
};
