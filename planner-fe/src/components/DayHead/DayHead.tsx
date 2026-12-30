import { Tooltip } from 'antd';
import { observer } from 'mobx-react';
import { BsChatLeft, BsClipboard } from 'react-icons/bs';
import { ui } from '../../stores/ui.store';
import { WEEKDAYS, fmtDay, specialDate, today, weekdayOf } from '../../utils/dates';
import css from './DayHead.module.css';

export type Look = 'week' | 'table' | 'row' | 'wide' | 'month';
/** 27/12, without the leading zero of the month or the day, as in the original. */
const short = (d: string) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;
const goDay = (d: string) => {
  ui.setDate(d);
  ui.setRange('day');
  ui.setHomeView('calendar');
};

/** The head of a day in every view: its name and date, the special date, all its tasks and its messages. */
export const DayHead = observer(
  ({
    date,
    team,
    count,
    look = 'week',
    bare = false,
    shifts,
  }: {
    date: string;
    team: string;
    count: number;
    look?: Look;
    /** Without tasks and messages, for several teams together. */ bare?: boolean;
    shifts?: number;
  }) => {
    const special = specialDate(date);
    const chat = !bare && (
      <Tooltip title="הודעות">
        <button
          type="button"
          className={css.chat}
          aria-label={`הודעות, ${fmtDay(date)}: ${count}`}
          data-tour="notification-trigger"
          onClick={() => ui.open({ name: 'notes', date, team })}
        >
          <BsChatLeft aria-hidden="true" />
          {count > 0 && (
            <span className={`${css.badge} num`} aria-hidden="true">
              {count}
            </span>
          )}
        </button>
      </Tooltip>
    );
    const tasks = () => ui.open({ name: 'dayTasks', date });
    const mini = !bare && (
      <Tooltip title={shifts === 0 ? undefined : 'כל המשימות'}>
        <button
          type="button"
          className={css.mini}
          disabled={shifts === 0}
          aria-label={`כל המשימות, ${fmtDay(date)}`}
          data-tour="all-tasks-trigger"
          onClick={tasks}
        >
          <BsClipboard aria-hidden="true" />
        </button>
      </Tooltip>
    );
    const day = (
      <button
        type="button"
        className={`${css.date} num`}
        aria-label={`מעבר לתצוגת ${fmtDay(date)}${shifts === undefined ? '' : `, ${shifts} שיבוצים`}`}
        onClick={() => goDay(date)}
      >
        {look === 'month' ? Number(date.slice(8)) : short(date)}
      </button>
    );
    const now = date === today() ? css.today : '';
    if (look === 'month')
      return (
        <div className={`${css.month} ${now}`}>
          {chat}
          {day}
          {mini}
        </div>
      );
    return (
      <div className={`${css.head} ${css[look] ?? ''} ${now}`}>
        <span className={css.weekday}>יום {WEEKDAYS[weekdayOf(date)]}</span>
        {day}
        {(look === 'week' || special) && (
          <span className={css.special} title={special ?? undefined}>
            {special}
          </span>
        )}
        {look === 'row' ? (
          <span className={css.icons}>
            {mini}
            {chat}
          </span>
        ) : (
          <>
            {!bare && look !== 'wide' && (
              <button
                type="button"
                className={css.tasks}
                aria-label={`כל המשימות, ${fmtDay(date)}`}
                data-tour="all-tasks-trigger"
                onClick={tasks}
              >
                <BsClipboard aria-hidden="true" />
                כל המשימות
              </button>
            )}
            {look !== 'wide' && chat}
          </>
        )}
      </div>
    );
  },
);
