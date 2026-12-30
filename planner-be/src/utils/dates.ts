import dayjs from 'dayjs';

export const DATE = 'YYYY-MM-DD';
export const today = () => dayjs().format(DATE);
export const addDays = (date: string, n: number) => dayjs(date).add(n, 'day').format(DATE);
export const weekdayOf = (date: string) => dayjs(date).day();
export const daysBetween = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};
