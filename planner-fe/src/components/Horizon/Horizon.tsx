import { observer } from 'mobx-react';
import { ui } from '../../stores/ui.store';
import type { PersonLite } from '../../types/types';
import { fmtDay } from '../../utils/dates';
import { nameOf, type Slot } from '../../utils/roster';
import { DayHead } from '../DayHead/DayHead';
import { ShiftCard } from '../ShiftCard/ShiftCard';
import css from './Horizon.module.css';

interface Props {
  days: string[];
  slots: Slot[];
  people: PersonLite[];
  notes: Record<string, number>;
  team: string;
}
const openTasks = (s: Slot, team: string) => ui.open({ name: 'tasks', shift: s.shift.id, date: s.date, team });
/** One row for every day, with all its shifts beside it. On a phone the week is shown like this too. */
export const Horizon = observer(({ days, slots, people, notes, team }: Props) => (
  <div className={css.horizon}>
    {days.map((d) => {
      const own = slots.filter((s) => s.date === d);
      return (
        <section key={d} className={css.row} aria-label={fmtDay(d)}>
          <div className={css.rowDay}>
            <DayHead date={d} team={team} count={notes[d] ?? 0} look="row" />
          </div>
          <div className={css.slots} tabIndex={own.length > 5 ? 0 : undefined}>
            {own.length ? (
              own.map((s) => (
                <ShiftCard
                  key={s.key}
                  shift={s.shift}
                  date={d}
                  onOpen={() => openTasks(s, team)}
                  people={s.people.map((id) => ({
                    id,
                    name: nameOf(id, people),
                    also:
                      s.shift.kind === 'shift'
                        ? own.filter((o) => o.shift.kind !== 'shift' && o.people.includes(id)).map((o) => o.shift)
                        : [],
                  }))}
                />
              ))
            ) : (
              <p className={css.special}>אין שיבוצים ביום הזה.</p>
            )}
          </div>
        </section>
      );
    })}
  </div>
));
