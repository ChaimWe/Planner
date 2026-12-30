import { CloseOutlined, SearchOutlined, StopOutlined, TeamOutlined } from '@ant-design/icons';
import { Select } from 'antd';
import { observer } from 'mobx-react';
import { useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { applyChanges } from '../../services/roster.actions';
import { notify } from '../../services/notify';
import { session } from '../../stores/session.store';
import { ui } from '../../stores/ui.store';
import type { Kind, Member, Roster, Shift, Team } from '../../types/types';
import { shiftVars } from '../../utils/color';
import { WEEKDAYS, fmtShort, fmtTimes, specialDate, today, weekdayOf } from '../../utils/dates';
import { isLead } from '../../utils/permissions';
import { balanceOf, byImportance, byOrder, isAvailable, recurs } from '../../utils/roster';
import { Avatar } from '../common/Avatar';
import { Empty } from '../common/Empty';
import css from './WorkerTable.module.css';

interface Props {
  days: string[];
  members: Member[];
  roster: Roster;
  team: Team;
  /** Shifts that may be chosen in a cell. None = read only. */ choices?: Shift[];
  kinds: Kind[];
  show?: (s: Shift) => boolean;
  /** What stands under the date of a day. */ dayHead?: (date: string) => ReactNode;
  /** For a slider above the table. */ box?: RefObject<HTMLDivElement>;
  onScroll?: () => void;
}
/** People down the side, days across. With `choices` every cell is a place to assign, by mouse or by keyboard alone. */
export const WorkerTable = observer(
  ({ days, members, roster, team, choices, kinds, show = () => true, dayHead, box, onScroll }: Props) => {
    const [editing, setEditing] = useState<string | null>(null);
    const [cursor, setCursor] = useState('0|0');
    const table = useRef<HTMLTableElement>(null);
    const byId = new Map([...(choices ?? []), ...roster.shifts].map((s) => [s.id, s]));
    const people = members.map((m) => m.person);
    if (!members.length)
      return (
        <Empty
          icon={<TeamOutlined aria-hidden="true" />}
          title="אין עובדים בקבוצה"
          text="אחרי שמוסיפים עובדים לצוות, הם מופיעים כאן."
        />
      );
    const balance = isLead(session.me) || team.showBalance;
    const known = { shifts: [...byId.values()], people };
    const own = (person: string, date: string) =>
      roster.assignments
        .filter((a) => a.date === date && a.people.includes(person))
        .flatMap((a) => {
          const s = byId.get(a.shift);
          return s ? [{ a, s }] : [];
        })
        .sort((x, y) => byImportance(x.s, y.s));
    const focus = (row: number, col: number) => {
      setCursor(`${row}|${col}`);
      requestAnimationFrame(() => table.current?.querySelector<HTMLElement>(`[data-cell="${row}|${col}"]`)?.focus());
    };
    const onKey = (e: KeyboardEvent, row: number, col: number, key: string, open: boolean) => {
      if (e.target !== e.currentTarget) return;
      const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowRight: [0, -1], ArrowLeft: [0, 1] }[e.key];
      if (step) {
        e.preventDefault();
        focus(
          Math.min(members.length - 1, Math.max(0, row + step[0])),
          Math.min(days.length - 1, Math.max(0, col + step[1])),
        );
      } else if (e.key === 'Enter' && open) {
        e.preventDefault();
        setEditing(key);
      }
    };
    const assign = async (m: Member, date: string, shift: string, row: number, col: number) => {
      setEditing(null);
      focus(row, col);
      if (own(m.person.id, date).some((x) => x.s.id === shift)) {
        notify.info('משמרת זו כבר משובצת לעובד זה');
        return;
      }
      const other = own(m.person.id, date).find((x) => x.s.kind !== 'shift' || byId.get(shift)?.kind === 'shift');
      const done = await applyChanges([{ op: 'add', shift, date, person: m.person.id }], known);
      if (done.length && other) notify.warn(`שים לב, ל${m.person.name} יש באותו יום גם ${other.s.title}`);
    };
    return (
      <div className={css.scroll} ref={box} onScroll={onScroll} data-tour="users-table" tabIndex={-1}>
        <table className={`${css.table} ${days.length > 7 ? css.many : ''}`} ref={table}>
          <caption className="sr-only">
            שיבוצים לפי עובד.{choices && ' חצים עוברים בין התאים, Enter פותח בחירת משמרת.'}
          </caption>
          <thead>
            <tr>
              <th scope="col">{team.name}</th>
              {days.map((d) => (
                <th key={d} scope="col">
                  {dayHead ? (
                    dayHead(d)
                  ) : (
                    <span className={`${css.simple} ${d === today() ? css.today : ''}`}>
                      יום {WEEKDAYS[weekdayOf(d)]}
                      <br />
                      <span className="num">{fmtShort(d)}</span>
                      {specialDate(d) && <span className={css.special}>{specialDate(d)}</span>}
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {members.map((m, row) => (
              <tr key={m.id}>
                <th scope="row">
                  <span className={css.name}>
                    <span>{m.person.name}</span>
                    <Avatar id={m.person.id} name={m.person.name} />
                    {balance && (
                      <span className={`${css.balance} num`}>
                        {days.length > 7 ? 'מאזן' : 'מאזן שבועי'}: {balanceOf(m.person.id, roster.assignments, byId)}
                      </span>
                    )}
                    {m.onCall && <span className={css.balance}>onCall</span>}
                  </span>
                </th>
                {days.map((d, col) => {
                  const key = `${m.id}|${d}`;
                  const available = isAvailable(m, d);
                  const items = own(m.person.id, d).filter((x) => kinds.includes(x.s.kind) && show(x.s));
                  const options =
                    choices?.filter((s) => s.kind !== 'shift' || s.optional || recurs(s, d)).sort(byOrder) ?? [];
                  const edit = Boolean(choices) && available;
                  return (
                    <td key={d} className={css.cell} data-tour="users-cell">
                      <div
                        className={`${css.inner} ${available ? '' : css.off}`}
                        tabIndex={choices && cursor === `${row}|${col}` ? 0 : choices ? -1 : undefined}
                        data-cell={`${row}|${col}`}
                        role={choices ? 'group' : undefined}
                        aria-label={choices ? `${m.person.name}, ${WEEKDAYS[weekdayOf(d)]} ${fmtShort(d)}` : undefined}
                        onFocus={(e) => {
                          if (e.target === e.currentTarget) setCursor(`${row}|${col}`);
                        }}
                        onKeyDown={(e) => onKey(e, row, col, key, edit)}
                      >
                        {edit &&
                          (editing === key ? (
                            <Select
                              autoFocus
                              defaultOpen
                              showSearch
                              optionFilterProp="label"
                              aria-label={`בחירת שיבוץ ל${m.person.name}`}
                              placeholder="שם המשמרת"
                              notFoundContent="אין משמרת כזו ביום הזה"
                              options={options.map((s) => ({
                                value: s.id,
                                label: `${s.title}, ${fmtTimes(s)}`,
                                disabled: items.some((x) => x.s.id === s.id),
                              }))}
                              onSelect={(v: string) => assign(m, d, v, row, col)}
                              onBlur={() => setEditing(null)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setEditing(null);
                                  focus(row, col);
                                }
                              }}
                              popupMatchSelectWidth={260}
                            />
                          ) : (
                            <button
                              type="button"
                              tabIndex={-1}
                              className={css.add}
                              aria-label={`הוספת שיבוץ ל${m.person.name}, ${fmtShort(d)}`}
                              data-tour="users-cell-input"
                              onClick={() => setEditing(key)}
                            >
                              <SearchOutlined aria-hidden="true" />
                            </button>
                          ))}
                        {!available && (
                          <>
                            <StopOutlined aria-hidden="true" />
                            <span>לא פעיל</span>
                          </>
                        )}
                        {items.map(({ a, s }) => (
                          <div key={a.id} className={css.item} style={shiftVars(s.color)} data-tour="users-cell-slot">
                            <button
                              type="button"
                              className={css.open}
                              title={`${s.title}, ${fmtTimes(s)}${balance && s.kind === 'shift' ? ` (ניקוד ${s.weight})` : ''}`}
                              onClick={() => ui.open({ name: 'tasks', shift: s.id, date: d, team: team.id })}
                            >
                              <span>{s.title}</span>
                              {(!choices || s.kind !== 'shift') && <small className="num">{fmtTimes(s)}</small>}
                            </button>
                            {choices && choices.some((c) => c.id === s.id) && (
                              <button
                                type="button"
                                className={css.remove}
                                aria-label={`הסרה מהשיבוץ: ${s.title}`}
                                onClick={() =>
                                  applyChanges([{ op: 'remove', shift: s.id, date: d, person: m.person.id }], known)
                                }
                              >
                                <CloseOutlined aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  },
);
