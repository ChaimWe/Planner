import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Checkbox, DatePicker, Select } from 'antd';
import { observer } from 'mobx-react';
import { useState } from 'react';
import { api } from '../../services/api';
import { errorText } from '../../services/errors';
import { notify } from '../../services/notify';
import { dataStore } from '../../stores/data.store';
import type { Team, Track } from '../../types/types';
import {
  DATE_FORMAT,
  WEEKDAYS_SHORT,
  addDays,
  daysBetween,
  fmtShort,
  iso,
  weekdayOf,
  type Dayjs,
} from '../../utils/dates';
import { TRACK_OPTIONS } from '../../utils/tracks';
import css from './Vacations.module.css';
import { pickOnEnter } from '../../utils/forms';

interface Group {
  tracks: Track[];
  days: string[];
}
/** A holiday changes the regular rounds: here the lead says which group is home on which days. */
export const HolidayVacations = observer(({ team }: { team: Team }) => {
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>(null);
  const [groups, setGroups] = useState<Group[]>([{ tracks: [], days: [] }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const days = range ? daysBetween(iso(range[0]), iso(range[1])) : [];
  const change = (i: number, patch: Partial<Group>) =>
    setGroups(groups.map((g, n) => (n === i ? { ...g, ...patch } : g)));
  const send = async () => {
    const full = groups.filter((g) => g.tracks.length && g.days.length);
    if (!range || !full.length) {
      setError('בחרו תאריכים, ולפחות קבוצה אחת עם ימי חופשה.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const r = await api.post<{ written: number; people: number }>(`/teams/${team.id}/holiday-vacations`, {
        from: days[0],
        to: days.at(-1),
        groups: full.map((g) => {
          const sorted = [...g.days].sort();
          return { tracks: g.tracks, days: sorted, leaveDays: sorted.filter((d) => !sorted.includes(addDays(d, -1))) };
        }),
      });
      notify.success(
        r.people ? `נכתבו ${r.written} ימי חופשה ל-${r.people} עובדים` : 'אין בצוות עובדים במסלולים שנבחרו',
      );
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
      dataStore.invalidate('assignments');
    }
  };
  return (
    <form
      className={css.form}
      onKeyDown={pickOnEnter}
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <p className={css.hint}>
        בתקופת החג מסלול החופשות הרגיל של הקבוצות שתבחרו מוחלף בימים שתסמנו. היום הראשון בכל רצף נרשם כיום יציאה.
      </p>
      <div className={css.field}>
        <label htmlFor="holiday-range">תקופת החג</label>
        <DatePicker.RangePicker
          id="holiday-range"
          value={range}
          format={DATE_FORMAT}
          placeholder={['מתאריך', 'עד תאריך']}
          onChange={(v) => {
            setRange(v as [Dayjs, Dayjs] | null);
            setGroups(groups.map((g) => ({ ...g, days: [] })));
          }}
        />
      </div>
      {days.length > 60 && (
        <p className={css.error} role="alert">
          אפשר לבחור עד 60 ימים.
        </p>
      )}
      {days.length > 0 &&
        days.length <= 60 &&
        groups.map((g, i) => (
          <fieldset key={i} className={css.card}>
            <legend>קבוצה {i + 1}</legend>
            <div className={css.field}>
              <label htmlFor={`tracks-${i}`}>מסלולים</label>
              <Select
                id={`tracks-${i}`}
                mode="multiple"
                value={g.tracks}
                options={TRACK_OPTIONS.filter((t) => !groups.some((x, n) => n !== i && x.tracks.includes(t.value)))}
                placeholder="אילו מסלולים יוצאים יחד"
                onChange={(v) => change(i, { tracks: v })}
              />
            </div>
            <Checkbox.Group
              aria-label="ימי חופשה"
              value={g.days}
              onChange={(v) => change(i, { days: v as string[] })}
              options={days.map((d) => ({ value: d, label: `${WEEKDAYS_SHORT[weekdayOf(d)]} ${fmtShort(d)}` }))}
            />
            {groups.length > 1 && (
              <div>
                <Button
                  type="text"
                  icon={<DeleteOutlined aria-hidden="true" />}
                  onClick={() => setGroups(groups.filter((_, n) => n !== i))}
                >
                  הסרת הקבוצה
                </Button>
              </div>
            )}
          </fieldset>
        ))}
      <div className={css.buttons}>
        <Button
          icon={<PlusOutlined aria-hidden="true" />}
          disabled={!days.length}
          onClick={() => setGroups([...groups, { tracks: [], days: [] }])}
        >
          קבוצה נוספת
        </Button>
      </div>
      {error && (
        <p className={css.error} role="alert">
          {error}
        </p>
      )}
      <div>
        <Button type="primary" htmlType="submit" loading={busy}>
          כתיבת החופשות ללוח
        </Button>
      </div>
    </form>
  );
});
