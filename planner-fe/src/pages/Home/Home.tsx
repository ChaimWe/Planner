import { Button } from 'antd';
import { observer } from 'mobx-react';
import { Suspense, lazy, useEffect } from 'react';
import { Empty } from '../../components/common/Empty';
import { PageHeader } from '../../components/common/PageHeader';
import { RangeNav, goToday } from '../../components/common/RangeNav';
import { Ready } from '../../components/common/Ready';
import { Skeleton } from '../../components/common/Skeleton';
import { DayHead } from '../../components/DayHead/DayHead';
import { Horizon } from '../../components/Horizon/Horizon';
import { RangePicker, ViewPicker, homeView } from '../../components/ViewPicker/ViewPicker';
import { WorkerTable } from '../../components/WorkerTable/WorkerTable';
import { useIsPhone } from '../../hooks/useMedia';
import { useMembers, useRoster, useShifts, useTeams } from '../../hooks/useTeams';
import { calendarAhead } from '../../services/ahead';
import { withQuery } from '../../services/api';
import { useApi } from '../../stores/data.store';
import { session } from '../../stores/session.store';
import { ui } from '../../stores/ui.store';
import type { Note, Shift } from '../../types/types';
import { addDays } from '../../utils/dates';
import { load } from '../../utils/pages';
import { rangeOf } from '../../utils/range';
import { slotsOf } from '../../utils/roster';
import { DayView, MonthView, TimeGrid } from './Calendar';
import css from './Home.module.css';

const DayScreen = lazy(() => load.DayScreen().then((m) => ({ default: m.DayScreen })));

/** What the filter lets through. */
const show = (s: Shift) =>
  ui.shown.includes(s.kind) && !ui.hidden.includes(s.id) && (!ui.onlyOperational || s.operational);

/** The team's calendar: what is written, by day, by row or by person. */
export const Home = observer(() =>
  homeView() === 'teams' ? (
    <Suspense fallback={<Skeleton rows={1} height={560} />}>
      <DayScreen />
    </Suspense>
  ) : (
    <TeamCalendar />
  ),
);

const TeamCalendar = observer(() => {
  const view = homeView();
  const me = session.me!;
  const { team, ...teamState } = useTeams();
  const phone = useIsPhone();
  const r = rangeOf(ui.range, ui.date);
  const days =
    ui.range === 'month' && view !== 'calendar' ? r.days.filter((d) => d.slice(0, 7) === ui.date.slice(0, 7)) : r.days;
  const ids = team ? [team.id] : undefined;
  // One day earlier too: a night shift that began yesterday ends today.
  const from = addDays(days[0], -1);
  const to = days.at(-1)!;
  const roster = useRoster(from, to, ids);
  const shifts = useShifts(ids);
  const members = useMembers(ids);
  const notes = useApi<Note[]>(team ? withQuery('/notes', { from: days[0], to, teams: [team.id] }) : null, 'notes');
  const shown = Boolean(roster.data);
  const teamId = team?.id;
  const { range, date } = ui;
  useEffect(() => (shown && teamId ? calendarAhead(teamId, range, date) : undefined), [shown, teamId, range, date]);
  if (!teamState.loading && !teamState.error && !team)
    return <Empty title="אין לכם עדיין צוות" text="כשראש הצוות יוסיף אתכם, הלוח שלו יופיע כאן." />;

  const personFilter = ui.onlyMine && me.role === 'readonly' ? [me.id] : ui.people;
  const body = () => {
    const all = [...shifts.data!, ...roster.data!.shifts.filter((s) => !shifts.data!.some((x) => x.id === s.id))];
    const slots = [from, ...days]
      .flatMap((d) => slotsOf(d, all, roster.data!.assignments))
      .filter(
        (s) =>
          show(s.shift) && s.people.length && (!personFilter.length || personFilter.some((p) => s.people.includes(p))),
      );
    const count: Record<string, number> = {};
    for (const n of notes.data ?? []) count[n.date] = (count[n.date] ?? 0) + 1;
    const props = {
      slots,
      people: roster.data!.people,
      notes: count,
      team: team!.id,
    };
    if (view === 'byUser') {
      const list = members.data!.filter(
        (m) =>
          m.active &&
          (!m.onCall || m.activeDates.some((d) => days.includes(d))) &&
          (!personFilter.length || personFilter.includes(m.person.id)),
      );
      return (
        <WorkerTable
          days={days}
          members={list}
          roster={{
            ...roster.data!,
            assignments: roster.data!.assignments.filter((a) => a.date >= days[0]),
          }}
          team={team!}
          kinds={ui.shown}
          show={show}
          dayHead={(d) => <DayHead date={d} team={team!.id} count={count[d] ?? 0} look="table" />}
        />
      );
    }
    if (view === 'horizon' || (phone && ui.range === 'week')) return <Horizon {...props} days={days} />;
    if (ui.range === 'day') return <DayView {...props} date={ui.date} />;
    return ui.range === 'month' ? <MonthView {...props} date={ui.date} /> : <TimeGrid {...props} days={days} />;
  };
  return (
    <>
      <PageHeader title="לוח המשמרות" subtitle={team?.name} tools />
      <div className={css.bar}>
        <ViewPicker />
        <RangePicker />
        {me.role === 'readonly' && (
          <button
            type="button"
            className={css.mine}
            data-tour="my-shifts-filter"
            aria-pressed={ui.onlyMine}
            onClick={() => ui.setOnlyMine(!ui.onlyMine)}
          >
            רק המשמרות שלי
          </button>
        )}
        <div className="nav-narrow">
          <RangeNav
            label={r.label}
            unit={r.unit}
            onPrevious={() => r.move(-1)}
            onNext={() => r.move(1)}
            onToday={goToday}
          />
        </div>
      </div>
      {personFilter.length > 0 && (
        <p className={css.special} role="status">
          מוצגות רק המשמרות{' '}
          {personFilter.length === 1
            ? ui.onlyMine
              ? 'שלכם'
              : `של ${members.data?.find((m) => m.person.id === personFilter[0])?.person.name ?? ''}`
            : `של ${personFilter.length} אנשים`}
          .{' '}
          <Button
            type="link"
            onClick={() => {
              ui.setPeople([]);
              ui.setOnlyMine(false);
            }}
          >
            הצגת כולם
          </Button>
        </p>
      )}
      <Ready of={[teamState, roster, shifts, members]} skeleton={<Skeleton rows={1} height={560} />}>
        {body}
      </Ready>
    </>
  );
});
