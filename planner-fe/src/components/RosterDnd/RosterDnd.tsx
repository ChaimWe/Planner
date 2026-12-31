import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDraggable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { observer } from 'mobx-react';
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useBoard } from '../../hooks/useBoard';
import { ui } from '../../stores/ui.store';
import { ShiftChip } from '../common/ShiftChip';
import css from './RosterDnd.module.css';

type Dragged = { type: 'person' | 'shift'; id: string };
// Mouse: a few pixels tell a drag from a click. Finger: a short press, so the page still scrolls.
const MOUSE = { activationConstraint: { distance: 6 } };
const FINGER = { activationConstraint: { delay: 220, tolerance: 8 } };
type Board = ReturnType<typeof useBoard>;
/** What is seen under the pointer. It reads the board, so that the frame around the whole page does not:
 *  a frame that is drawn again makes every card look again at the drag. */
const Ghost = observer(({ active, drop }: { active: Dragged | null; drop: MutableRefObject<Board['drop'] | null> }) => {
  const board = useBoard();
  useEffect(() => {
    drop.current = board.drop;
  }, [drop, board.drop]);
  const shift = active?.type === 'shift' ? board.shifts.find((s) => s.id === active.id) : undefined;
  return (
    <DragOverlay dropAnimation={null}>
      {active && (
        <div className={css.ghost}>
          {shift ? <ShiftChip shift={shift} /> : board.people.find((p) => p.id === active.id)?.name}
        </div>
      )}
    </DragOverlay>
  );
});
const Frame = ({ children }: { children: ReactNode }) => {
  const [active, setActive] = useState<Dragged | null>(null);
  const drop = useRef<Board['drop'] | null>(null);
  const sensors = useSensors(useSensor(MouseSensor, MOUSE), useSensor(TouchSensor, FINGER));
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      accessibility={{
        screenReaderInstructions: { draggable: 'אפשר גם ללחוץ כדי לבחור, ואז ללחוץ על המקום בלוח.' },
        announcements: {
          onDragStart: () => 'הפריט נאסף',
          onDragOver: () => undefined,
          onDragEnd: () => 'הפריט הונח',
          onDragCancel: () => 'הגרירה בוטלה',
        },
      }}
      onDragStart={(e) => {
        ui.hold(null);
        setActive(e.active.data.current as Dragged);
      }}
      onDragCancel={() => setActive(null)}
      onDragEnd={(e) => {
        setActive(null);
        const where = e.over?.data.current as { shift?: string; date: string } | undefined;
        if (where) drop.current?.(e.active.data.current as Dragged, where);
      }}
    >
      {children}
      <Ghost active={active} drop={drop} />
    </DndContext>
  );
};
export const isBoard = (path: string) =>
  /^\/(protected|taskAssigner)\/(shifts|chores|absence|shibutzByUsers)$/.test(path);
/** Dragging starts in the tools panel and ends on the board, so its frame surrounds both. */
export const RosterDnd = ({ children }: { children: ReactNode }) =>
  isBoard(useLocation().pathname) ? <Frame>{children}</Frame> : <>{children}</>;

/** A row that can be dragged, or tapped and then placed with a second tap. Works with the keyboard as an ordinary button. */
export const Pickable = observer(
  ({
    type,
    id,
    children,
    disabled,
    className = '',
    label,
  }: Dragged & { children: ReactNode; disabled?: boolean; className?: string; label: string }) => {
    const { setNodeRef, listeners, isDragging } = useDraggable({ id: `${type}:${id}`, data: { type, id }, disabled });
    const held = ui.held?.type === type && ui.held.id === id;
    return (
      <button
        type="button"
        ref={setNodeRef}
        {...listeners}
        disabled={disabled}
        aria-pressed={held}
        aria-label={label}
        className={`${css.pick} ${held ? css.held : ''} ${isDragging ? css.dragging : ''} ${className}`}
        onClick={() => ui.hold({ type, id })}
      >
        {children}
      </button>
    );
  },
);
