import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  DragOutlined,
  EditOutlined,
  InboxOutlined,
  PlusOutlined,
  StarFilled,
  StarOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Badge, Button, Modal, Popover, Tooltip } from 'antd';
import { observer } from 'mobx-react';
import { useEffect, useState } from 'react';
import { BsListCheck, BsPeopleFill, BsSliders } from 'react-icons/bs';
import { useSearchParams } from 'react-router-dom';
import { Empty } from '../../components/common/Empty';
import { PageHeader } from '../../components/common/PageHeader';
import { Ready } from '../../components/common/Ready';
import { TeamPicker } from '../../components/common/TeamPicker';
import { useShifts, useTeams } from '../../hooks/useTeams';
import { api } from '../../services/api';
import { confirm, notify } from '../../services/notify';
import { notifyUndo } from '../../services/undo';
import { dataStore } from '../../stores/data.store';
import { session } from '../../stores/session.store';
import type { Kind, Shift } from '../../types/types';
import { shiftVars } from '../../utils/color';
import { WEEKDAYS, WEEKDAYS_SHORT, fmtTimes } from '../../utils/dates';
import { canEdit, canManageShift, canSetWeight, isAdmin } from '../../utils/permissions';
import { KEY_SHIFT, KIND_NAMES, KIND_ONE, byOrder } from '../../utils/roster';
import { ColorField } from '../../components/ShiftForm/ColorField';
import { DailyTasks } from './DailyTasks';
import { ShiftForm, type NewShift } from '../../components/ShiftForm/ShiftForm';
import { teamNames } from '../../components/TableEditor/TableEditor';
import css from './Config.module.css';

type Group = 'fixed' | 'optional' | 'department';
const GROUP_NAMES: Record<Group, string> = { fixed: 'קבועות', optional: 'אופציונליות', department: 'מחלקות' };
const groupOf = (s: Shift): Group => (s.scope === 'department' ? 'department' : s.optional ? 'optional' : 'fixed');
const patch = async (s: Shift, body: Partial<Shift>) => {
  dataStore.patch<Shift[]>('/shifts', (list) =>
    Array.isArray(list) ? list.map((x) => (x.id === s.id ? { ...x, ...body } : x)) : list,
  );
  try {
    await api.patch(`/shifts/${s.id}`, body);
  } catch (e) {
    notify.error(e);
  } finally {
    dataStore.invalidate('shifts');
  }
};
export const setArchived = async (s: Shift, archived: boolean) => {
  const send = async (v: boolean) => {
    try {
      await api.put(`/shifts/${s.id}/archived`, { archived: v });
      return true;
    } catch (e) {
      notify.error(e);
      return false;
    } finally {
      dataStore.invalidate('shifts');
    }
  };
  if (await send(archived))
    notifyUndo(archived ? `${s.title} הועבר לארכיון` : `${s.title} שוחזר`, () => {
      void send(!archived);
    });
};

const WEIGHTS = [0, 0.5, 1, 1.5, 2];
/** The score of a shift: a row of round buttons that opens beside its button. */
const Weight = ({ s }: { s: Shift }) => {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      placement="left"
      arrow={false}
      classNames={{ root: css.scalePop }}
      content={
        <div
          className={css.scale}
          style={shiftVars(s.color)}
          role="group"
          aria-label={`ניקוד לחישוב סטטיסטי של ${s.title}`}
        >
          {WEIGHTS.map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={s.weight === v}
              aria-label={`ניקוד: ${v}`}
              onClick={() => {
                setOpen(false);
                if (v !== s.weight) void patch(s, { weight: v });
              }}
            >
              {v}
            </button>
          ))}
        </div>
      }
    >
      <Tooltip title="ניקוד לחישוב סטטיסטי">
        <button type="button" className={css.act} aria-expanded={open} aria-label={`ניקוד: ${s.weight}, ${s.title}`}>
          <BsSliders aria-hidden="true" />
        </button>
      </Tooltip>
    </Popover>
  );
};

