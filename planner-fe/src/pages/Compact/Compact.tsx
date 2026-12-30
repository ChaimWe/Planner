import { observer } from 'mobx-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Empty } from '../../components/common/Empty';
import { Panel } from '../../components/common/Panel';
import { Ready } from '../../components/common/Ready';
import { TaskPanel } from '../../components/TaskPanel/TaskPanel';
import { useRoster, useTeams } from '../../hooks/useTeams';
import { session } from '../../stores/session.store';
import { fmtDay, today } from '../../utils/dates';
import { byOrder } from '../../utils/roster';
import css from './Compact.module.css';

/** A small window for the desktop program: my shifts of today and their tasks. */
export const Compact = observer(() => {
  const [day, setDay] = useState(today());
  // At midnight the page moves to the new day by itself.
  useEffect(() => {
    const t = setInterval(() => setDay(today()), 30_000);
    return () => clearInterval(t);
  }, []);
  const { teams, ...state } = useTeams();
  const me = session.me!;
  const roster = useRoster(
    day,
    day,
    teams.map((t) => t.id),
  );
  useEffect(() => {
    document.title = 'המשימות שלי להיום - Planner';
  }, []);
  return (
    <main className={css.compact}>
      <header className={css.compactHead}>
        <img src="/planner-logo.png" alt="" width={40} height={40} />
        <div>
          <h1>שלום {me.name.split(' ')[0]}</h1>
          <p className={css.muted}>{fmtDay(day)}</p>
        </div>
        <Link to="/">ללוח המלא</Link>
      </header>
      <Ready of={[state, roster]}>
        {() => {
          const rows = (roster.data?.assignments ?? [])
            .filter((a) => a.people.includes(me.id))
            .flatMap((a) => {
              const s = roster.data!.shifts.find((x) => x.id === a.shift);
              return s ? [{ a, s }] : [];
            })
            .sort((x, y) => byOrder(x.s, y.s));
          return rows.length ? (
            <>
              {rows.map(({ a, s }) => (
                <Panel key={a.id}>
                  <TaskPanel shift={s} date={day} assignment={a} people={roster.data!.people} />
                </Panel>
              ))}
            </>
          ) : (
            <Empty title="אין משימות כרגע" text="כשתשובצו למשמרת היום, היא תופיע כאן." />
          );
        }}
      </Ready>
    </main>
  );
});
