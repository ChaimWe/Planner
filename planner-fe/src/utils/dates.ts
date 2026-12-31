import dayjs, { type Dayjs } from 'dayjs';
import 'dayjs/locale/he';

dayjs.locale('he');
export { dayjs, type Dayjs };

/** Dates travel as YYYY-MM-DD text; this file is the only place that turns them into something else. */
export const iso = (d: Dayjs | Date) => dayjs(d).format('YYYY-MM-DD');
export const today = () => iso(dayjs());
export const addDays = (date: string, n: number) => iso(dayjs(date).add(n, 'day'));
export const weekdayOf = (date: string) => dayjs(date).day();
export const weekStart = (date: string) => addDays(date, -weekdayOf(date));
export const daysFrom = (from: string, count: number) => Array.from({ length: count }, (_, i) => addDays(from, i));
export const daysBetween = (from: string, to: string) => daysFrom(from, Math.max(0, dayjs(to).diff(from, 'day') + 1));
/** The six-week block a month is drawn in. */
export const monthGrid = (date: string) => {
  const first = weekStart(iso(dayjs(date).startOf('month')));
  const last = iso(dayjs(date).endOf('month'));
  return daysFrom(first, Math.ceil((dayjs(last).diff(first, 'day') + 1) / 7) * 7);
};

export const WEEKDAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
export const WEEKDAYS_SHORT = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
export const DATE_FORMAT = 'DD/MM/YYYY';
export const fmt = (date: string) => dayjs(date).format(DATE_FORMAT);
export const fmtShort = (date: string) => dayjs(date).format('DD/MM');
export const fmtDay = (date: string) => `יום ${WEEKDAYS[weekdayOf(date)]}, ${fmt(date)}`;
export const fmtMonth = (date: string) => dayjs(date).format('MMMM YYYY');
export const fmtRange = (from: string, to: string) => (from === to ? fmt(from) : `${fmtShort(from)} - ${fmt(to)}`);
export const fmtTimes = (s: { startTime: string; endTime: string; fullDay?: boolean }) =>
  s.fullDay ? 'יום מלא' : `${s.startTime} - ${s.endTime}`;

const hebrew = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const hebrewOf = (date: string) => {
  const parts = hebrew.formatToParts(new Date(`${date}T12:00:00Z`));
  return {
    day: Number(parts.find((p) => p.type === 'day')?.value),
    month: parts.find((p) => p.type === 'month')?.value ?? '',
  };
};
const FIXED: Record<string, string> = {
  'Tishri 1': 'ראש השנה',
  'Tishri 2': 'ראש השנה',
  'Tishri 9': 'ערב יום כיפור',
  'Tishri 10': 'יום כיפור',
  'Tishri 14': 'ערב סוכות',
  'Tishri 15': 'סוכות',
  'Tishri 21': 'הושענא רבה',
  'Tishri 22': 'שמיני עצרת ושמחת תורה',
  'Elul 29': 'ערב ראש השנה',
  'Shevat 15': 'ט״ו בשבט',
  'Nisan 14': 'ערב פסח',
  'Nisan 15': 'פסח',
  'Nisan 21': 'שביעי של פסח',
  'Iyar 18': 'ל״ג בעומר',
  'Iyar 28': 'יום ירושלים',
  'Sivan 5': 'ערב שבועות',
  'Sivan 6': 'שבועות',
};
const within = (day: number, from: number, to: number) => day >= from && day <= to;

const holidayOf = (date: string): string => {
  const { day, month } = hebrewOf(date);
  const wd = weekdayOf(date);
  const at = (n: number) => hebrewOf(addDays(date, n));
  if (FIXED[`${month} ${day}`]) return FIXED[`${month} ${day}`];
  if (month === 'Tishri' && within(day, 16, 20)) return 'חול המועד סוכות';
  if (month === 'Nisan' && within(day, 16, 20)) return 'חול המועד פסח';
  if ((month === 'Tishri' && day === 3 && wd !== 6) || (month === 'Tishri' && day === 4 && wd === 0))
    return 'צום גדליה';
  for (let n = 0; n < 8; n += 1) {
    const h = at(-n);
    if (h.month === 'Kislev' && h.day === 25) return 'חנוכה';
  }
  if (month === 'Adar' || month === 'Adar II') {
    if (day === 14) return 'פורים';
    if (day === 15) return 'שושן פורים';
  }
  // Memorial days move so that they never touch the Sabbath.
  if (
    month === 'Nisan' &&
    ((day === 27 && wd !== 5 && wd !== 0) || (day === 26 && wd === 4) || (day === 28 && wd === 1))
  )
    return 'יום השואה';
  const independence = (n: number) => {
    const h = at(n);
    const w = (wd + n) % 7;
    return (
      h.month === 'Iyar' &&
      ((h.day === 5 && [2, 3, 4].includes(w)) || ((h.day === 4 || h.day === 3) && w === 4) || (h.day === 6 && w === 2))
    );
  };
  if (independence(0)) return 'יום העצמאות';
  if (independence(1)) return 'יום הזיכרון';
  if (month === 'Tamuz' && ((day === 17 && wd !== 6) || (day === 18 && wd === 0))) return 'צום י״ז בתמוז';
  if (month === 'Av' && ((day === 9 && wd !== 6) || (day === 10 && wd === 0))) return 'תשעה באב';
  return '';
};
const holidays = new Map<string, string>();
/** Holidays from the Hebrew calendar itself. The old site kept a list for one year only.
 *  Every date is worked out once: it takes about ten conversions, and the pages ask again at every drawing. */
export const specialDate = (date: string): string => {
  const known = holidays.get(date);
  if (known !== undefined) return known;
  const name = holidayOf(date);
  holidays.set(date, name);
  return name;
};
