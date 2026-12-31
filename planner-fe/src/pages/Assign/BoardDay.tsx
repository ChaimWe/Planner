import { useDroppable } from '@dnd-kit/core';
import { Tooltip } from 'antd';
import { observer } from 'mobx-react';
import { hereClass } from '../../components/ShiftCard/ShiftCard';
import { useLater } from '../../hooks/useLater';
import { useSelected } from '../../hooks/useSame';
import { ui } from '../../stores/ui.store';
import type { Assignment, Kind, Member } from '../../types/types';
import { WEEKDAYS, fmtDay, fmtShort, specialDate, today, weekdayOf } from '../../utils/dates';
import { KIND_NAMES, KIND_ONE, isAvailable, slotsOf } from '../../utils/roster';
import css from './Assign.module.css';
import { BoardCard, type Drop, type Known } from './BoardCard';
import { pick } from './pick';

interface Props {
  date: string;
  kind: Kind;
  /** What is written on this day only: a change on another day does not draw this one again. */ assignments: Assignment[];
  members: Member[];
  known: Known;
  team: string;
  editable: boolean;
  drop: Drop;
  /** Outside the screen when the board opens: its cards are drawn a moment after the week that is seen. */ later: boolean;
}
/** One day of the board: its cards, and how many people have no shift. */
export const BoardDay = observer(({ date, kind, assignments, members, known, team, editable, drop, later }: Props) => {
  const full = useLater(later);
  const { setNodeRef, isOver, active } = useDroppable({ id: `day-${date}`, data: { date }, disabled: !editable });
  const slots = (full ? slotsOf(date, known.shifts, assignments) : []).filter(
    (s) => s.shift.kind === kind && (!ui.people.length || ui.people.some((p) => s.people.includes(p))),
  );
  const holding = ui.heldType === 'shift';
  const shiftOver = isOver && active?.data.current?.type === 'shift';
  // Who is at work today and was not put on any shift. A person on leave is not counted as free.
  const present = members.filter((m) => isAvailable(m, date) && m.role !== 'teamLead').map((m) => m.person.id);
  const busy = new Set(
    assignments.flatMap((a) => {
      const s = known.shifts.find((x) => x.id === a.shift);
      return s && s.kind !== 'chore' ? a.people : [];
    }),
  );
  const free = present.filter((p) => !busy.has(p));
  const special = specialDate(date);
  const chosen = useSelected(date);
  const title = (
    <>
      <span>יום {WEEKDAYS[weekdayOf(date)]}</span>
      <span className="num">{fmtShort(date)}</span>
    </>
  );
  return (
    <section
      ref={setNodeRef}
      className={`${css.day} ${shiftOver || chosen ? css.over : ''} ${date === today() ? css.isToday : ''}`}
      aria-label={fmtDay(date)}
      data-date={date}
    >
      <header className={css.dayHead} data-tour="assign-day-header">
        {editable ? (
          <button
            type="button"
            className={css.dayTitle}
            aria-pressed={chosen}
            aria-label={`בחירת ${fmtDay(date)}`}
            title={`בחירת היום, כדי להוסיף ${KIND_ONE[kind]} לכמה ימים יחד`}
            onClick={() => pick(date)}
          >
            {title}
          </button>
        ) : (
          <div className={css.dayTitle}>{title}</div>
        )}
        {special && (
          <span className={css.special} title={special}>
            {special}
          </span>
        )}
      </header>
      <div className={css.column}>
        {holding && editable && (
          <button type="button" className={`${hereClass} ${css.dayHere}`} onClick={() => drop(ui.held!, { date })}>
            הוספה ליום הזה
          </button>
        )}
        <div className={css.cards}>
          {slots.map((s) => (
            <BoardCard
              key={s.key}
              shift={s.shift}
              date={date}
              assignment={s.assignment}
              people={s.people}
              sameDay={assignments}
              known={known}
              team={team}
              editable={editable}
              drop={drop}
            />
          ))}
          {full && !slots.length && <p className={css.nobody}>אין {KIND_NAMES[kind]} ביום הזה</p>}
        </div>
        {kind === 'shift' && (
          <Tooltip
            title={free.length ? free.map((id) => known.people.find((p) => p.id === id)?.name).join(', ') : undefined}
          >
            <div
              className={css.free}
              tabIndex={free.length ? 0 : undefined}
              role="group"
              aria-label={`${free.length} ללא משמרת`}
            >
              <span className="num">{free.length}</span>
              <span>ללא משמרת</span>
            </div>
          </Tooltip>
        )}
      </div>
    </section>
  );
});
