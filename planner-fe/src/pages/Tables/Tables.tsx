import { ArrowLeftOutlined, ArrowRightOutlined, PlusOutlined, TableOutlined } from '@ant-design/icons';
import { Button, Radio, Select, Tooltip } from 'antd';
import { Pop } from '../../components/common/Pop';
import { observer } from 'mobx-react';
import { useRef, useState } from 'react';
import { Empty } from '../../components/common/Empty';
import { PageHeader } from '../../components/common/PageHeader';
import { goToday } from '../../components/common/RangeNav';
import { Ready } from '../../components/common/Ready';
import { TableEditor, deleteTable, restoreTable } from '../../components/TableEditor/TableEditor';
import { useMembers, useRoster, useShifts, useTeams } from '../../hooks/useTeams';
import { api, withQuery } from '../../services/api';
import { interTeamTables, type GridTable } from '../../services/excel';
import { notify } from '../../services/notify';
import { applyChanges, type Change } from '../../services/roster.actions';
import { notifyUndo } from '../../services/undo';
import { useApi } from '../../stores/data.store';
import { ui } from '../../stores/ui.store';
import type { Assignment, Member, PersonLite, Roster, Shift, TableView, Team } from '../../types/types';
import { shiftVars } from '../../utils/color';
import {
  WEEKDAYS,
  addDays,
  daysFrom,
  dayjs,
  fmtShort,
  specialDate,
  today,
  weekStart,
  weekdayOf,
} from '../../utils/dates';
import { isAvailable, recurs, staffingOf } from '../../utils/roster';
import { canEdit } from '../../utils/permissions';
import { session } from '../../stores/session.store';
import css from './Tables.module.css';

