import { observer } from 'mobx-react';
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { DayHead } from '../../components/DayHead/DayHead';
import { NotesPanel } from '../../components/NotesPanel/NotesPanel';
import { TaskPanel } from '../../components/TaskPanel/TaskPanel';
import { useFitNames, type Fit } from '../../hooks/useFitNames';
import { useIsPhone } from '../../hooks/useMedia';
import { ui } from '../../stores/ui.store';
import type { PersonLite } from '../../types/types';
import { shiftVars } from '../../utils/color';
import { WEEKDAYS, WEEKDAYS_SHORT, fmtDay, fmtShort, fmtTimes, monthGrid, today } from '../../utils/dates';
import { layoutDay, namesOf, nearest, type Slot } from '../../utils/roster';
import css from './Home.module.css';

export interface CalendarProps {
  slots: Slot[];
  people: PersonLite[];
  notes: Record<string, number>;
  team: string;
}
const label = (s: Slot, people: PersonLite[]) =>
  `${s.shift.title}, ${fmtTimes(s.shift)}, ${fmtShort(s.date)}. ${s.people.length ? namesOf(s, people) : 'אין שיבוצים'}`;
const openTasks = (s: Slot, team: string) => ui.open({ name: 'tasks', shift: s.shift.id, date: s.date, team });

// With three shifts or more side by side the name stands on its side, as in the original. Another way is taken only when the name would be cut.
const waysOf = (b: HTMLElement): Fit[] =>
  b.dataset.many ? ['up', 'wrap', 'small', 'upSmall'] : ['line', 'wrap', 'small', 'up', 'upSmall'];
/** The 24 hours of one day. The hours are written on the right, the shifts stand from the left, side by side where they meet. */
const Hours = observer(
  ({
    date,
    slots,
    people,
    onPick,
    alone = false,
  }: {
    date: string;
    slots: Slot[];
    people: PersonLite[];
    onPick: (s: Slot) => void;
    alone?: boolean;
  }) => {
    const box = useFitNames<HTMLDivElement>(waysOf);
    return (
      <div className={css.hours} ref={box}>
        {Array.from({ length: 12 }, (_, i) => (
          <span
            key={i}
            className={`${css.label2} num`}
            aria-hidden="true"
            style={{ top: `${(i / 12) * 100}%`, height: `${100 / 12}%` }}
          >
            {String(i * 2).padStart(2, '0')}:00
          </span>
        ))}
        {layoutDay(date, slots).map((b) => {
          const width = 92 / b.columns;
          return (
            <button
              key={`${b.item.key}${b.continues}`}
              type="button"
              data-tour="tour-shift-event"
              aria-label={`${label(b.item, people)}${b.continues === 'previous' ? ' (המשך מהלילה)' : ''}`}
              onClick={() => onPick(b.item)}
              className={css.event}
              data-key={b.item.key}
              data-room={b.room}
              data-many={(width < 30 && !alone) || undefined}
              style={{
                ...shiftVars(b.item.shift.color),
                top: `${(b.from / 1440) * 100}%`,
                height: `${((b.to - b.from) / 1440) * 100}%`,
                left: `${b.column * (width + 0.5)}%`,
                width: `${width}%`,
              }}
            >
              <strong>{b.item.shift.title}</strong>
              <span className={`${css.time} num`}>{fmtTimes(b.item.shift)}</span>
              <span className={css.users}>{namesOf(b.item, people)}</span>
            </button>
          );
        })}
      </div>
    );
  },
);

