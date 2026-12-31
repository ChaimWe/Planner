import { LeftOutlined, PlusOutlined, RightOutlined, StarFilled, TeamOutlined } from '@ant-design/icons';
import { Button, Segmented, Tabs } from 'antd';
import { observer } from 'mobx-react';
import { useState } from 'react';
import { Empty } from '../../components/common/Empty';
import { PageHeader } from '../../components/common/PageHeader';
import { RangeNav, goToday } from '../../components/common/RangeNav';
import { Ready } from '../../components/common/Ready';
import { OnCallReport } from '../../components/OnCallReport/OnCallReport';
import { TableEditor, deleteTable, restoreTable, teamNames } from '../../components/TableEditor/TableEditor';
import { useMembers, useRoster, useShifts, useTeams } from '../../hooks/useTeams';
import { useIsPhone } from '../../hooks/useMedia';
import { notifyUndo } from '../../services/undo';
import { useApi } from '../../stores/data.store';
import { session } from '../../stores/session.store';
import { ui } from '../../stores/ui.store';
import type { Kind, TableView } from '../../types/types';
import { shiftVars } from '../../utils/color';
import { addDays, daysFrom, fmtDay, fmtRange, fmtTimes, weekStart } from '../../utils/dates';
import { isLead } from '../../utils/permissions';
import { KEY_SHIFT, KEY_SHIFTS, byOrder, namesOf, recurs, slotsOf, type Slot } from '../../utils/roster';
import { Horizon } from '../../components/Horizon/Horizon';
import { ViewPicker } from '../../components/ViewPicker/ViewPicker';
import { WeekGrid } from './WeekGrid';
import css from './DayScreen.module.css';

