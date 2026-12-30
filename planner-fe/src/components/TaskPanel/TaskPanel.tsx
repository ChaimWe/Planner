import { FlagOutlined } from '@ant-design/icons';
import { Button, Checkbox, Input } from 'antd';
import { observer } from 'mobx-react';
import { useEffect, useState } from 'react';
import {
  BsCheckCircleFill,
  BsChevronDown,
  BsCircle,
  BsPencil,
  BsPencilFill,
  BsPlusCircle,
  BsTrash,
} from 'react-icons/bs';
import { addTask, changeTask, ensureAssignment, removeTask, saveLeadNote } from '../../services/roster.actions';
import { session } from '../../stores/session.store';
import { ui } from '../../stores/ui.store';
import type { Assignment, PersonLite, Shift, Task } from '../../types/types';
import { shiftVars } from '../../utils/color';
import { fmtDay, fmtTimes } from '../../utils/dates';
import { canManageTasks, isLead } from '../../utils/permissions';
import { Avatar } from '../common/Avatar';
import css from './TaskPanel.module.css';

const NewTask = ({ assignment, person, label }: { assignment: Assignment; person: string | null; label: string }) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const add = () => {
    const v = text.trim();
    if (!v) return;
    setText('');
    void addTask(assignment, v, person);
  };
  if (!open)
    return (
      <button type="button" className={css.addRow} onClick={() => setOpen(true)} data-tour="tour-add-task">
        <BsPlusCircle aria-hidden="true" />
        {label}
      </button>
    );
  return (
    <div className={css.add} data-tour="tour-new-task-input">
      <Input
        autoFocus
        value={text}
        maxLength={30}
        showCount
        aria-label={label}
        placeholder="מה צריך לעשות? Enter מוסיף"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            add();
          }
          if (e.key === 'Escape') {
            e.stopPropagation();
            setOpen(false);
            setText('');
          }
        }}
      />
      <Button
        onClick={() => {
          if (text.trim()) add();
          else setOpen(false);
        }}
      >
        {text.trim() ? 'הוספה' : 'סגירה'}
      </Button>
    </div>
  );
};

const TaskRow = ({
  assignment,
  task,
  mayTick,
  mayManage,
}: {
  assignment: Assignment;
  task: Task;
  mayTick: boolean;
  mayManage: boolean;
}) => {
  const [text, setText] = useState<string | null>(null);
  const save = () => {
    const v = text?.trim();
    setText(null);
    if (v && v !== task.text) void changeTask(assignment, task, { text: v });
  };
  if (text !== null)
    return (
      <li className={css.add}>
        <Input
          autoFocus
          value={text}
          maxLength={30}
          showCount
          aria-label={`שינוי המשימה ${task.text}`}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              save();
            }
            if (e.key === 'Escape') {
              e.stopPropagation();
              setText(null);
            }
          }}
        />
        <Button onClick={save}>שמירה</Button>
      </li>
    );
  return (
    <li className={css.task}>
      <Checkbox
        checked={task.done}
        disabled={!mayTick || task.id.startsWith('new-')}
        onChange={(e) => changeTask(assignment, task, { done: e.target.checked })}
      >
        <span className={task.done ? css.done : undefined} dir="auto">
          {task.text}
        </span>
      </Checkbox>
      {mayManage ? (
        <>
          <Button
            type="text"
            icon={<BsPencil aria-hidden="true" />}
            disabled={task.id.startsWith('new-')}
            aria-label={`שינוי המשימה ${task.text}`}
            onClick={() => setText(task.text)}
          />
          <Button
            type="text"
            icon={<BsTrash aria-hidden="true" />}
            aria-label={`מחיקת המשימה ${task.text}`}
            onClick={() => removeTask(assignment, task)}
          />
        </>
      ) : (
        !task.id.startsWith('new-') && (
          <Button
            type="text"
            icon={<FlagOutlined aria-hidden="true" />}
            aria-label={`דיווח על המשימה ${task.text}`}
            onClick={() => ui.open({ name: 'report', kind: 'task', target: task.id, text: task.text })}
          />
        )
      )}
    </li>
  );
};

