import { useDroppable } from '@dnd-kit/core';
import { observer } from 'mobx-react';
import { ShiftCard, hereClass } from '../../components/ShiftCard/ShiftCard';
import { useAction, useSame, useSelected } from '../../hooks/useSame';
import { applyChanges, removeSlot } from '../../services/roster.actions';
import { ui } from '../../stores/ui.store';
import type { Assignment, PersonLite, Shift } from '../../types/types';
import { slotKey } from '../../utils/roster';
import { pick } from './pick';

export interface Known {
  shifts: Shift[];
  people: PersonLite[];
}
export type Drop = (what: { type: 'person' | 'shift'; id: string }, where: { shift?: string; date: string }) => void;
interface Props {
  shift: Shift;
  date: string;
  assignment: Assignment | null;
  people: string[];
  /** Everything written on this day, to show who also has a leave or a chore. */ sameDay: Assignment[];
  known: Known;
  team: string;
  editable: boolean;
  drop: Drop;
}
/** A shift on one day of the board. It is drawn again only when something of its own changed. */
export const BoardCard = observer(
  ({ shift, date, assignment, people, sameDay, known, team, editable, drop }: Props) => {
    const key = slotKey(shift.id, date);
    const { setNodeRef, isOver } = useDroppable({ id: key, data: { shift: shift.id, date }, disabled: !editable });
    const selected = useSelected(key);
    const removable = editable && assignment && !(shift.kind === 'shift' && !shift.optional);
    const also = (id: string) =>
      shift.kind === 'shift'
        ? sameDay
            .filter((a) => a.people.includes(id))
            .flatMap((a) => known.shifts.filter((s) => s.id === a.shift && s.kind !== 'shift'))
        : [];
    // The same list as before when nothing in it changed: it may be another card of the day that did.
    const cards = useSame(
      people.map((id) => ({
        id,
        name: known.people.find((p) => p.id === id)?.name ?? 'משתמש שנמחק',
        also: also(id),
      })),
    );
    const onOpen = useAction(() => ui.open({ name: 'tasks', shift: shift.id, date, team }));
    const onPick = useAction(() => pick(key));
    const onRemove = useAction(() => {
      if (assignment) void removeSlot(assignment, shift.title, known);
    });
    const onRemovePerson = useAction((id: string) => {
      void applyChanges([{ op: 'remove', shift: shift.id, date, person: id }], known);
    });
    return (
      <ShiftCard
        ref={setNodeRef}
        shift={shift}
        date={date}
        tour="assign-slot"
        chosen={selected || isOver}
        empty={shift.kind === 'shift' ? undefined : shift.kind === 'chore' ? 'למטלה זו' : 'לחופש זה'}
        people={cards}
        onOpen={onOpen}
        onPick={editable ? onPick : undefined}
        onRemove={removable ? onRemove : undefined}
        onRemovePerson={editable ? onRemovePerson : undefined}
      >
        {ui.heldType === 'person' && editable && (
          <button type="button" className={hereClass} onClick={() => drop(ui.held!, { shift: shift.id, date })}>
            שיבוץ כאן
          </button>
        )}
      </ShiftCard>
    );
  },
);
