import type { Shift } from '../types/types';

type Default = Pick<Shift, 'title' | 'kind' | 'color' | 'startTime' | 'endTime' | 'fullDay' | 'system' | 'locked'>;
const item = (
  kind: Default['kind'],
  title: string,
  startTime: string,
  endTime: string,
  color: string,
  system: Default['system'] = null,
): Default => ({
  title,
  kind,
  startTime,
  endTime,
  color,
  system,
  fullDay: startTime === '00:01' && endTime === '23:59',
  locked: system !== null,
});

/**
 * What every new team starts with. The old system read this from two Excel sheets that were not in the files we received:
 * the names here are the ones its code looked for, and the two chores are examples. Change this list, not the code.
 */
export const DEFAULT_SHIFTS: Default[] = [
  item('chore', 'סידור המחסן', '09:00', '10:00', '#A9D8C2'),
  item('chore', 'הזמנת ציוד', '11:00', '12:00', '#CFE8DC'),
  item('absence', 'חופשה', '00:01', '23:59', '#F4B6A6', 'vacation'),
  item('absence', 'חזרה מחופשה', '00:01', '23:59', '#F7CDB8', 'vacationReturn'),
  item('absence', 'יציאה לחופשה צהריים', '12:00', '23:59', '#F6C28B', 'leaveNoon'),
  item('absence', 'יציאה לחופשה בוקר', '08:00', '23:59', '#F6D28B', 'leaveMorning'),
  item('absence', 'יציאה לחופשה שבועית', '08:00', '23:59', '#F3DFA2', 'leaveWeekly'),
  item('absence', 'מחלה', '00:01', '23:59', '#D8B4D8'),
];
/** Only for teams of the main section. */
export const NIGHT_DUTY: Default = { ...item('shift', 'תורנות לילה', '00:01', '08:00', '#A7B0B4', 'nightDuty') };
