import { AppstoreAddOutlined } from '@ant-design/icons';
import { useDroppable } from '@dnd-kit/core';
import { Button, Segmented, Tooltip } from 'antd';
import { observer } from 'mobx-react';
import { useEffect, useRef } from 'react';
import { BsCheckCircle, BsCircle } from 'react-icons/bs';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { BoardSlider, useBoardSlider } from '../../components/common/BoardSlider';
import { Empty } from '../../components/common/Empty';
import { PageHeader } from '../../components/common/PageHeader';
import { RangeNav, goToday } from '../../components/common/RangeNav';
import { Ready } from '../../components/common/Ready';
import { Skeleton } from '../../components/common/Skeleton';
import { DayHead } from '../../components/DayHead/DayHead';
import { ShiftCard, hereClass } from '../../components/ShiftCard/ShiftCard';
import { WorkerTable } from '../../components/WorkerTable/WorkerTable';
import { useBoard } from '../../hooks/useBoard';
import { applyChanges, removeSlot } from '../../services/roster.actions';
import { session } from '../../stores/session.store';
import { withQuery } from '../../services/api';
import { useApi } from '../../stores/data.store';
import { ui } from '../../stores/ui.store';
import type { Kind, Note } from '../../types/types';
import {
  WEEKDAYS,
  addDays,
  daysFrom,
  fmtDay,
  fmtRange,
  fmtShort,
  specialDate,
  today,
  weekdayOf,
} from '../../utils/dates';
import { canAssign } from '../../utils/permissions';
import { KIND_NAMES, KIND_ONE, isAvailable, slotsOf, type Slot } from '../../utils/roster';
import css from './Assign.module.css';

type Board = ReturnType<typeof useBoard>;
/** The square of a card, or the head of a day, picks it: then one person goes on all that were picked. */
const pick = (key: string) => {
  if (!ui.selecting) ui.setSelecting(true);
  ui.toggleSelected(key);
  if (!ui.selected.length) ui.setSelecting(false);
};

const Card = observer(({ slot, board, editable }: { slot: Slot; board: Board; editable: boolean }) => {
  const { shift, date, assignment, people, key } = slot;
  const { setNodeRef, isOver } = useDroppable({ id: key, data: { shift: shift.id, date }, disabled: !editable });
  const known = { shifts: board.shifts, people: board.people };
  const removable = editable && assignment && !(shift.kind === 'shift' && !shift.optional);
  const also = (id: string) =>
    shift.kind === 'shift'
      ? board.assignments
          .filter((a) => a.date === date && a.people.includes(id))
          .flatMap((a) => board.shifts.filter((s) => s.id === a.shift && s.kind !== 'shift'))
      : [];
  return (
    <ShiftCard
      ref={setNodeRef}
      shift={shift}
      date={date}
      tour="assign-slot"
      chosen={ui.selected.includes(key) || isOver}
      empty={shift.kind === 'shift' ? undefined : shift.kind === 'chore' ? 'למטלה זו' : 'לחופש זה'}
      people={people.map((id) => ({
        id,
        name: board.people.find((p) => p.id === id)?.name ?? 'משתמש שנמחק',
        also: also(id),
      }))}
      onOpen={() => ui.open({ name: 'tasks', shift: shift.id, date, team: board.team!.id })}
      onPick={editable ? () => pick(key) : undefined}
      onRemove={removable ? () => removeSlot(assignment, shift.title, known) : undefined}
      onRemovePerson={
        editable
          ? (id) => {
              void applyChanges([{ op: 'remove', shift: shift.id, date, person: id }], known);
            }
          : undefined
      }
    >
      {ui.held?.type === 'person' && editable && (
        <button
          type="button"
          className={hereClass}
          onClick={() => {
            const h = ui.held!;
            board.drop(h, { shift: shift.id, date });
          }}
        >
          שיבוץ כאן
        </button>
      )}
    </ShiftCard>
  );
});

