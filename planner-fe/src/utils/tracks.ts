import type { Track } from '../types/types';

export const TRACK_NAMES: Record<Track, string> = {
  'three-a': 'פעם ב-3 שבועות, קבוצה א׳',
  'three-b': 'פעם ב-3 שבועות, קבוצה ב׳',
  'three-c': 'פעם ב-3 שבועות, קבוצה ג׳',
  'two-a': '11/3 קבוצה א׳',
  'two-b': '11/3 קבוצה ב׳',
  'four-a-early': '10/4 קבוצה א׳, רביעי עד ראשון',
  'four-b-early': '10/4 קבוצה ב׳, רביעי עד ראשון',
  'four-a-late': '10/4 קבוצה א׳, חמישי עד שני',
  'four-b-late': '10/4 קבוצה ב׳, חמישי עד שני',
  weekly: 'מסלול שבועי',
};
export const TRACK_OPTIONS = (Object.keys(TRACK_NAMES) as Track[]).map((value) => ({
  value,
  label: TRACK_NAMES[value],
}));
