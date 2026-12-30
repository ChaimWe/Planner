import type { SystemCode, VacationTrack } from '../types/types';
import { DATE, today } from './dates';
import dayjs from 'dayjs';

interface Plan {
  start: string;
  interval: number;
  days: number[];
  offset: number;
  weeks: number;
  first: SystemCode;
}
const three = (index: number): Plan => ({
  interval: 21,
  days: [3, 4, 5, 6],
  offset: 1,
  weeks: 2,
  first: 'leaveNoon',
  ...shifted('2025-10-31', index),
});
const two = (index: number, days: number[], offset: number): Plan => ({
  interval: 14,
  days,
  offset,
  weeks: 1,
  first: 'leaveMorning',
  ...shifted('2025-10-24', index),
});
function shifted(start: string, index: number) {
  return {
    start: dayjs(start)
      .add(index * 7, 'day')
      .format(DATE),
  };
}

const PLANS: Record<VacationTrack, Plan> = {
  'three-a': three(0),
  'three-b': three(1),
  'three-c': three(2),
  'two-a': two(0, [3, 4, 5, 6], 1),
  'two-b': two(1, [3, 4, 5, 6], 1),
  'four-a-early': two(0, [2, 3, 4, 5, 6], 2),
  'four-b-early': two(1, [2, 3, 4, 5, 6], 2),
  'four-a-late': two(0, [2, 3, 4, 5, 6], 1),
  'four-b-late': two(1, [2, 3, 4, 5, 6], 1),
  weekly: { start: '2024-09-06', interval: 7, days: [3, 4, 5], offset: 1, weeks: 1, first: 'leaveWeekly' },
};

export interface VacationDay {
  date: string;
  system: SystemCode;
}
export const planOf = (track: VacationTrack) => PLANS[track];

/** The days off of a track, after `from` (today by default) and up to `months` ahead. */
export const vacationDays = (track: VacationTrack, from = today(), months = 3): VacationDay[] => {
  const plan = PLANS[track];
  const end = dayjs(from).add(months, 'month').format(DATE);
  const out: VacationDay[] = [];
  for (let cycle = dayjs(plan.start); cycle.format(DATE) <= end; cycle = cycle.add(plan.interval, 'day')) {
    for (let week = 0; week < plan.weeks; week += 1) {
      plan.days.forEach((day, i) => {
        const date = cycle.add((week + 1) * 7 + day - plan.days[plan.offset], 'day').format(DATE);
        if (date <= from || date > end) return;
        out.push({ date, system: i === 0 ? plan.first : day === 6 ? 'vacationReturn' : 'vacation' });
      });
    }
  }
  return out;
};