/** A night shift is drawn in two days. Both halves open together, straight in the page: drawing the week again for every move of the mouse is slow. */
const openBoth = (e: PointerEvent<HTMLElement>) => {
  const key = (e.target as HTMLElement).closest<HTMLElement>('[data-key]')?.dataset.key;
  for (const b of e.currentTarget.querySelectorAll<HTMLElement>('[data-key]'))
    b.toggleAttribute('data-over', e.type !== 'pointerleave' && e.pointerType !== 'touch' && b.dataset.key === key);
};
/** A white card for every day, with all its hours. A shift past midnight continues on the next day. */
export const TimeGrid = observer(
  ({ days, slots, people, notes, team, onPick }: CalendarProps & { days: string[]; onPick?: (s: Slot) => void }) => {
    const box = useRef<HTMLDivElement>(null);
    // A day with many shifts at the same hour gets a wider card, so that every one can still be pressed.
    const lanes = Math.max(1, ...days.flatMap((d) => layoutDay(d, slots)).map((b) => b.columns));
    const first = days[0];
    // Where the week is wider than its box, today is the first day seen.
    useLayoutEffect(() => {
      box.current?.querySelector<HTMLElement>('[data-today]')?.scrollIntoView({ block: 'nearest', inline: 'start' });
    }, [first, lanes]);
    return (
      <div
        className={css.week}
        ref={box}
        tabIndex={0}
        role="region"
        aria-label="לוח שעות"
        onPointerOver={openBoth}
        onPointerLeave={openBoth}
        style={{ '--day-min': `${Math.max(100, lanes * 28)}px` } as React.CSSProperties}
      >
        {days.map((d) => (
          <section key={d} className={css.day} aria-label={fmtDay(d)} data-today={d === today() || undefined}>
            <DayHead date={d} team={team} count={notes[d] ?? 0} bare={Boolean(onPick)} />
            <Hours date={d} slots={slots} people={people} onPick={onPick ?? ((s) => openTasks(s, team))} />
          </section>
        ))}
      </div>
    );
  },
);

export const DayView = observer(({ date, slots, people, notes, team }: CalendarProps & { date: string }) => {
  const mine = slots.filter((s) => s.date === date);
  const [picked, setPicked] = useState<string | null>(null);
  // Opens on the shift that is on now, or on the nearest one.
  const chosen = slots.find((s) => s.key === picked) ?? nearest(mine);
  return (
    <div className={css.dayView} data-tour="day-view">
      <div className={css.side} style={chosen && shiftVars(chosen.shift.color)}>
        <NotesPanel team={team} date={date} />
        <div>
          {chosen ? (
            <TaskPanel
              key={chosen.key}
              shift={chosen.shift}
              date={chosen.date}
              assignment={chosen.assignment ?? undefined}
              people={people}
            />
          ) : (
            <p className={css.hint}>לחץ על משמרת כדי לראות משימות!</p>
          )}
        </div>
      </div>
      <section className={css.day} aria-label={fmtDay(date)}>
        <DayHead date={date} team={team} count={notes[date] ?? 0} look="wide" />
        <Hours date={date} slots={slots} people={people} onPick={(s) => setPicked(s.key)} alone />
      </section>
    </div>
  );
});

export const MonthView = observer(({ date, slots, people, notes, team }: CalendarProps & { date: string }) => {
  const phone = useIsPhone();
  const grid = monthGrid(date);
  // As many rows as the screen has room for, so the whole month is seen without scrolling.
  const [tall, setTall] = useState(window.innerHeight);
  useEffect(() => {
    const on = () => setTall(window.innerHeight);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  const weeks = grid.length / 7;
  const room = Math.floor(((tall - 98 - weeks * 12) / weeks - 37) / 30);
  return (
    <div className={css.month} data-tour="month-view">
      {(phone ? WEEKDAYS_SHORT : WEEKDAYS.map((d) => `יום ${d}`)).map((d) => (
        <div key={d} className={css.monthHead}>
          {d}
        </div>
      ))}
      {grid.map((d) => {
        const own = slots.filter((s) => s.date === d);
        const show = phone ? 0 : own.length <= room ? own.length : Math.max(1, room - 1);
        const goDay = () => {
          ui.setDate(d);
          ui.setRange('day');
        };
        return (
          <section
            key={d}
            aria-label={fmtDay(d)}
            className={`${css.cell} ${d.slice(0, 7) === date.slice(0, 7) ? '' : css.out} ${d === today() ? css.cellToday : ''}`}
          >
            <DayHead date={d} team={team} count={notes[d] ?? 0} look="month" bare={phone} shifts={own.length} />
            {phone ? (
              <span className={css.dots} aria-hidden="true">
                {own.slice(0, 5).map((s) => (
                  <span key={s.key} className={css.dot} style={shiftVars(s.shift.color)} />
                ))}
              </span>
            ) : (
              own.slice(0, show).map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={css.item}
                  style={shiftVars(s.shift.color)}
                  title={namesOf(s, people)}
                  aria-label={label(s, people)}
                  onClick={() => openTasks(s, team)}
                >
                  <span>{s.shift.title}</span>
                  <small className="num">{s.shift.fullDay ? '' : s.shift.startTime}</small>
                </button>
              ))
            )}
            {own.length > show && !phone && (
              <button
                type="button"
                className={css.more}
                onClick={goDay}
                aria-label={`עוד ${own.length - show} ביום ${fmtDay(d)}`}
              >
                עוד {own.length - show}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
});