const Day = observer(
  ({ date, kind, board, editable }: { date: string; kind: Kind; board: Board; editable: boolean }) => {
    const { setNodeRef, isOver, active } = useDroppable({ id: `day-${date}`, data: { date }, disabled: !editable });
    const slots = slotsOf(date, board.shifts, board.assignments).filter(
      (s) => s.shift.kind === kind && (!ui.people.length || ui.people.some((p) => s.people.includes(p))),
    );
    const holding = ui.held?.type === 'shift';
    const shiftOver = isOver && active?.data.current?.type === 'shift';
    // Who is at work today and was not put on any shift. A person on leave is not counted as free.
    const present = board.members.filter((m) => isAvailable(m, date) && m.role !== 'teamLead').map((m) => m.person.id);
    const busy = new Set(
      board.assignments
        .filter((a) => a.date === date)
        .flatMap((a) => {
          const s = board.shifts.find((x) => x.id === a.shift);
          return s && s.kind !== 'chore' ? a.people : [];
        }),
    );
    const free = present.filter((p) => !busy.has(p));
    const special = specialDate(date);
    const chosen = ui.selected.includes(date);
    const title = (
      <>
        <span>יום {WEEKDAYS[weekdayOf(date)]}</span>
        <span className="num">{fmtShort(date)}</span>
      </>
    );
    return (
      <section
        ref={setNodeRef}
        className={`${css.day} ${shiftOver || chosen ? css.over : ''} ${date === today() ? css.isToday : ''}`}
        aria-label={fmtDay(date)}
        data-date={date}
      >
        <header className={css.dayHead} data-tour="assign-day-header">
          {editable ? (
            <button
              type="button"
              className={css.dayTitle}
              aria-pressed={chosen}
              aria-label={`בחירת ${fmtDay(date)}`}
              title={`בחירת היום, כדי להוסיף ${KIND_ONE[kind]} לכמה ימים יחד`}
              onClick={() => pick(date)}
            >
              {title}
            </button>
          ) : (
            <div className={css.dayTitle}>{title}</div>
          )}
          {special && (
            <span className={css.special} title={special}>
              {special}
            </span>
          )}
        </header>
        <div className={css.column}>
          {holding && editable && (
            <button
              type="button"
              className={`${hereClass} ${css.dayHere}`}
              onClick={() => {
                const h = ui.held!;
                board.drop(h, { date });
              }}
            >
              הוספה ליום הזה
            </button>
          )}
          <div className={css.cards}>
            {slots.map((s) => (
              <Card key={s.key} slot={s} board={board} editable={editable} />
            ))}
            {!slots.length && <p className={css.nobody}>אין {KIND_NAMES[kind]} ביום הזה</p>}
          </div>
          {kind === 'shift' && (
            <Tooltip
              title={free.length ? free.map((id) => board.people.find((p) => p.id === id)?.name).join(', ') : undefined}
            >
              <div
                className={css.free}
                tabIndex={free.length ? 0 : undefined}
                role="group"
                aria-label={`${free.length} ללא משמרת`}
              >
                <span className="num">{free.length}</span>
                <span>ללא משמרת</span>
              </div>
            </Tooltip>
          )}
        </div>
      </section>
    );
  },
);

