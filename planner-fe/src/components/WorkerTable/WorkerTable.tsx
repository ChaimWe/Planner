import { TeamOutlined } from '@ant-design/icons';
import { observer } from 'mobx-react';
import { useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useAction, useGroups, useSame } from '../../hooks/useSame';
import { notify } from '../../services/notify';
import { applyChanges } from '../../services/roster.actions';
import { session } from '../../stores/session.store';
import type { Assignment, Kind, Member, Roster, Shift, Team } from '../../types/types';
import { WEEKDAYS, fmtShort, specialDate, today, weekdayOf } from '../../utils/dates';
import { isLead } from '../../utils/permissions';
import { itemsOn } from '../../utils/roster';
import { Empty } from '../common/Empty';
import { WorkerRow } from './WorkerRow';
import css from './WorkerTable.module.css';

interface Props {
  days: string[];
  members: Member[];
  roster: Roster;
  team: Team;
  /** Shifts that may be chosen in a cell. None = read only. */ choices?: Shift[];
  kinds: Kind[];
  /** Written outside the component, so that it stays the same function. */ show?: (s: Shift) => boolean;
  /** What stands under the date of a day. */ dayHead?: (date: string) => ReactNode;
  /** For a slider above the table. */ box?: RefObject<HTMLDivElement>;
  onScroll?: () => void;
}
const NOTHING: Assignment[] = [];
const everything = () => true;
const peopleOf = (a: Assignment) => a.people;
/** People down the side, days across. With `choices` every cell is a place to assign, by mouse or by keyboard alone. */
export const WorkerTable = observer((props: Props) => {
  const { members, roster, team, show = everything, dayHead, box, onScroll } = props;
  const days = useSame(props.days);
  const kinds = useSame(props.kinds);
  const choices = useSame(props.choices);
  const [editing, setEditing] = useState<{ member: string; date: string } | null>(null);
  const [cursor, setCursor] = useState({ row: 0, col: 0 });
  const table = useRef<HTMLTableElement>(null);
  const byId = useMemo(
    () => new Map([...(choices ?? []), ...roster.shifts].map((s) => [s.id, s])),
    [choices, roster.shifts],
  );
  const byPerson = useGroups(roster.assignments, peopleOf);
  const known = () => ({ shifts: [...byId.values()], people: members.map((m) => m.person) });
  const onCursor = useAction((row: number, col: number) => setCursor({ row, col }));
  /** Moves the keyboard to a cell, and stops at the edges of the table. */
  const focus = useAction((toRow: number, toCol: number) => {
    const row = Math.min(members.length - 1, Math.max(0, toRow));
    const col = Math.min(days.length - 1, Math.max(0, toCol));
    setCursor({ row, col });
    requestAnimationFrame(() => table.current?.querySelector<HTMLElement>(`[data-cell="${row}|${col}"]`)?.focus());
  });
  const onEdit = useAction((member: string, date: string | null) => setEditing(date ? { member, date } : null));
  const assign = useAction(async (m: Member, date: string, shift: string, row: number, col: number) => {
    setEditing(null);
    focus(row, col);
    const items = itemsOn(date, byPerson.get(m.person.id) ?? NOTHING, byId);
    if (items.some((x) => x.s.id === shift)) {
      notify.info('משמרת זו כבר משובצת לעובד זה');
      return;
    }
    const other = items.find((x) => x.s.kind !== 'shift' || byId.get(shift)?.kind === 'shift');
    const done = await applyChanges([{ op: 'add', shift, date, person: m.person.id }], known());
    if (done.length && other) notify.warn(`שים לב, ל${m.person.name} יש באותו יום גם ${other.s.title}`);
  });
  const remove = useAction((person: string, date: string, shift: string) => {
    void applyChanges([{ op: 'remove', shift, date, person }], known());
  });
  if (!members.length)
    return (
      <Empty
        icon={<TeamOutlined aria-hidden="true" />}
        title="אין עובדים בקבוצה"
        text="אחרי שמוסיפים עובדים לצוות, הם מופיעים כאן."
      />
    );
  const balance = isLead(session.me) || team.showBalance;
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
            <WorkerRow
              key={m.id}
              member={m}
              row={row}
              days={days}
              own={byPerson.get(m.person.id) ?? NOTHING}
              byId={byId}
              team={team.id}
              balance={balance}
              choices={choices}
              kinds={kinds}
              show={show}
              editing={editing?.member === m.id ? editing.date : null}
              cursor={cursor.row === row ? cursor.col : null}
              onCursor={onCursor}
              onMove={focus}
              onEdit={onEdit}
              onAssign={assign}
              onRemove={remove}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
});