interface CardProps {
  s: Shift;
  edit?: (s: Shift) => void;
  tasks?: (s: Shift) => void;
  move?: (step: number) => void;
  index?: number;
  last?: boolean;
}
const Card = observer(({ s, edit, tasks, move, index = 0, last }: CardProps) => {
  const { teams } = useTeams();
  const me = session.me!;
  const may = canManageShift(me, s.scope);
  const mayEdit = may && !s.archivedAt;
  const { setNodeRef, attributes, listeners, transform, transition, isDragging, isOver } = useSortable({
    id: s.id,
    disabled: !move,
  });
  const remove = async () => {
    if (
      !(await confirm(
        `למחוק את ${s.title} לצמיתות?`,
        'כל השיבוצים של הפריט הזה יימחקו איתו. אי אפשר לבטל את זה.',
        'מחיקה לצמיתות',
      ))
    )
      return;
    try {
      await api.del(`/shifts/${s.id}`);
      notify.success(`${s.title} נמחק`);
    } catch (e) {
      notify.error(e);
    } finally {
      dataStore.invalidate('shifts', 'assignments');
    }
  };
  const names = s.scope === 'department' ? teamNames(s, teams).split(', ') : [];
  return (
    <article
      ref={setNodeRef}
      data-tour="config-shift-card"
      id={`shift-${s.id}`}
      aria-label={s.title}
      className={`${css.card} ${isOver && !isDragging ? css.target : ''}`}
      style={{
        ...shiftVars(s.color),
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.6 : undefined,
        zIndex: isDragging ? 5 : undefined,
      }}
    >
      <header className={css.cardHead} data-tour="config-card-header">
        {move && (
          <Tooltip title="גרירה לשינוי הסדר">
            <button
              type="button"
              className={css.handle}
              {...attributes}
              {...listeners}
              aria-label={`גרירה לשינוי הסדר: ${s.title}`}
            >
              <span aria-hidden="true">{index + 1}</span>
              <DragOutlined aria-hidden="true" />
            </button>
          </Tooltip>
        )}
        <h2 className={css.title}>{s.title}</h2>
        {move && (
          <span className={css.arrows}>
            <button
              type="button"
              className={css.headButton}
              disabled={index === 0}
              aria-label={`העברת ${s.title} מקום אחד קדימה`}
              onClick={() => move(-1)}
            >
              <ArrowRightOutlined aria-hidden="true" />
            </button>
            <button
              type="button"
              className={css.headButton}
              disabled={last}
              aria-label={`העברת ${s.title} מקום אחד אחורה`}
              onClick={() => move(1)}
            >
              <ArrowLeftOutlined aria-hidden="true" />
            </button>
          </span>
        )}
        {s.kind === 'shift' && !s.archivedAt && (
          <Tooltip title={s.operational ? KEY_SHIFT : `סימון כ${KEY_SHIFT}`}>
            <button
              type="button"
              className={css.headButton}
              disabled={!mayEdit}
              aria-pressed={s.operational}
              aria-label={`${KEY_SHIFT}: ${s.title}`}
              onClick={() => patch(s, { operational: !s.operational })}
            >
              {s.operational ? <StarFilled aria-hidden="true" /> : <StarOutlined aria-hidden="true" />}
            </button>
          </Tooltip>
        )}
      </header>
      <div className={css.body}>
        <div className={css.info}>
          <ClockCircleOutlined aria-hidden="true" />
          <span className={`${css.time} num`}>{fmtTimes(s)}</span>
          {s.staffing > 0 && (
            <span className={`${css.staffing} num`}>
              <BsPeopleFill role="img" aria-label="עובדים נדרשים" /> {s.staffing}
            </span>
          )}
        </div>
        {s.kind === 'shift' && !s.optional && (
          <div className={css.info}>
            <CalendarOutlined aria-hidden="true" />
            <div
              className={css.days}
              aria-label={`ימים: ${s.weekdays.map((d) => WEEKDAYS[d]).join(', ') || 'אין'}`}
              role="img"
            >
              {WEEKDAYS_SHORT.map((d, i) => (
                <span key={d} className={s.weekdays.includes(i) ? css.dayOn : undefined}>
                  {d}
                </span>
              ))}
            </div>
          </div>
        )}
        <p className={`${css.notes} ${s.notes ? '' : css.noNotes}`}>{s.notes || 'אין הערות...'}</p>
        {names.length > 0 && (
          <div className={css.teams} title={names.join(', ')}>
            <span className="sr-only">צוותים: {names.join(', ')}</span>
            {names.slice(0, 3).map((n) => (
              <span key={n} aria-hidden="true">
                {n}
              </span>
            ))}
            {names.length > 3 && <span aria-hidden="true">+{names.length - 3}</span>}
          </div>
        )}
      </div>
      <footer className={css.foot} data-tour="config-card-footer">
        {s.archivedAt ? (
          <>
            <span />
            {
              <span className={css.acts}>
                {may && (
                  <Tooltip title="הוצאה מהארכיון">
                    <button
                      type="button"
                      className={css.act}
                      aria-label={`שחזור ${s.title}`}
                      onClick={() => setArchived(s, false)}
                    >
                      <UndoOutlined aria-hidden="true" />
                    </button>
                  </Tooltip>
                )}
                {isAdmin(me) && !s.locked && (
                  <Tooltip title="מחיקה לצמיתות">
                    <button type="button" className={css.act} aria-label={`מחיקת ${s.title} לצמיתות`} onClick={remove}>
                      <DeleteOutlined aria-hidden="true" />
                    </button>
                  </Tooltip>
                )}
              </span>
            }
          </>
        ) : mayEdit ? (
          <>
            <span className={css.acts}>
              {s.kind !== 'absence' && !s.locked && (
                <Tooltip title="משימות קבועות">
                  <button
                    type="button"
                    className={css.act}
                    aria-label={`משימות קבועות של ${s.title}`}
                    onClick={() => tasks?.(s)}
                  >
                    <BsListCheck aria-hidden="true" />
                  </button>
                </Tooltip>
              )}
              {s.kind !== 'absence' && canSetWeight(me) && <Weight s={s} />}
            </span>
            <span className={css.acts}>
              {s.locked ? (
                <ColorField
                  kind={s.kind}
                  locked
                  value={s.color}
                  label={`שינוי הצבע של ${s.title}`}
                  onSave={(color) => patch(s, { color })}
                />
              ) : (
                <>
                  <Tooltip title="עריכה">
                    <button type="button" className={css.act} aria-label={`עריכת ${s.title}`} onClick={() => edit?.(s)}>
                      <EditOutlined aria-hidden="true" />
                    </button>
                  </Tooltip>
                  {isAdmin(me) && (
                    <Tooltip title="מחיקה לצמיתות">
                      <button
                        type="button"
                        className={css.act}
                        aria-label={`מחיקת ${s.title} לצמיתות`}
                        onClick={remove}
                      >
                        <DeleteOutlined aria-hidden="true" />
                      </button>
                    </Tooltip>
                  )}
                  <Tooltip title="העברה לארכיון">
                    <button
                      type="button"
                      className={css.act}
                      aria-label={`העברת ${s.title} לארכיון`}
                      onClick={() => setArchived(s, true)}
                    >
                      <InboxOutlined aria-hidden="true" />
                    </button>
                  </Tooltip>
                </>
              )}
            </span>
          </>
        ) : (
          <span className={css.muted}>לצפייה בלבד</span>
        )}
      </footer>
    </article>
  );
});