const KIND_OF: Record<string, Kind> = { shifts: 'shift', chores: 'chore', absence: 'absence' };
/** The assignment board: two weeks, a column for every day, a card for every shift. */
export const Assign = observer(() => {
  const board = useBoard();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const box = useRef<HTMLDivElement>(null);
  const last = pathname.split('/').at(-1)!;
  const byUser = last === 'shibutzByUsers';
  const kind = KIND_OF[last] ?? 'shift';
  const me = session.me!;
  const { team, from, to } = board;
  const kinds = (['shift', 'chore', 'absence'] as Kind[]).filter(
    (k) => me.role === 'readonlyLead' || canAssign(me, k, team),
  );
  const editable = canAssign(me, kind, team);
  const base = pathname.startsWith('/taskAssigner') ? '/taskAssigner' : '/protected';
  const go = (users: boolean, k: Kind = kind) => {
    ui.setAssignView(users ? 'users' : 'shift');
    navigate(
      users ? `${base}/shibutzByUsers` : `${base}/${{ shift: 'shifts', chore: 'chores', absence: 'absence' }[k]}`,
    );
  };
  const ready = Boolean(board.roster.data && board.shiftsState.data && board.membersState.data);
  const { date } = ui;
  // The board opens on the chosen day, not on the Sunday it starts from.
  useEffect(() => {
    if (!ready || byUser) return;
    const el = box.current?.querySelector<HTMLElement>(`[data-date="${date}"]`);
    if (!el || !box.current) return;
    const a = el.getBoundingClientRect();
    const b = box.current.getBoundingClientRect();
    if (a.left < b.left - 4 || a.right > b.right + 4)
      box.current.scrollLeft = el.offsetLeft + el.offsetWidth - box.current.clientWidth - box.current.offsetLeft + 4;
  }, [ready, date, kind, byUser, team?.id]);

  const slider = useBoardSlider(box);
  const notes = useApi<Note[]>(byUser && team ? withQuery('/notes', { from, to, teams: [team.id] }) : null, 'notes');
  const count: Record<string, number> = {};
  for (const n of notes.data ?? []) count[n.date] = (count[n.date] ?? 0) + 1;
  if (board.teamState.data && !kinds.length) return <Navigate to="/notAuth" replace />;
  if (team && !byUser && !kinds.includes(kind)) return <Navigate to={`${base}/chores`} replace />;
  const chosen = ui.selected.length;
  return (
    <>
      <PageHeader title={byUser ? 'שיבוץ לפי עובדים' : `שיבוץ ${KIND_NAMES[kind]}`} subtitle={team?.name} tools />
      <div className={css.bar}>
        <div className={css.view} data-tour="assign-view-toggle">
          <span>תצוגה:</span>
          <Segmented
            aria-label="דרך השיבוץ"
            value={byUser}
            onChange={(v) => go(v as boolean)}
            options={[
              { value: false, label: 'שיבוץ לפי משמרות' },
              { value: true, label: 'שיבוץ לפי עובדים' },
            ]}
          />
        </div>
        <BoardSlider at={slider.at} slide={slider.slide} label="גלילת הלוח לאורך השבועיים" />
        <div className={css.narrow}>
          <RangeNav
            label={fmtRange(from, to)}
            unit="שבוע"
            onPrevious={() => ui.setDate(addDays(ui.date, -7))}
            onNext={() => ui.setDate(addDays(ui.date, 7))}
            onToday={goToday}
          />
        </div>
        {!byUser && kinds.length > 1 && (
          <div className={css.kinds} data-tour="assign-type-buttons">
            <Segmented<Kind>
              aria-label="מה משבצים"
              value={kind}
              onChange={(k) => go(false, k)}
              options={kinds.map((k) => ({
                value: k,
                label: (
                  <>
                    {k === kind ? <BsCheckCircle aria-hidden="true" /> : <BsCircle aria-hidden="true" />}
                    {KIND_NAMES[k]}
                  </>
                ),
              }))}
            />
          </div>
        )}
      </div>
      {ui.people.length > 0 && (
        <p role="status">
          מוצגים רק השיבוצים של{' '}
          {ui.people
            .map((id) => board.people.find((p) => p.id === id)?.name)
            .filter(Boolean)
            .join(', ')}
          .{' '}
          <Button type="link" onClick={() => ui.setPeople([])}>
            הצגת כולם
          </Button>
        </p>
      )}
      {ui.selecting && !byUser && (
        <div className={css.picking} role="status">
          <span>{chosen ? `נבחרו ${chosen}. גררו עובד לאחד מהם, והוא ישובץ בכולם.` : 'סמנו כרטיסים או ימים.'}</span>
          <Button size="small" onClick={() => ui.setSelecting(false)}>
            סיום הבחירה
          </Button>
        </div>
      )}
      <Ready
        of={[board.teamState, board.roster, board.shiftsState, board.membersState]}
        skeleton={<Skeleton rows={1} height={560} />}
      >
        {() =>
          byUser ? (
            <WorkerTable
              days={daysFrom(from, 14)}
              members={board.members.filter(
                (m) =>
                  m.active &&
                  (!ui.people.length || ui.people.includes(m.person.id)) &&
                  (!m.onCall || m.activeDates.some((d) => d >= from && d <= to)),
              )}
              roster={board.roster.data!}
              team={team!}
              kinds={kinds}
              choices={board.active.filter((s) => canAssign(me, s.kind, team))}
              box={box}
              onScroll={slider.onScroll}
              dayHead={(d) => <DayHead date={d} team={team!.id} count={count[d] ?? 0} look="table" />}
            />
          ) : !board.active.some((s) => s.kind === kind) && !board.assignments.length ? (
            <Empty
              icon={<AppstoreAddOutlined aria-hidden="true" />}
              title={`עדיין אין ${KIND_NAMES[kind]} בצוות`}
              text="אחרי שמגדירים אותן, הן מופיעות כאן ואפשר לשבץ."
              action={
                <Button type="primary" onClick={() => navigate('/protected/config')}>
                  להגדרות הצוות
                </Button>
              }
            />
          ) : (
            <div
              className={css.board}
              ref={box}
              onScroll={slider.onScroll}
              data-tour="assign-board"
              tabIndex={0}
              role="region"
              aria-label="לוח השיבוץ"
            >
              {daysFrom(from, 14).map((d) => (
                <Day key={d} date={d} kind={kind} board={board} editable={editable} />
              ))}
            </div>
          )
        }
      </Ready>
    </>
  );
});
