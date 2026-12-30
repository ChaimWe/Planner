import { Select } from 'antd';
import { observer } from 'mobx-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { BsChevronLeft, BsChevronRight } from 'react-icons/bs';
import { ui } from '../../stores/ui.store';
import { WEEKDAYS, WEEKDAYS_SHORT, addDays, dayjs, fmtDay, iso, monthGrid, today } from '../../utils/dates';
import css from './MiniCalendar.module.css';

const MONTHS = Array.from({ length: 12 }, (_, m) =>
  new Intl.DateTimeFormat('he', { month: 'long' }).format(new Date(2026, m, 1)),
);
/** The month beside the page. Arrows move between days, Page Up / Page Down between months. */
export const MiniCalendar = observer(() => {
  const [month, setMonth] = useState(ui.date);
  const { date } = ui;
  const table = useRef<HTMLTableElement>(null);
  useEffect(() => setMonth(date), [date]);
  // Always six weeks, so that nothing under the calendar moves from month to month.
  const grid = monthGrid(month);
  const days = Array.from({ length: 42 }, (_, i) => addDays(grid[0], i));
  const at = dayjs(month);
  const go = (y: number, m: number) => setMonth(iso(dayjs(new Date(y, m, 1))));
  const move = (n: number) => setMonth(iso(dayjs(month).startOf('month').add(n, 'month')));
  const onKey = (e: KeyboardEvent, date: string) => {
    const step = { ArrowRight: -1, ArrowLeft: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    const to = step
      ? addDays(date, step)
      : e.key === 'PageUp'
        ? iso(dayjs(date).subtract(1, 'month'))
        : e.key === 'PageDown'
          ? iso(dayjs(date).add(1, 'month'))
          : null;
    if (!to) return;
    e.preventDefault();
    ui.setDate(to);
    requestAnimationFrame(() => table.current?.querySelector<HTMLElement>(`[data-date="${to}"]`)?.focus());
  };
  return (
    <div className={css.box} data-tour="date-picker">
      <div className={css.head}>
        <button type="button" className={css.arrow} aria-label="חודש קודם" onClick={() => move(-1)}>
          <BsChevronRight aria-hidden="true" />
        </button>
        <div className={css.names}>
          <Select
            size="small"
            variant="borderless"
            suffixIcon={null}
            aria-label="חודש"
            popupMatchSelectWidth={110}
            value={at.month()}
            onChange={(m) => go(at.year(), m)}
            options={MONTHS.map((label, value) => ({ value, label }))}
          />
          <Select
            size="small"
            variant="borderless"
            suffixIcon={null}
            aria-label="שנה"
            popupMatchSelectWidth={90}
            value={at.year()}
            onChange={(y) => go(y, at.month())}
            options={Array.from({ length: 11 }, (_, n) => ({
              value: at.year() - 5 + n,
              label: String(at.year() - 5 + n),
            }))}
          />
        </div>
        <button type="button" className={css.arrow} aria-label="חודש הבא" onClick={() => move(1)}>
          <BsChevronLeft aria-hidden="true" />
        </button>
      </div>
      <table className={css.grid} ref={table}>
        <thead>
          <tr>
            {WEEKDAYS_SHORT.map((d, i) => (
              <th key={d} scope="col">
                <abbr title={WEEKDAYS[i]}>{d}</abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: days.length / 7 }, (_, w) => (
            <tr key={days[w * 7]}>
              {days.slice(w * 7, w * 7 + 7).map((d) => (
                <td key={d}>
                  <button
                    type="button"
                    data-date={d}
                    tabIndex={d === ui.date || (!days.includes(ui.date) && d === days[7]) ? 0 : -1}
                    aria-label={fmtDay(d)}
                    aria-pressed={d === ui.date}
                    aria-current={d === today() ? 'date' : undefined}
                    className={`${css.day} num ${d.slice(0, 7) !== month.slice(0, 7) ? css.other : ''} ${d === ui.date ? css.chosen : ''} ${d === today() ? css.today : ''}`}
                    onClick={() => ui.setDate(d)}
                    onKeyDown={(e) => onKey(e, d)}
                  >
                    <span>{Number(d.slice(8))}</span>
                  </button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
});