const DAYS = 14;
type TableData = Roster & { teams: { id: string; name: string }[] };
const Editor = ({
  shift,
  date,
  assignment,
  members,
  people,
  teams,
  known,
}: {
  shift: Shift;
  known: Pick<TableData, 'shifts' | 'assignments'>;
  date: string;
  assignment?: Assignment;
  members: Member[];
  people: PersonLite[];
  teams: Team[];
}) => {
  const own = teams.filter((t) => shift.teams.includes(t.id));
  const [team, setTeam] = useState(own[0]?.id);
  const now = assignment?.people ?? [];
  const list = members.filter((m) => m.team === team && isAvailable(m, date));
  const options = [
    ...list.map((m) => m.person),
    ...people.filter((p) => now.includes(p.id) && !list.some((m) => m.person.id === p.id)),
  ];
  const busyWith = (person: string) =>
    known.assignments
      .filter((a) => a.date === date && a.shift !== shift.id && a.people.includes(person))
      .flatMap((a) => {
        const s = known.shifts.find((x) => x.id === a.shift);
        return s ? [`${s.title} ${s.fullDay ? '' : `${s.startTime}-${s.endTime}`}`.trim()] : [];
      })
      .join(', ');
  const change = (next: string[]) => {
    const c: Change[] = [
      ...next.filter((x) => !now.includes(x)).map((person): Change => ({ op: 'add', shift: shift.id, date, person })),
      ...now
        .filter((x) => !next.includes(x))
        .map((person): Change => ({ op: 'remove', shift: shift.id, date, person })),
    ];
    void applyChanges(c, { shifts: [shift], people: [...options, ...people] });
  };
  return (
    <div className={css.pop}>
      {own.length > 1 && (
        <Radio.Group
          aria-label="צוות"
          value={team}
          onChange={(e) => setTeam(e.target.value)}
          options={own.map((t) => ({ value: t.id, label: t.name }))}
        />
      )}
      <p className={css.muted} role="status">
        {shift.staffing
          ? now.length < shift.staffing
            ? `${now.length ? 'משובץ חלקית' : 'לא משובץ'}: ${now.length} מתוך ${shift.staffing}`
            : `משובץ: ${now.length} מתוך ${shift.staffing}`
          : now.length
            ? `משובצים: ${now.length}`
            : 'לא משובץ'}
      </p>
      <label htmlFor="cell-people">מי במשמרת</label>
      <Select
        id="cell-people"
        mode="multiple"
        autoFocus
        showSearch
        optionFilterProp="label"
        placeholder="חפש משתמש"
        notFoundContent="אין עובד פנוי בשם הזה"
        value={now}
        onChange={change}
        options={options.map((p) => ({ value: p.id, label: p.name, busy: busyWith(p.id) }))}
        optionRender={(o) => (
          <span className={css.option}>
            <span>{o.data.label}</span>
            <small className={o.data.busy ? css.part : css.muted}>{o.data.busy || 'פנוי ביום הזה'}</small>
          </span>
        )}
      />
    </div>
  );
};
const useTableData = (table: TableView | undefined, teams: Team[], from: string) => {
  const ids = table?.teams.filter((id) => teams.some((t) => t.id === id)) ?? [];
  const state = [useRoster(from, addDays(from, DAYS - 1), ids), useShifts(ids), useMembers(ids)] as const;
  return { ids, state };
};
/** Shared shifts of several teams in one table, two weeks at a time. */
export const Tables = observer(() => {
  const { teams, ...teamState } = useTeams();
  const from = weekStart(ui.date);
  const days = daysFrom(from, DAYS);
  const tables = useApi<TableView[]>('/tables?view=grid', 'tables');
  const [id, setId] = useState<string>();
  const [edit, setEdit] = useState<{ table?: TableView } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const shot = useRef<HTMLTableElement>(null);
  const list = tables.data ?? [];
  const table = list.find((t) => t.id === id) ?? list[0];
  const { ids, state } = useTableData(table, teams, from);
  const [roster, shifts, members] = state;
  // The whole table, with the rows of teams the person is not in. Those rows are for reading only.
  const dataUrl = (t: TableView) => withQuery(`/tables/${t.id}/data`, { from, to: days[DAYS - 1] });
  const whole = useApi<TableData>(table ? dataUrl(table) : null, 'tables', 'assignments', 'shifts');
  const names = (s: Shift, d: TableData) =>
    s.teams
      .map((x) => teams.find((t) => t.id === x)?.name ?? d.teams.find((t) => t.id === x)?.name)
      .filter(Boolean)
      .join(', ');

  const toGrid = (t: TableView, d0: TableData): GridTable => ({
    name: t.name,
    groups: t.groups
      .map((g) => ({
        name: g.name,
        rows: g.shifts.flatMap((sid) => {
          const s = d0.shifts.find((x) => x.id === sid);
          return s
            ? [
                {
                  shift: s,
                  team: names(s, d0),
                  names: (d: string) =>
                    (d0.assignments.find((x) => x.shift === sid && x.date === d)?.people ?? [])
                      .map((p) => d0.people.find((y) => y.id === p)?.name ?? '')
                      .join(', '),
                },
              ]
            : [];
        }),
      }))
      .filter((g) => g.rows.length),
  });
  const stamp = `${dayjs(from).format('DD-MM-YYYY')}`;
  const run = async (what: string, work: () => Promise<void>, done: string) => {
    setBusy(what);
    try {
      await work();
      notify.success(done);
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy('');
    }
  };
  const one = () =>
    run(
      'excel',
      async () =>
        interTeamTables(`${table!.name} ${stamp}`, days, [toGrid(table!, await api.get<TableData>(dataUrl(table!)))]),
      'הקובץ ירד למחשב',
    );
  const every = () =>
    run(
      'excel',
      async () =>
        interTeamTables(
          `טבלאות ${stamp}`,
          days,
          await Promise.all(list.map(async (x) => toGrid(x, await api.get<TableData>(dataUrl(x))))),
        ),
      'הקובץ ירד למחשב',
    );
  const picture = () =>
    run(
      'picture',
      async () => {
        const { default: html2canvas } = await import('html2canvas');
        const canvas = await html2canvas(shot.current!, {
          scale: 2,
          backgroundColor: getComputedStyle(document.body).backgroundColor,
          logging: false,
          onclone: (doc) => {
            doc.querySelectorAll<HTMLElement>('#shot th').forEach((e) => {
              e.style.position = 'static';
            });
          },
        });
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = `${table!.name} ${stamp}.png`;
        a.click();
      },
      'התמונה ירדה למחשב',
    );
  const body = () => {
    if (!table)
      return (
        <Empty
          icon={<TableOutlined aria-hidden="true" />}
          title="אין עדיין טבלאות"
          text="טבלה מרכזת משמרות של כמה צוותים, ומאפשרת לשבץ לכולן ממקום אחד."
          action={
            <Button type="primary" icon={<PlusOutlined aria-hidden="true" />} onClick={() => setEdit({})}>
              יצירת טבלה
            </Button>
          }
        />
      );
    const w = whole.data!;
    const mine = (s: Shift) => s.teams.some((x) => ids.includes(x));
    const people = [...(members.data ?? []).map((m) => m.person), ...(roster.data?.people ?? []), ...w.people];
    const all = [...(shifts.data ?? []), ...(roster.data?.shifts ?? []), ...w.shifts];
    // Own rows come from the live roster, where a change is seen at once.
    const find = (s: Shift, d: string) =>
      (mine(s) && roster.data ? roster.data.assignments : w.assignments).find((x) => x.shift === s.id && x.date === d);
    return (
      <div className={css.scroll} tabIndex={0} role="region" aria-label={`טבלה: ${table.name}`}>
        <table className={`${css.table} ${css.shot}`} ref={shot} id="shot">
          <thead>
            <tr>
              <th scope="col" className={css.corner}>
                קיבוץ משמרת
              </th>
              <th scope="col" className={`${css.corner} ${css.second}`}>
                שם משמרת
              </th>
              {days.map((d) => (
                <th key={d} scope="col" className={d === today() ? css.today : undefined}>
                  <span className={`${css.date} num`}>{dayjs(d).format('D/M/YY')}</span>
                  <span className={css.weekday}>{WEEKDAYS[weekdayOf(d)]}</span>
                  {specialDate(d) && <span className={css.special}>{specialDate(d)}</span>}
                </th>
              ))}
            </tr>
          </thead>
          {table.groups.map((g) => {
            const rows = g.shifts.flatMap((sid) => all.find((x) => x.id === sid) ?? []);
            return (
              <tbody key={g.name}>
                {rows.map((s, i) => (
                  <tr key={s.id}>
                    {!i && (
                      <th scope="rowgroup" rowSpan={rows.length} className={css.group}>
                        {g.name}
                      </th>
                    )}
                    <th scope="row" className={css.shift} style={shiftVars(s.color)}>
                      {s.title}/<br />
                      {names(s, w)}
                      {!mine(s) && <span className="sr-only"> (לצפייה)</span>}
                    </th>
                    {days.map((d) => {
                      const a = find(s, d);
                      const can = !s.archivedAt && (s.optional || recurs(s, d));
                      const key = `${s.id}|${d}`;
                      const on = (a?.people ?? []).map((p) => people.find((x) => x.id === p)?.name ?? 'משתמש שנמחק');
                      if (!can && !on.length)
                        return (
                          <td key={d} className={css.off}>
                            <span className={css.none}>לא ניתן לשבץ</span>
                          </td>
                        );
                      const part =
                        on.length > 0 && staffingOf(s, on.length) === 'under'
                          ? `משובץ חלקית, חסרים ${s.staffing - on.length}`
                          : '';
                      const inside = on.map((n, k) => <span key={k}>{n}</span>);
                      if (!mine(s) || !canEdit(session.me))
                        return (
                          <td key={d}>
                            <span className={css.cell} title={part || undefined}>
                              {on.length ? inside : <span className="sr-only">לא משובץ</span>}
                            </span>
                          </td>
                        );
                      return (
                        <td key={d}>
                          <Pop
                            open={open === key}
                            onOpenChange={(v) => setOpen(v ? key : null)}
                            title={`${names(s, w)} - ${s.title}`}
                            content={
                              open === key ? (
                                <Editor
                                  shift={s}
                                  date={d}
                                  assignment={a}
                                  members={members.data!}
                                  people={people}
                                  teams={teams}
                                  known={{ shifts: shifts.data!, assignments: roster.data!.assignments }}
                                />
                              ) : null
                            }
                          >
                            <button
                              type="button"
                              className={css.cell}
                              title={part || undefined}
                              aria-label={`${s.title}, ${fmtShort(d)}: ${on.join(', ') || 'לא משובץ'}${part && `. ${part}`}. עריכה`}
                            >
                              {inside}
                            </button>
                          </Pop>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            );
          })}
        </table>
      </div>
    );
  };
  return (
    <>
      <PageHeader title="טבלאות בין-צוותיות" />
      {table && (
        <div className={css.head}>
          <div className={css.range} role="group" aria-label="מעבר בין תאריכים">
            <Tooltip title="שבועיים קודמים">
              <button type="button" aria-label="שבועיים קודם" onClick={() => ui.setDate(addDays(from, -DAYS))}>
                <ArrowRightOutlined aria-hidden="true" />
              </button>
            </Tooltip>
            <Tooltip title="חזרה להיום">
              <button type="button" className="num" onClick={goToday}>
                <span aria-live="polite">
                  {fmtShort(from)} - {fmtShort(days[DAYS - 1])}
                </span>
                <span className="sr-only">. חזרה להיום</span>
              </button>
            </Tooltip>
            <Tooltip title="השבועיים הבאים">
              <button type="button" aria-label="שבועיים הבא" onClick={() => ui.setDate(addDays(from, DAYS))}>
                <ArrowLeftOutlined aria-hidden="true" />
              </button>
            </Tooltip>
          </div>
          <Select
            id="table-pick"
            aria-label="טבלה"
            className={css.pick}
            variant="borderless"
            popupMatchSelectWidth={false}
            value={table.id}
            onChange={setId}
            options={list.map((t) => ({ value: t.id, label: t.name }))}
          />
        </div>
      )}
      <Ready of={[teamState, tables, ...(table ? [whole] : []), ...(ids.length ? state : [])]}>{body}</Ready>
      {table && (
        <div className={css.foot}>
          <div>
            <Button icon={<PlusOutlined aria-hidden="true" />} onClick={() => setEdit({})}>
              יצירת טבלה
            </Button>
            {table.mayChange && (
              <>
                <Button onClick={() => setEdit({ table })}>עדכון טבלה</Button>
                <Button
                  className={css.dark}
                  onClick={async () => {
                    if (await deleteTable(table)) {
                      setId(undefined);
                      notifyUndo(`${table.name} נמחקה`, () => {
                        void restoreTable(table);
                      });
                    }
                  }}
                >
                  מחיקת טבלה
                </Button>
              </>
            )}
          </div>
          <div>
            <Button className={css.dark} loading={busy === 'excel'} disabled={!whole.data} onClick={one}>
              הורדה לאקסל
            </Button>
            <Button className={css.dark} disabled={!whole.data || busy === 'excel'} onClick={every}>
              הורדת אקסל כל הטבלאות
            </Button>
            <Button className={css.dark} loading={busy === 'picture'} disabled={!whole.data} onClick={picture}>
              הורדת תמונה
            </Button>
          </div>
        </div>
      )}
      {edit && (
        <TableEditor
          view="grid"
          table={edit.table}
          close={(saved) => {
            setEdit(null);
            if (saved) setId(saved.id);
          }}
        />
      )}
    </>
  );
});