/** Everything about one shift on one day: the lead's note, who is there, the shared tasks and the personal ones. */
export const TaskPanel = observer(
  ({
    shift,
    date,
    assignment,
    people,
  }: {
    shift: Shift;
    date: string;
    assignment: Assignment | undefined;
    people: PersonLite[];
  }) => {
    const me = session.me!;
    const lead = isLead(me);
    const manage = canManageTasks(me);
    const [note, setNote] = useState(assignment?.leadNote ?? '');
    useEffect(() => setNote(assignment?.leadNote ?? ''), [assignment?.leadNote, assignment?.id]);
    const here = (assignment?.people ?? []).map(
      (id) => people.find((p) => p.id === id) ?? { id, name: 'משתמש שנמחק', username: '' },
    );
    const general = assignment?.tasks.filter((t) => !t.person) ?? [];
    const mine = assignment?.people.includes(me.id) ?? false;
    const seesAll = manage || lead || me.role === 'readonlyLead';
    const [turned, setTurned] = useState<Record<string, boolean>>({});
    const saveNote = () => {
      if (assignment && note.trim() !== assignment.leadNote) void saveLeadNote(assignment, note.trim());
    };
    return (
      <div className={css.panel} style={shiftVars(shift.color)} data-tour="task-modal">
        <header className={css.head}>
          <h2>{shift.title}</h2>
          <p>
            <span className="sr-only">{fmtDay(date)}, </span>
            <span className="num">{fmtTimes(shift)}</span>
          </p>
          {shift.notes && <p className={css.notes}>{shift.notes}</p>}
        </header>
        <div className={css.content}>
          <div className={css.lead}>
            {lead && assignment ? (
              <>
                <BsPencilFill aria-hidden="true" />
                <Input
                  variant="borderless"
                  aria-label="הערת ראש הצוות"
                  value={note}
                  maxLength={50}
                  placeholder="הוסף הערת ראש..."
                  onChange={(e) => setNote(e.target.value)}
                  onBlur={saveNote}
                  onPressEnter={saveNote}
                />
              </>
            ) : (
              <>
                <p className={assignment?.leadNote ? undefined : css.muted} dir="auto">
                  {assignment?.leadNote || 'אין הערת ראש'}
                </p>
                {!lead && assignment?.leadNote && (
                  <Button
                    type="text"
                    icon={<FlagOutlined aria-hidden="true" />}
                    aria-label="דיווח על ההערה"
                    onClick={() =>
                      ui.open({ name: 'report', kind: 'leadNote', target: assignment.id, text: assignment.leadNote })
                    }
                  />
                )}
              </>
            )}
          </div>
          {!assignment && lead && (
            <div>
              <Button onClick={() => ensureAssignment(shift.id, date)}>פתיחת המשמרת להוספת משימות</Button>
            </div>
          )}
          {assignment && (
            <section className={css.section}>
              <h3>משימות כלליות</h3>
              {general.length ? (
                <ul className={`plain-list ${css.tasks}`}>
                  {general.map((t) => (
                    <TaskRow key={t.id} assignment={assignment} task={t} mayTick={manage || mine} mayManage={manage} />
                  ))}
                </ul>
              ) : (
                <p className={css.muted}>אין משימות כלליות</p>
              )}
              {manage && <NewTask assignment={assignment} person={null} label="הוספת משימה כללית" />}
            </section>
          )}
          {here.length ? (
            <ul
              className={`plain-list ${css.people}`}
              aria-label={`נוכחים (${here.length}${shift.staffing ? ` מתוך ${shift.staffing}` : ''})`}
            >
              {here.map((p) => {
                const own = assignment!.tasks.filter((t) => t.person === p.id);
                const may = seesAll || p.id === me.id;
                // Opens by itself for whoever has tasks; a press opens or closes it.
                const open = may && (turned[p.id] ?? own.length > 0);
                const face = (
                  <>
                    <Avatar id={p.id} name={p.name} big />
                    <span className={css.name}>
                      <span>{p.name}</span>
                      {p.username && <small dir="ltr">{p.username}</small>}
                    </span>
                  </>
                );
                return (
                  <li key={p.id} className={css.person} data-tour="tour-user-row">
                    {may ? (
                      <button
                        type="button"
                        className={css.face}
                        aria-expanded={open}
                        onClick={() => setTurned({ ...turned, [p.id]: !open })}
                      >
                        {face}
                        {own.length > 0 && own.every((t) => t.done) ? (
                          <BsCheckCircleFill className={css.state} role="img" aria-label="הכול בוצע" />
                        ) : (
                          <BsCircle className={css.state} aria-hidden="true" />
                        )}
                        {open && <BsChevronDown aria-hidden="true" />}
                      </button>
                    ) : (
                      <div className={css.face}>{face}</div>
                    )}
                    {open && (
                      <div className={css.own}>
                        {own.length ? (
                          <ul className={`plain-list ${css.tasks}`}>
                            {own.map((t) => (
                              <TaskRow
                                key={t.id}
                                assignment={assignment!}
                                task={t}
                                mayTick={manage || p.id === me.id}
                                mayManage={manage}
                              />
                            ))}
                          </ul>
                        ) : (
                          <p className={css.muted}>אין משימות אישיות</p>
                        )}
                        {manage && <NewTask assignment={assignment!} person={p.id} label="הוסף משימה למשתמש" />}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={css.muted}>עדיין אין שיבוצים למשמרת הזו</p>
          )}
        </div>
      </div>
    );
  },
);