export const Config = observer(() => {
  const { team, ...teamState } = useTeams();
  const [params, setParams] = useSearchParams();
  const kind = (params.get('kind') as Kind) || 'shift';
  const [group, setGroup] = useState<Group>('fixed');
  const [archive, setArchive] = useState(false);
  const [form, setForm] = useState<{ shift?: Shift; preset?: NewShift } | null>(null);
  const [tasks, setTasks] = useState<Shift | null>(null);
  const state = useShifts(team ? [team.id] : undefined);
  const old = useShifts(team ? [team.id] : undefined, true);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const list = state.data ?? [];
  // A link from the statistics page opens one shift for editing.
  const editId = params.get('editShift');
  useEffect(() => {
    const s = editId && list.find((x) => x.id === editId);
    if (!s) return;
    setGroup(groupOf(s));
    setForm({ shift: s });
    setParams(s.kind === 'shift' ? {} : { kind: s.kind }, { replace: true });
    // Once for every link, when the list has arrived; not again when a shift in it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId, list.length]);

  const me = session.me!;
  const here = (s: Shift) => s.kind === kind && (kind !== 'shift' || groupOf(s) === group);
  const shown = list.filter(here).sort(byOrder);
  const archived = (old.data ?? []).filter(here);
  const count = (g: Group) => list.filter((s) => s.kind === 'shift' && groupOf(s) === g).length;
  const scope = kind === 'shift' && group === 'department' ? ('department' as const) : ('team' as const);
  const sortable = canEdit(me) && kind === 'shift' && group === 'fixed';
  const reorder = async (from: number, to: number) => {
    if (to < 0 || to >= shown.length || from === to) return;
    const ids = arrayMove(shown, from, to).map((s) => s.id);
    dataStore.patch<Shift[]>('/shifts', (l) =>
      Array.isArray(l) ? l.map((x) => (ids.includes(x.id) ? { ...x, order: ids.indexOf(x.id) } : x)) : l,
    );
    try {
      await api.put('/shifts/order', { team: team!.id, ids });
      notify.success('הסדר עודכן');
    } catch (e) {
      notify.error(e);
    } finally {
      dataStore.invalidate('shifts');
    }
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over)
      void reorder(
        shown.findIndex((s) => s.id === active.id),
        shown.findIndex((s) => s.id === over.id),
      );
  };
  const canAdd = canManageShift(me, scope) && Boolean(team);
  const open = (to: { kind?: Kind; group?: Group }) => {
    setForm(null);
    if (to.group) setGroup(to.group);
    if (to.kind) setParams(to.kind === 'shift' ? {} : { kind: to.kind }, { replace: true });
  };
  const add = () =>
    setForm({ preset: { kind, scope, optional: kind === 'shift' && group === 'optional', teams: [team!.id] } });
  const close = () => {
    const id = form?.shift?.id;
    setForm(null);
    // Focus goes back to the button that opened the form.
    setTimeout(
      () =>
        document
          .querySelector<HTMLElement>(id ? `#shift-${id} [aria-label^="עריכת"]` : '[data-tour="config-new-btn"] button')
          ?.focus(),
      60,
    );
  };
  const adding = Boolean(form?.preset);
  return (
    <div className={css.page} data-tour="config-page">
      <PageHeader title="הגדרות הצוות" subtitle={team?.name} />
      <div className={css.row}>
        <div className={css.group} role="group" aria-label="סוג הפעילות" data-tour="config-main-tabs">
          {(['shift', 'chore', 'absence'] as Kind[]).map((k) => (
            <button
              key={k}
              type="button"
              className={css.mainTab}
              aria-pressed={k === kind}
              onClick={() => open({ kind: k })}
            >
              {KIND_NAMES[k]}
            </button>
          ))}
        </div>
        {kind === 'shift' && (
          <div className={css.group} role="group" aria-label="סוג המשמרות" data-tour="config-type-tabs">
            <span>סוג:</span>
            {(Object.keys(GROUP_NAMES) as Group[]).map((g) => (
              <button
                key={g}
                type="button"
                className={css.typeTab}
                aria-pressed={g === group}
                onClick={() => open({ group: g })}
              >
                {GROUP_NAMES[g]}
                <span className={`${css.count} num`}>{count(g)}</span>
              </button>
            ))}
          </div>
        )}
        <div className={css.team}>
          <TeamPicker />
        </div>
      </div>
      <div className={css.area} data-tour="config-cards-area">
        <Ready of={[teamState, state]}>
          {() =>
            shown.length || adding ? (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                <SortableContext items={shown.map((s) => s.id)} strategy={rectSortingStrategy}>
                  <div className={`${css.list} ${kind === 'shift' ? '' : css.narrow}`}>
                    {shown.map((s, i) =>
                      form?.shift?.id === s.id ? (
                        <ShiftForm
                          key={s.id}
                          inline
                          order={sortable ? i + 1 : undefined}
                          shift={form.shift}
                          close={close}
                        />
                      ) : (
                        <Card
                          key={s.id}
                          s={s}
                          edit={(x) => setForm({ shift: x })}
                          tasks={setTasks}
                          move={sortable ? (step) => void reorder(i, i + step) : undefined}
                          index={i}
                          last={i === shown.length - 1}
                        />
                      ),
                    )}
                    {adding && (
                      <ShiftForm
                        key="new"
                        inline
                        order={sortable ? shown.length + 1 : undefined}
                        preset={form!.preset}
                        close={close}
                      />
                    )}
                  </div>
                </SortableContext>
              </DndContext>
            ) : (
              <Empty
                title={`אין כאן עדיין ${KIND_NAMES[kind]}`}
                action={
                  canAdd && (
                    <Button type="primary" icon={<PlusOutlined aria-hidden="true" />} onClick={add}>
                      הוספת {KIND_ONE[kind]}
                    </Button>
                  )
                }
              />
            )
          }
        </Ready>
      </div>
      {canAdd && (
        <div className={css.floats}>
          <span data-tour="config-archive-btn">
            <Tooltip title="ארכיון" placement="right">
              <Badge count={archived.length} size="small">
                <button
                  type="button"
                  className={css.float}
                  aria-label={`ארכיון (${archived.length})`}
                  onClick={() => setArchive(true)}
                >
                  <InboxOutlined aria-hidden="true" />
                </button>
              </Badge>
            </Tooltip>
          </span>
          <span data-tour="config-new-btn">
            <Tooltip title={`הוספת ${KIND_ONE[kind]}`} placement="right">
              <button
                type="button"
                className={`${css.float} ${css.plus}`}
                aria-label={`הוספת ${KIND_ONE[kind]}`}
                disabled={adding}
                onClick={add}
              >
                <PlusOutlined aria-hidden="true" />
              </button>
            </Tooltip>
          </span>
        </div>
      )}
      <Modal
        open={archive}
        onCancel={() => setArchive(false)}
        footer={null}
        width="max(40vw, 640px)"
        title={`ארכיון - ${kind === 'shift' ? GROUP_NAMES[group] : KIND_NAMES[kind]} (${archived.length})`}
        className={css.archive}
      >
        <Ready of={[old]}>
          {() =>
            archived.length ? (
              <div className={css.archiveList}>
                {archived.map((s) => (
                  <Card key={s.id} s={s} />
                ))}
              </div>
            ) : (
              <Empty title="הארכיון ריק" text="פריטים שתעבירו לארכיון יופיעו כאן, ואפשר לשחזר אותם." />
            )
          }
        </Ready>
      </Modal>
      {tasks && <DailyTasks shift={tasks} close={() => setTasks(null)} />}
    </div>
  );
});