/** Several teams at a glance: chosen shifts as a week, and everything that happens on the chosen day. */
export const DayScreen = observer(() => {
  const { teams, ...teamState } = useTeams();
  const phone = useIsPhone();
  const ids = ui.teamIds.filter((id) => teams.some((t) => t.id === id));
  const chosen = ids.length ? teams.filter((t) => ids.includes(t.id)) : teams;
  const every = chosen.map((t) => t.id);
  const from = weekStart(ui.date);
  const days = daysFrom(from, 7);
  const tables = useApi<TableView[]>('/tables?view=screen', 'tables');
  const [at, setAt] = useState(0);
  const [part, setPart] = useState<'week' | 'day'>('week');
  const [edit, setEdit] = useState<{ table?: TableView } | null>(null);
  const list = tables.data ?? [];
  const table = list[Math.min(at, list.length - 1)];
  // The tables may name teams outside the filter: their week is read by itself.
  const weekTeams = table ? table.teams.filter((id) => teams.some((t) => t.id === id)) : [];
  const week = useRoster(addDays(from, -1), days[6], weekTeams);
  const weekShifts = useShifts(weekTeams);
  // The day reads every team, which is much more than the week: only after the week is on screen.
  const weekReady = tables.data && (!weekTeams.length || (week.data && weekShifts.data));
  const dayTeams = part === 'day' || weekReady ? every : undefined;
  const day = useRoster(ui.date, ui.date, dayTeams);
  const shifts = useShifts(dayTeams);
  const members = useMembers(dayTeams);
  const nameOf = (teamsOf: string[]) =>
    teamsOf
      .map((id) => teams.find((t) => t.id === id)?.name)
      .filter(Boolean)
      .join(', ');

  const tablePart = () => {
    if (!table)
      return (
        <Empty
          title="אין עדיין לוח משולב"
          text="לוח משולב מראה משמרות שבחרתם מכמה צוותים, יחד על שבוע אחד. למשל: מי בלילה בכל הצוותים של המחלקה."
        />
      );
    const wanted = table.groups.flatMap((g) => g.shifts);
    const all = [
      ...(weekShifts.data ?? []),
      ...(week.data?.shifts ?? []).filter((s) => !weekShifts.data?.some((x) => x.id === s.id)),
    ]
      .filter(
        (s) => (wanted.length ? wanted.includes(s.id) : s.kind === 'shift') && (!ui.onlyOperational || s.operational),
      )
      .map((s) => ({ ...s, short: s.title, title: `${s.title} - ${teamNames(s, teams)}` }));
    const slots = [addDays(from, -1), ...days].flatMap((d) => slotsOf(d, all, week.data?.assignments ?? []));
    const p = { slots, people: week.data?.people ?? [], notes: {}, team: table.teams[0] };
    return (
      <section className={css.section} aria-label={`לוח משולב: ${table.name}`}>
        <div className={css.head}>
          <h2>
            {table.name}: <span>{nameOf(table.teams)}</span>
          </h2>
          {list.length > 1 && (
            <div className={css.tools}>
              <Button
                type="text"
                icon={<RightOutlined aria-hidden="true" />}
                aria-label="הלוח הקודם"
                onClick={() => setAt((at + list.length - 1) % list.length)}
              />
              <span className="num" aria-live="polite">
                {Math.min(at, list.length - 1) + 1} מתוך {list.length}
              </span>
              <Button
                type="text"
                icon={<LeftOutlined aria-hidden="true" />}
                aria-label="הלוח הבא"
                onClick={() => setAt((at + 1) % list.length)}
              />
            </div>
          )}
        </div>
        <Ready of={weekTeams.length ? [week, weekShifts] : []}>
          {() =>
            phone ? (
              <Horizon {...p} days={days} />
            ) : (
              <WeekGrid
                slots={slots}
                people={p.people}
                days={days}
                onPick={(s) =>
                  ui.open({
                    name: 'tasks',
                    shift: s.shift.id,
                    date: s.date,
                    team: s.shift.teams.find((t) => teams.some((x) => x.id === t)),
                  })
                }
              />
            )
          }
        </Ready>
        {table.mayChange && (
          <div className={css.tools}>
            <Button onClick={() => setEdit({ table })}>עריכת הלוח</Button>
            <Button
              className={css.black}
              onClick={async () => {
                if (await deleteTable(table)) {
                  setAt(0);
                  notifyUndo(`${table.name} נמחק`, () => {
                    void restoreTable(table);
                  });
                }
              }}
            >
              מחיקת הלוח
            </Button>
          </div>
        )}
      </section>
    );
  };
  const dayPart = () => {
    const live = shifts.data!;
    const roster = day.data!;
    const all = [...live, ...roster.shifts.filter((s) => !live.some((x) => x.id === s.id))].sort(byOrder);
    // The assignments may belong to a team that shares the shift: shown only for the chosen teams.
    const slots = slotsOf(ui.date, all, roster.assignments).filter((s) => s.people.length || recurs(s.shift, ui.date));
    const card = (s: Slot) => (
      <button
        key={s.key}
        type="button"
        className={css.card}
        style={shiftVars(s.shift.color)}
        onClick={() =>
          ui.open({
            name: 'tasks',
            shift: s.shift.id,
            date: s.date,
            team: s.shift.teams.find((t) => every.includes(t)),
          })
        }
      >
        <span className={css.titleRow}>
          <strong>{s.shift.title}</strong>
          {s.shift.operational && <StarFilled role="img" aria-label={KEY_SHIFT} />}
        </span>
        <span className={css.muted}>
          {nameOf(s.shift.teams)}, <span className="num">{fmtTimes(s.shift)}</span>
        </span>
        {s.people.length ? <span>{namesOf(s, roster.people)}</span> : <span className={css.none}>אין שיבוצים</span>}
      </button>
    );
    const tab = (key: string, title: string, items: Slot[], none: string) => ({
      key,
      label: `${title} (${items.length})`,
      children: items.length ? <div className={css.grid}>{items.map(card)}</div> : <p className={css.muted}>{none}</p>,
    });
    const of = (kind: Kind) => slots.filter((s) => s.shift.kind === kind && (kind === 'shift' || s.people.length));
    const call = members.data!.filter((m) => m.onCall && m.active && m.activeDates.includes(ui.date));
    return (
      <Tabs
        items={[
          tab(
            'key',
            KEY_SHIFTS,
            of('shift').filter((s) => s.shift.operational),
            `אין ${KEY_SHIFTS} ביום הזה.`,
          ),
          ...(ui.onlyOperational
            ? []
            : [
                tab(
                  'usual',
                  'משמרות רגילות',
                  of('shift').filter((s) => !s.shift.operational),
                  'אין משמרות רגילות ביום הזה.',
                ),
              ]),
          tab('away', 'בחופשה', of('absence'), 'אף אחד לא בחופשה ביום הזה.'),
          tab('chores', 'מטלות', of('chore'), 'אין מטלות ביום הזה.'),
          {
            key: 'call',
            label: `onCall מזומנים (${call.length})`,
            children: (
              <div className={css.section}>
                {call.length ? (
                  <div className={css.people}>
                    {call.map((m) => (
                      <div key={m.id} className={css.person}>
                        <strong>{m.person.name}</strong>
                        <span className={css.muted}>
                          {nameOf([m.team])}, {m.profession}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className={css.muted}>אף אחד לא מזומן ליום הזה.</p>
                )}
                {isLead(session.me) && (
                  <div>
                    <OnCallReport teams={chosen} />
                  </div>
                )}
              </div>
            ),
          },
        ]}
      />
    );
  };
  if (teamState.data && !teams.length)
    return (
      <Empty
        icon={<TeamOutlined aria-hidden="true" />}
        title="אין צוותים להצגה"
        text="כשיוגדרו לכם צוותים, הם יופיעו כאן."
      />
    );
  const step = part === 'week' ? 7 : 1;
  return (
    <>
      <PageHeader title="כמה צוותים יחד" subtitle={ids.length ? nameOf(ids) : 'כל הצוותים'} tools />
      <Button block className={css.create} icon={<PlusOutlined aria-hidden="true" />} onClick={() => setEdit({})}>
        לוח משולב חדש
      </Button>
      <div className={css.bar}>
        <Segmented<'week' | 'day'>
          aria-label="מה להציג"
          value={part}
          onChange={setPart}
          options={[
            { value: 'week', label: 'לוח שבועי' },
            { value: 'day', label: 'פירוט היום' },
          ]}
        />
        <div className="nav-narrow">
          <RangeNav
            label={part === 'week' ? fmtRange(from, days[6]) : fmtDay(ui.date)}
            unit={part === 'week' ? 'שבוע' : 'יום'}
            onPrevious={() => ui.setDate(addDays(ui.date, -step))}
            onNext={() => ui.setDate(addDays(ui.date, step))}
            onToday={goToday}
          />
        </div>
        <div className="nav-narrow">
          <ViewPicker />
        </div>
      </div>
      {part === 'week' ? (
        <Ready of={[teamState, tables]}>{tablePart}</Ready>
      ) : (
        <Ready of={[teamState, day, shifts, members]}>{dayPart}</Ready>
      )}
      {edit && <TableEditor view="screen" table={edit.table} close={() => setEdit(null)} />}
    </>
  );
});
