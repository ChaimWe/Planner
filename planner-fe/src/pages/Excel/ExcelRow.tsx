import { PlusCircleTwoTone } from '@ant-design/icons';
import { memo, useState, type ReactNode } from 'react';
import { Pop } from '../../components/common/Pop';
import { useLater } from '../../hooks/useLater';
import type { Assignment, Member, Shift } from '../../types/types';
import { shiftVars } from '../../utils/color';
import { fmtShort } from '../../utils/dates';
import { byImportance, isAvailable } from '../../utils/roster';
import css from './Excel.module.css';

interface Props {
  member: Member;
  row: number;
  days: string[];
  /** The assignments of this person only. */ own: Assignment[];
  byId: Map<string, Shift>;
  lead: boolean;
  /** The chosen column, when the chosen cell is in this row. */ at: number | null;
  /** What the open menu of the chosen cell holds. */ menu: ReactNode;
  onChoose: (row: number, col: number) => void;
  onOpen: (row: number, col: number) => void;
  onClose: () => void;
}
/** About the half of the days is in view; the others are drawn a moment later. */
const IN_VIEW = 15;
// One colour for a cell, as in the original: the shift's, and only without one the chore's or the absence's.
const main = (list: Shift[]) => list.find((s) => s.kind === 'shift') ?? list[0]!;

/** One person of the spreadsheet. Moving between cells draws only the row that was left and the one that was reached. */
export const ExcelRow = memo(
  ({ member: m, row, days, own, byId, lead, at, menu, onChoose, onOpen, onClose }: Props) => {
    const full = useLater(days.length > IN_VIEW);
    // The plus is seen only under the mouse, so only a cell that the mouse reached has one.
    const [over, setOver] = useState<number | null>(null);
    return (
      <tr className={`${m.role === 'teamLead' ? css.lead : m.onCall ? css.call : ''} ${at === null ? '' : css.here}`}>
        <th scope="row">{m.person.name}</th>
        {days.map((d, c) => {
          if (!full && c >= IN_VIEW) return <td key={d} className={css.cell} />;
          const list = own
            .filter((a) => a.date === d)
            .flatMap((a) => byId.get(a.shift) ?? [])
            .sort(byImportance);
          const on = isAvailable(m, d);
          const mine = at === c;
          const text = list.length ? list.map((s) => s.title).join(', ') : on ? 'ללא שיבוץ' : 'לא פעיל';
          return (
            <td key={d} className={`${css.cell} ${mine ? css.chosen : ''}`}>
              {/* The button itself never changes place, so a chosen cell keeps the focus. The menu hangs on a layer beside it. */}
              <button
                type="button"
                data-at={`${row}|${c}`}
                tabIndex={mine ? 0 : -1}
                disabled={!on && !list.length}
                title={list.length ? text : undefined}
                aria-label={`${m.person.name}, ${fmtShort(d)}: ${text}`}
                className={css.button}
                onPointerEnter={() => setOver(c)}
                onFocus={() => {
                  if (!mine) onChoose(row, c);
                }}
                onClick={() => onOpen(row, c)}
              >
                {list.length > 0 && (
                  <span className={css.part} style={shiftVars(main(list).color)}>
                    {list.map((s) => s.title).join('+')}
                  </span>
                )}
                {lead && on && over === c && (
                  <PlusCircleTwoTone className={css.plus} twoToneColor="#26bfbf" aria-hidden="true" />
                )}
              </button>
              {lead && mine && (
                <Pop
                  open={Boolean(menu)}
                  onOpenChange={(v) => {
                    if (!v) onClose();
                  }}
                  title={`${m.person.name}, ${fmtShort(d)}`}
                  content={menu}
                >
                  <span className={css.anchor} aria-hidden="true" />
                </Pop>
              )}
            </td>
          );
        })}
      </tr>
    );
  },
);
