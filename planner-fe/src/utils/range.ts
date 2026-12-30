import { ui, type Range } from '../stores/ui.store';
import { addDays, dayjs, daysFrom, fmt, fmtMonth, fmtRange, iso, monthGrid, weekStart } from './dates';

/** The days a range covers, and how far "next" goes. */
export const rangeOf = (range: Range, date: string) => {
  if (range === 'day')
    return {
      days: [date],
      label: fmt(date),
      unit: 'יום',
      move: (n: number) => ui.setDate(addDays(date, n)),
    };
  if (range === 'week') {
    const from = weekStart(date);
    return {
      days: daysFrom(from, 7),
      label: fmtRange(from, addDays(from, 6)),
      unit: 'שבוע',
      move: (n: number) => ui.setDate(addDays(date, n * 7)),
    };
  }
  return {
    days: monthGrid(date),
    label: fmtMonth(date),
    unit: 'חודש',
    move: (n: number) => ui.setDate(iso(dayjs(date).add(n, 'month'))),
  };
};
