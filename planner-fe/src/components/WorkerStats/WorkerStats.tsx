import { observer } from 'mobx-react';
import { useEffect, useState } from 'react';
import { BsCalendarCheck, BsClipboardCheck, BsHourglassSplit, BsStopwatch } from 'react-icons/bs';
import { useRoster, useTeams } from '../../hooks/useTeams';
import { useApi } from '../../stores/data.store';
import { session } from '../../stores/session.store';
import { ui } from '../../stores/ui.store';
import type { Vacation } from '../../types/types';
import { addDays, fmtRange, fmtShort, today } from '../../utils/dates';
import { countdown, momentsOf } from '../../utils/roster';
import { Ready } from '../common/Ready';
import css from './WorkerStats.module.css';

/** The four things a worker comes to check. */
export const WorkerStats = observer(() => {
  const { teams } = useTeams();
  const me = session.me!;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const roster = useRoster(
    addDays(today(), -90),
    addDays(today(), 60),
    teams.length ? teams.map((t) => t.id) : undefined,
  );
  const vacations = useApi<Vacation[]>('/vacations', 'vacations');
  return (
    <section>
      <h2 className="sr-only">המצב שלי</h2>
      <Ready of={[roster, vacations]}>
        {() => {
          const mine = roster
            .data!.assignments.filter((a) => a.people.includes(me.id))
            .flatMap((a) => {
              const shift = roster.data!.shifts.find((s) => s.id === a.shift);
              return shift ? [{ a, shift, ...momentsOf(shift, a.date) }] : [];
            });
          const open = mine
            .flatMap((x) => x.a.tasks)
            .filter((t) => !t.done && (!t.person || t.person === me.id)).length;
          const next = mine
            .filter((x) => x.shift.kind === 'shift' && x.start > now)
            .sort((x, y) => x.start.getTime() - y.start.getTime())[0];
          const away = mine
            .filter((x) => x.shift.kind === 'absence' && x.a.date >= today())
            .sort((x, y) => x.a.date.localeCompare(y.a.date))[0];
          const asked = vacations.data!.filter((v) => v.status === 'pending' && v.person === me.id);
          const approved = vacations
            .data!.filter((v) => v.status === 'approved' && v.person === me.id && v.endDate >= today())
            .sort((x, y) => x.startDate.localeCompare(y.startDate))[0];
          const leave =
            approved && (!away || approved.startDate <= away.a.date)
              ? `${approved.title}, ${fmtRange(approved.startDate, approved.endDate)}`
              : away
                ? `${away.shift.title}, ${fmtShort(away.a.date)}`
                : null;
          const leaveStart = [approved?.startDate, away?.a.date].filter(Boolean).sort()[0];
          return (
            <ul className={`plain-list ${css.grid}`}>
              <li>
                <button
                  type="button"
                  className={css.card}
                  data-tour="user-stat-open-tasks"
                  onClick={() => ui.open({ name: 'openTasks' })}
                >
                  <span>
                    <strong className="num">{open}</strong>
                    <span className={css.label}>משימות פתוחות</span>
                  </span>
                  <BsClipboardCheck aria-hidden="true" />
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className={css.card}
                  data-tour="user-stat-next-shift"
                  disabled={!next}
                  title={next ? `${next.shift.title}, ${countdown(next.start, now)}` : undefined}
                  onClick={() =>
                    next &&
                    ui.open({
                      name: 'tasks',
                      shift: next.shift.id,
                      date: next.a.date,
                      team: next.a.teams.find((t) => teams.some((x) => x.id === t)),
                    })
                  }
                >
                  <span>
                    <strong>
                      {next ? (
                        <>
                          <span className="num">{fmtShort(next.a.date)}</span>{' '}
                          <small>
                            ({next.shift.title}, {countdown(next.start, now)})
                          </small>
                        </>
                      ) : (
                        'אין משמרת'
                      )}
                    </strong>
                    <span className={css.label}>משמרת הבאה</span>
                  </span>
                  <BsCalendarCheck aria-hidden="true" />
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className={css.card}
                  data-tour="user-stat-pending"
                  onClick={() => ui.open({ name: 'vacations', tab: 'history' })}
                >
                  <span>
                    <strong className="num">{asked.length}</strong>
                    <span className={css.label}>בקשות ממתינות</span>
                  </span>
                  <BsStopwatch aria-hidden="true" />
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className={css.card}
                  data-tour="user-stat-next-vacation"
                  title={leave ?? undefined}
                  onClick={() => ui.open({ name: 'vacations', tab: 'history' })}
                >
                  <span>
                    <strong className="num">
                      {leaveStart ? (
                        <>
                          {fmtShort(leaveStart)}
                          {leaveStart > today() && (
                            <small> ({countdown(new Date(`${leaveStart}T00:00:00`), now)})</small>
                          )}
                        </>
                      ) : (
                        'אין חופשה'
                      )}
                    </strong>
                    <span className={css.label}>החופשה הבאה</span>
                  </span>
                  <BsHourglassSplit aria-hidden="true" />
                </button>
              </li>
            </ul>
          );
        }}
      </Ready>
    </section>
  );
});
