import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Input, Modal, Tooltip } from 'antd';
import { useState } from 'react';
import { api } from '../../services/api';
import { errorText } from '../../services/errors';
import { notify } from '../../services/notify';
import { dataStore } from '../../stores/data.store';
import type { Shift } from '../../types/types';
import { shiftVars } from '../../utils/color';
import { WEEKDAYS, fmtTimes } from '../../utils/dates';
import css from './DailyTasks.module.css';

const ALL = [0, 1, 2, 3, 4, 5, 6];
/** Tasks that come with the shift by themselves, by weekday: the days on one side, the tasks of the chosen day on the other. */
export const DailyTasks = ({ shift, close }: { shift: Shift; close: () => void }) => {
  const days = shift.kind === 'shift' && !shift.optional && shift.weekdays.length ? shift.weekdays : ALL;
  const [rows, setRows] = useState<Record<number, string[]>>(() =>
    Object.fromEntries(days.map((d) => [d, shift.dailyTasks.find((x) => x.weekday === d)?.tasks ?? []])),
  );
  const [day, setDay] = useState(days[0]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (list: string[]) => {
    setRows((r) => ({ ...r, [day]: list }));
    setError('');
  };
  const save = async () => {
    const blank = days.flatMap((d) => rows[d].map((t, i) => ({ d, t, i }))).find((x) => !x.t.trim());
    if (blank) {
      setDay(blank.d);
      setError('יש משימה ריקה. כתבו אותה או מחקו את השורה.');
      setTimeout(() => document.getElementById(`task-${blank.d}-${blank.i}`)?.focus(), 0);
      return;
    }
    setBusy(true);
    try {
      await api.put(`/shifts/${shift.id}/daily-tasks`, {
        dailyTasks: days
          .filter((d) => rows[d].length)
          .map((d) => ({ weekday: d, tasks: rows[d].map((t) => t.trim()) })),
      });
      dataStore.invalidate('shifts');
      notify.success('המשימות הקבועות נשמרו');
      close();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      width="max(35vw, 500px)"
      className={css.daily}
      title={<span className="sr-only">משימות קבועות: {shift.title}</span>}
      onCancel={close}
      maskClosable={false}
      footer={null}
    >
      <div className={css.dailyIn} style={shiftVars(shift.color)}>
        <header className={css.dailyHead}>
          <strong>{shift.title}</strong>
          <span className="num">{fmtTimes(shift)}</span>
        </header>
        <div className={css.dailyBody}>
          <div className={css.dayList} role="group" aria-label="יום בשבוע">
            {ALL.map((d) => (
              <button
                key={d}
                type="button"
                disabled={!days.includes(d)}
                aria-pressed={d === day}
                onClick={() => setDay(d)}
              >
                <strong>יום {WEEKDAYS[d]}</strong>
                {Boolean(rows[d]?.length) && (
                  <span className="num" aria-label={`${rows[d].length} משימות`}>
                    {rows[d].length}
                  </span>
                )}
              </button>
            ))}
          </div>
          <section className={css.dayTasks} aria-label={`יום ${WEEKDAYS[day]}`}>
            <h3>יום {WEEKDAYS[day]}</h3>
            <div className={css.taskList}>
              {rows[day].map((t, i) => (
                <div key={i} className={css.task}>
                  <Input
                    id={`task-${day}-${i}`}
                    variant="borderless"
                    placeholder="הקלדת משימה"
                    aria-label={`משימה ${i + 1}, יום ${WEEKDAYS[day]}`}
                    value={t}
                    maxLength={60}
                    autoFocus={!t}
                    onChange={(e) => set(rows[day].map((x, j) => (j === i ? e.target.value : x)))}
                    onPressEnter={() => {
                      if (t.trim()) set([...rows[day], '']);
                    }}
                  />
                  <Button
                    type="text"
                    icon={<DeleteOutlined aria-hidden="true" />}
                    aria-label={`מחיקת משימה ${i + 1}, יום ${WEEKDAYS[day]}`}
                    onClick={() => set(rows[day].filter((_, j) => j !== i))}
                  />
                </div>
              ))}
              {!rows[day].length && <p className={css.noTasks}>אין משימות ליום הזה</p>}
            </div>
            <div className={css.addTask}>
              <Tooltip title="הוספת משימה">
                <button
                  type="button"
                  aria-label="הוספת משימה"
                  disabled={rows[day].length >= 30}
                  onClick={() => set([...rows[day], ''])}
                >
                  <PlusOutlined aria-hidden="true" />
                </button>
              </Tooltip>
            </div>
          </section>
        </div>
        <p className={css.muted}>המשימות יופיעו לבד בכל שיבוץ חדש של המשמרת ביום הזה.</p>
        {error && (
          <p role="alert" className={css.error}>
            {error}
          </p>
        )}
        <footer className={css.dailyFoot}>
          <button type="button" className={css.save} disabled={busy} onClick={save}>
            שמירת המשימות
          </button>
        </footer>
      </div>
    </Modal>
  );
};
