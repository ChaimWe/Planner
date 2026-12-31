import { CloseOutlined, SearchOutlined, StopOutlined } from '@ant-design/icons';
import { Select } from 'antd';
import { observer } from 'mobx-react';
import type { KeyboardEvent } from 'react';
import { ui } from '../../stores/ui.store';
import type { Assignment, Kind, Member, Shift } from '../../types/types';
import { shiftVars } from '../../utils/color';
import { WEEKDAYS, fmtShort, fmtTimes, weekdayOf } from '../../utils/dates';
import { balanceOf, byOrder, isAvailable, itemsOn, recurs } from '../../utils/roster';
import { Avatar } from '../common/Avatar';
import css from './WorkerTable.module.css';

interface Props {
  member: Member;
  row: number;
  days: string[];
  /** The assignments of this person only. */ own: Assignment[];
  byId: Map<string, Shift>;
  team: string;
  balance: boolean;
  choices?: Shift[];
  kinds: Kind[];
  show: (s: Shift) => boolean;
  /** The day whose chooser is open, when it is in this row. */ editing: string | null;
  /** The column the keyboard stands on, when it is in this row. */ cursor: number | null;
  onCursor: (row: number, col: number) => void;
  onMove: (row: number, col: number) => void;
  onEdit: (member: string, date: string | null) => void;
  onAssign: (member: Member, date: string, shift: string, row: number, col: number) => void;
  onRemove: (person: string, date: string, shift: string) => void;
}
const STEPS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowRight: [0, -1],
  ArrowLeft: [0, 1],
};

/** One person across the days. A change of another person does not draw this row again. */
export const WorkerRow = observer(
  ({
    member: m,
    row,
    days,
    own,
    byId,
    team,
    balance,
    choices,
    kinds,
    show,
    editing,
    cursor,
    onCursor,
    onMove,
    onEdit,
    onAssign,
    onRemove,
  }: Props) => {
    const onKey = (e: KeyboardEvent, col: number, date: string, open: boolean) => {
      if (e.target !== e.currentTarget) return;
      const step = STEPS[e.key];
      if (step) {
        e.preventDefault();
        onMove(row + step[0], col + step[1]);
      } else if (e.key === 'Enter' && open) {
        e.preventDefault();
        onEdit(m.id, date);
      }
    };
    return (
      <tr>
        <th scope="row">
          <span className={css.name}>
            <span>{m.person.name}</span>
            <Avatar id={m.person.id} name={m.person.name} />
            {balance && (
              <span className={`${css.balance} num`}>
                {days.length > 7 ? 'מאזן' : 'מאזן שבועי'}: {balanceOf(m.person.id, own, byId)}
              </span>
            )}
            {m.onCall && <span className={css.balance}>onCall</span>}
          </span>
        </th>
        {days.map((d, col) => {
          const available = isAvailable(m, d);
          const items = itemsOn(d, own, byId).filter((x) => kinds.includes(x.s.kind) && show(x.s));
          const options = choices?.filter((s) => s.kind !== 'shift' || s.optional || recurs(s, d)).sort(byOrder) ?? [];
          const edit = Boolean(choices) && available;
          return (
            <td key={d} className={css.cell} data-tour="users-cell">
              <div
                className={`${css.inner} ${available ? '' : css.off}`}
                tabIndex={choices && cursor === col ? 0 : choices ? -1 : undefined}
                data-cell={`${row}|${col}`}
                role={choices ? 'group' : undefined}
                aria-label={choices ? `${m.person.name}, ${WEEKDAYS[weekdayOf(d)]} ${fmtShort(d)}` : undefined}
                onFocus={(e) => {
                  if (e.target === e.currentTarget) onCursor(row, col);
                }}
                onKeyDown={(e) => onKey(e, col, d, edit)}
              >
                {edit &&
                  (editing === d ? (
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
                      onSelect={(v: string) => onAssign(m, d, v, row, col)}
                      onBlur={() => onEdit(m.id, null)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          onEdit(m.id, null);
                          onMove(row, col);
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
                      onClick={() => onEdit(m.id, d)}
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
                      onClick={() => ui.open({ name: 'tasks', shift: s.id, date: d, team })}
                    >
                      <span>{s.title}</span>
                      {(!choices || s.kind !== 'shift') && <small className="num">{fmtTimes(s)}</small>}
                    </button>
                    {choices && choices.some((c) => c.id === s.id) && (
                      <button
                        type="button"
                        className={css.remove}
                        aria-label={`הסרה מהשיבוץ: ${s.title}`}
                        onClick={() => onRemove(m.person.id, d, s.id)}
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
    );
  },
);
