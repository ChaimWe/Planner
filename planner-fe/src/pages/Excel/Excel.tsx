import { DownloadOutlined, PlusCircleTwoTone, RedoOutlined, TeamOutlined, UndoOutlined } from '@ant-design/icons';
import { Button, Tooltip } from 'antd';
import { BoardSlider, useBoardSlider } from '../../components/common/BoardSlider';
import { Pop } from '../../components/common/Pop';
import { observer } from 'mobx-react';
import { useEffect, useRef, useState } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import { Empty } from '../../components/common/Empty';
import { PageHeader } from '../../components/common/PageHeader';
import { RangeNav, goToday } from '../../components/common/RangeNav';
import { Ready } from '../../components/common/Ready';
import { Skeleton } from '../../components/common/Skeleton';
import { useMembers, useRoster, useShifts, useTeams } from '../../hooks/useTeams';
import { teamTable } from '../../services/excel';
import { notify } from '../../services/notify';
import { applyChanges, reverse, type Change } from '../../services/roster.actions';
import { session } from '../../stores/session.store';
import { ui } from '../../stores/ui.store';
import type { Member, Shift } from '../../types/types';
import { shiftVars } from '../../utils/color';
import {
  WEEKDAYS,
  addDays,
  daysFrom,
  dayjs,
  fmtRange,
  fmtShort,
  specialDate,
  today,
  weekStart,
  weekdayOf,
} from '../../utils/dates';
import { canEdit, seesManagement } from '../../utils/permissions';
import { byImportance, byOrder, isAvailable, recurs } from '../../utils/roster';
import css from './Excel.module.css';

