import { memo, useEffect, useRef } from 'react';
import { useFitNames, type Fit } from '../../hooks/useFitNames';
import { useAction, useSame } from '../../hooks/useSame';
import type { PersonLite } from '../../types/types';
import { shiftVars } from '../../utils/color';
import { WEEKDAYS, dayjs, fmtDay, fmtShort, fmtTimes, today, weekdayOf } from '../../utils/dates';
import { namesOf, layoutDay, type Slot } from '../../utils/roster';
import css from './DayScreen.module.css';

const HOURS = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`);
/** The name of the shift alone, when the title carries the names of the teams too. */
const shortOf = ({ shift }: Slot) => (shift as Slot['shift'] & { short?: string }).short ?? shift.title;
const WAYS: Fit[] = ['wrap', 'small', 'line', 'up', 'upSmall'];
const waysOf = () => WAYS;
interface Props {
  days: string[];
  slots: Slot[];
  people: PersonLite[];
  onPick: (s: Slot) => void;
}
/** One week of several teams: big day numbers on top, the hours on the right, and the names inside every shift. Opens on seven in the morning, so that the name of a morning shift is seen. */
const Grid = memo(({ days, slots, people, onPick }: Props) => {
  const box = useRef<HTMLDivElement>(null);
  const body = useFitNames<HTMLDivElement>(waysOf);
  const first = days[0];
  useEffect(() => {
    if (box.current && body.current) box.current.scrollTop = (body.current.offsetHeight * 7) / 24;
  }, [first, body]);
  return (
    <div className={css.week} ref={box} tabIndex={0} role="region" aria-label="לוח שעות">
      <div className={css.weekHead}>
        <span />
        {days.map((d) => (
          <div key={d} aria-hidden="true" className={d === today() ? css.today : undefined}>
            {WEEKDAYS[weekdayOf(d)]}
            <b className="num">{dayjs(d).date()}</b>
          </div>
        ))}
      </div>
      <div className={css.weekBody} ref={body}>
        <div className={css.hours} aria-hidden="true">
          {HOURS.map((h) => (
            <span key={h} className="num">
              {h}
            </span>
          ))}
        </div>
        {days.map((d) => (
          <section key={d} className={css.column} aria-label={fmtDay(d)}>
            {layoutDay(d, slots).map((b) => (
              <button
                key={`${b.item.key}${b.continues}`}
                type="button"
                className={css.event}
                data-room={b.room}
                onClick={() => onPick(b.item)}
                title={`${b.item.shift.title}, ${fmtTimes(b.item.shift)}`}
                aria-label={`${b.item.shift.title}, ${fmtTimes(b.item.shift)}, ${fmtShort(b.item.date)}. ${b.item.people.length ? namesOf(b.item, people) : 'אין שיבוצים'}${b.continues === 'previous' ? ' (המשך מהלילה)' : ''}`}
                style={{
                  ...shiftVars(b.item.shift.color),
                  top: `${(b.from / 1440) * 100}%`,
                  height: `${((b.to - b.from) / 1440) * 100}%`,
                  right: `${(b.column / b.columns) * 96}%`,
                  width: `${96 / b.columns}%`,
                }}
              >
                <span className="num">{fmtTimes(b.item.shift)}</span>
                <strong>
                  {shortOf(b.item)}
                  <span data-extra>{b.item.shift.title.slice(shortOf(b.item).length)}</span>
                </strong>
                {b.item.people.map((id) => (
                  <span key={id}>{namesOf({ ...b.item, people: [id] }, people)}</span>
                ))}
              </button>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
});
/** The page around the grid is drawn again whenever something else on it is read; the grid only when the week itself changed. */
export const WeekGrid = ({ days, slots, people, onPick }: Props) => (
  <Grid days={useSame(days)} slots={useSame(slots)} people={useSame(people)} onPick={useAction(onPick)} />
);