const LIMIT = 20;
/** The table that looks and works like a spreadsheet: arrows, copy, cut, paste, delete, undo. */
export const Excel = observer(() => {
  const lead = canEdit(session.me);
  const { team, ...teamState } = useTeams();
  const ids = team ? [team.id] : undefined;
  const wide = seesManagement(session.me);
  const count = wide ? 29 : 7;
  const from = weekStart(ui.date);
  const to = addDays(from, count - 1);
  const days = daysFrom(from, count);
  const roster = useRoster(from, to, ids);
  const shiftsState = useShifts(ids);
  const membersState = useMembers(ids);
  const [at, setAt] = useState<{ row: number; col: number }>({ row: 0, col: 0 });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const clip = useRef<string[] | null>(null);
  const [past, setPast] = useState<Change[][]>([]);
  const [future, setFuture] = useState<Change[][]>([]);
  const box = useRef<HTMLDivElement>(null);
  const slider = useBoardSlider(box);
  useEffect(() => {
    // On the first drawing all are already so: the same value does not draw the whole table a second time.
    setPast((p) => (p.length ? [] : p));
    setFuture((f) => (f.length ? [] : f));
    setAt((a) => (a.row || a.col ? { row: 0, col: 0 } : a));
  }, [team?.id]);

  const members = (membersState.data ?? []).filter((m) => m.active);
  // The lead first, then the permanent people, then on-call.
  const groups = [
    members.filter((m) => m.role === 'teamLead' && !m.onCall),
    members.filter((m) => m.role !== 'teamLead' && !m.onCall),
    members.filter(
      (m) =>
        m.onCall &&
        (m.activeDates.some((d) => days.includes(d)) ||
          roster.data?.assignments.some((a) => a.people.includes(m.person.id))),
    ),
  ];
  const rows = groups.flat();
  const shifts = shiftsState.data ?? [];
  const all = [...shifts, ...(roster.data?.shifts ?? []).filter((s) => !shifts.some((x) => x.id === s.id))];
  const byId = new Map(all.map((s) => [s.id, s]));
  const people = rows.map((m) => m.person);
  const known = { shifts: all, people };
  const own = (person: string, date: string) =>
    (roster.data?.assignments ?? [])
      .filter((a) => a.date === date && a.people.includes(person))
      .flatMap((a) => byId.get(a.shift) ?? [])
      .sort(byImportance);
  const choices = (date: string) =>
    shifts.filter((s) => s.kind !== 'shift' || s.optional || recurs(s, date)).sort(byOrder);

  const change = async (list: Change[]) => {
    const done = await applyChanges(list, known, { undo: false, quiet: list.length === 1 });
    if (done.length) {
      setPast((p) => [...p, done].slice(-LIMIT));
      setFuture([]);
    }
  };
  const step = async (list: Change[][], back: boolean) => {
    const last = list.at(-1);
    if (!last) return;
    const done = await applyChanges(back ? reverse(last) : last, known, { quiet: true });
    if (!done.length) return;
    (back ? setPast : setFuture)((x) => x.slice(0, -1));
    (back ? setFuture : setPast)((x) => [...x, last]);
    notify.success(back ? 'הפעולה בוטלה' : 'הפעולה בוצעה שוב');
  };
  const here = () => {
    const m = rows[at.row];
    const date = days[at.col];
    return m && date && lead ? { m, date, person: m.person.id, on: isAvailable(m, date) } : null;
  };
  const go = (row: number, col: number) => {
    const next = { row: Math.min(rows.length - 1, Math.max(0, row)), col: Math.min(days.length - 1, Math.max(0, col)) };
    setAt(next);
    setOpen(false);
    requestAnimationFrame(() =>
      box.current?.querySelector<HTMLElement>(`[data-at="${next.row}|${next.col}"]`)?.focus(),
    );
  };
  // The keys belong to the table: they work only while a cell of it has the focus.
  const inTable = () => Boolean(box.current?.contains(document.activeElement)) && !open;
  const keys = { preventDefault: true, enabled: () => inTable() };
  useHotkeys('up', () => go(at.row - 1, at.col), keys);
  useHotkeys('down', () => go(at.row + 1, at.col), keys);
  useHotkeys('right', () => go(at.row, at.col - 1), keys);
  useHotkeys('left', () => go(at.row, at.col + 1), keys);
  const copy = (cut: boolean) => {
    const c = here();
    if (!c) return;
    const list = own(c.person, c.date);
    if (!list.length) return;
    clip.current = list.map((s) => s.id);
    if (cut) void change(list.map((s) => ({ op: 'remove', shift: s.id, date: c.date, person: c.person })));
    else notify.info('הועתק. לחצו Ctrl+V בתא אחר כדי להדביק.');
  };
  useHotkeys('ctrl+c, meta+c', () => copy(false), keys);
  useHotkeys('ctrl+x, meta+x', () => copy(true), keys);
  useHotkeys(
    'ctrl+v, meta+v',
    () => {
      const c = here();
      if (!c || !clip.current) return;
      if (!c.on) {
        notify.error(`${c.m.person.name} לא פעיל בתאריך ${fmtShort(c.date)}`);
        return;
      }
      const fits = clip.current.filter((id) => choices(c.date).some((s) => s.id === id));
      if (!fits.length) {
        notify.error('המשמרת שהועתקה לא פעילה ביום הזה');
        return;
      }
      // Pasting adds to what is already in the cell.
      void change(fits.map((shift): Change => ({ op: 'add', shift, date: c.date, person: c.person })));
    },
    keys,
  );
  useHotkeys(
    'delete, backspace',
    () => {
      const c = here();
      if (c)
        void change(own(c.person, c.date).map((s) => ({ op: 'remove', shift: s.id, date: c.date, person: c.person })));
    },
    keys,
  );
  useHotkeys(
    'ctrl+z, meta+z',
    () => {
      if (lead) void step(past, true);
    },
    keys,
  );
  useHotkeys(
    'ctrl+y, ctrl+shift+z, meta+shift+z',
    () => {
      if (lead) void step(future, false);
    },
    keys,
  );

  const download = async () => {
    setBusy(true);
    try {
      await teamTable(team!, days, groups, own);
      notify.success('הקובץ ירד למחשב');
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(false);
    }
  };
  const menu = (m: Member, date: string) => {
    const now = own(m.person.id, date);
    const rest = choices(date).filter((s) => !now.some((x) => x.id === s.id));
    const pick = (op: Change['op'], s: Shift) => {
      setOpen(false);
      void change([{ op, shift: s.id, date, person: m.person.id }]);
      go(at.row, at.col);
    };
    if (!now.length && !rest.length) return <p>אין משמרות ביום זה</p>;
    return (
      <div className={css.menu}>
        {now.map((s) => (
          <button key={s.id} type="button" className={`${css.choice} ${css.remove}`} onClick={() => pick('remove', s)}>
            <span>{s.title}</span>
            <span className={css.act}>הסר מהמשמרת</span>
          </button>
        ))}
        {rest.map((s) => (
          <button key={s.id} type="button" className={`${css.choice} ${css.add}`} onClick={() => pick('add', s)}>
            <span>{s.title}</span>
            <span className={css.act}>שיבוץ למשמרת</span>
          </button>
        ))}
      </div>
    );
  };
  // One colour for a cell, as in the original: the shift's, and only without one the chore's or the absence's.
  const main = (list: Shift[]) => list.find((s) => s.kind === 'shift') ?? list[0]!;
  const row = (m: Member, r: number) => (
    <tr key={m.id} className={m.role === 'teamLead' ? css.lead : m.onCall ? css.call : undefined}>
      <th scope="row" className={at.row === r ? css.line : undefined}>
        {m.person.name}
      </th>
      {days.map((d, c) => {
        const list = own(m.person.id, d);
        const on = isAvailable(m, d);
        const mine = at.row === r && at.col === c;
        const text = list.length ? list.map((s) => s.title).join(', ') : on ? 'ללא שיבוץ' : 'לא פעיל';
        // The button itself never changes place, so a chosen cell keeps the focus. The menu hangs on a layer beside it.
        const button = (
          <button
            type="button"
            data-at={`${r}|${c}`}
            tabIndex={mine ? 0 : -1}
            disabled={!on && !list.length}
            title={list.length ? text : undefined}
            aria-label={`${m.person.name}, ${fmtShort(d)}: ${text}`}
            className={css.button}
            onFocus={() => {
              if (!mine) {
                setAt({ row: r, col: c });
                setOpen(false);
              }
            }}
            onClick={() => {
              setAt({ row: r, col: c });
              if (lead) setOpen(true);
            }}
          >
            {list.length > 0 && (
              <span className={css.part} style={shiftVars(main(list).color)}>
                {list.map((s) => s.title).join('+')}
              </span>
            )}
            {lead && on && <PlusCircleTwoTone className={css.plus} twoToneColor="#26bfbf" aria-hidden="true" />}
          </button>
        );
        return (
          <td key={d} className={`${css.cell} ${mine ? css.chosen : at.row === r || at.col === c ? css.line : ''}`}>
            {button}
            {lead && mine && (
              <Pop
                open={open}
                onOpenChange={(v) => {
                  if (!v) setOpen(false);
                }}
                title={`${m.person.name}, ${fmtShort(d)}`}
                content={open ? menu(m, d) : null}
              >
                <span className={css.anchor} aria-hidden="true" />
              </Pop>
            )}
          </td>
        );
      })}
    </tr>
  );
  const title = `איוש ${team?.name.startsWith('צוות') ? team.name : `צוות ${team?.name ?? ''}`}`;
  let r = -1;
  return (
    <>
      <PageHeader title={title} tools>
        <div className={css.touch}>
          {lead && (
            <>
              <Tooltip title="ביטול (Ctrl+Z)">
                <Button
                  icon={<UndoOutlined aria-hidden="true" />}
                  aria-label="ביטול הפעולה האחרונה"
                  disabled={!past.length}
                  onClick={() => step(past, true)}
                />
              </Tooltip>
              <Tooltip title="ביצוע מחדש (Ctrl+Y)">
                <Button
                  icon={<RedoOutlined aria-hidden="true" />}
                  aria-label="ביצוע מחדש"
                  disabled={!future.length}
                  onClick={() => step(future, false)}
                />
              </Tooltip>
            </>
          )}
          <RangeNav
            label={fmtRange(from, to)}
            unit="שבוע"
            onPrevious={() => ui.setDate(addDays(ui.date, -7))}
            onNext={() => ui.setDate(addDays(ui.date, 7))}
            onToday={goToday}
          />
        </div>
      </PageHeader>
      {wide && (
        <div className={css.bar} data-tour="excel-slider">
          <BoardSlider at={slider.at} slide={slider.slide} label="גלילת הטבלה לאורך הימים" />
        </div>
      )}
      <Tooltip title="הורדה לאקסל">
        <Button
          className={css.download}
          data-tour="excel-export"
          type="primary"
          shape="circle"
          icon={<DownloadOutlined aria-hidden="true" />}
          aria-label="הורדה לאקסל"
          loading={busy}
          disabled={!rows.length || !roster.data}
          onClick={download}
        />
      </Tooltip>
      <Ready of={[teamState, roster, shiftsState, membersState]} skeleton={<Skeleton rows={9} height={44} />}>
        {() =>
          rows.length ? (
            <div className={css.scroll} ref={box} onScroll={slider.onScroll} data-tour="excel-table" tabIndex={-1}>
              <table className={`${css.table} ${wide ? css.wide : ''}`}>
                <caption className="sr-only">שיבוצים לפי עובד ותאריך</caption>
                <thead>
                  <tr>
                    <th scope="col" className={css.corner}>
                      {title}
                    </th>
                    {days.map((d, c) => (
                      <th
                        key={d}
                        scope="col"
                        className={`${d === today() ? css.today : ''} ${at.col === c ? css.line : ''}`}
                      >
                        <span className={`${css.date} num`}>{dayjs(d).format('D/M/YY')}</span>
                        <span className={css.weekday}>{WEEKDAYS[weekdayOf(d)]}</span>
                        {specialDate(d) && <span className={css.special}>{specialDate(d)}</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groups
                    .filter((g) => g.length)
                    .flatMap((g, i) => [
                      ...(i
                        ? [
                            <tr key={`gap${i}`} className={css.gap} aria-hidden="true">
                              <td colSpan={days.length + 1} />
                            </tr>,
                          ]
                        : []),
                      ...g.map((m) => row(m, (r += 1))),
                    ])}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              icon={<TeamOutlined aria-hidden="true" />}
              title="אין עובדים בצוות"
              text="אחרי שמוסיפים עובדים, הם מופיעים כאן."
            />
          )
        }
      </Ready>
    </>
  );
});
