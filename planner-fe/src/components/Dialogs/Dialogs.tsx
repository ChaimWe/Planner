import { CheckCircleOutlined } from '@ant-design/icons';
import { Button, Checkbox, Input, Modal } from 'antd';
import { observer } from 'mobx-react';
import { useState } from 'react';
import { BsClipboardCheck } from 'react-icons/bs';
import { useRoster, useShifts, useTeams } from '../../hooks/useTeams';
import { api } from '../../services/api';
import { errorText } from '../../services/errors';
import { notify } from '../../services/notify';
import { changeTask } from '../../services/roster.actions';

import { session } from '../../stores/session.store';
import { ui, type Dialog } from '../../stores/ui.store';
import { addDays, dayjs, fmtDay, today } from '../../utils/dates';
import { byOrder } from '../../utils/roster';
import { Empty } from '../common/Empty';
import { Ready } from '../common/Ready';
import { ShiftChip } from '../common/ShiftChip';
import { NotesPanel } from '../NotesPanel/NotesPanel';
import { TaskPanel } from '../TaskPanel/TaskPanel';
import { VacationsDialog } from '../Vacations/Vacations';
import css from './Dialogs.module.css';

const close = () => ui.open(null);
type Of<N> = Extract<NonNullable<Dialog>, { name: N }>;

const TasksDialog = observer(({ d }: { d: Of<'tasks'> }) => {
  const { teams, team } = useTeams();
  // A manager opens a shift of any team they cover, not only of the chosen one.
  const ids = d.team ? [d.team] : team ? [team.id] : undefined;
  const roster = useRoster(d.date, d.date, teams.length ? ids : undefined);
  const shifts = useShifts(ids);
  return (
    <Modal
      open
      footer={null}
      onCancel={close}
      className="bare"
      width="max(25vw, 360px)"
      title={<span className="sr-only">פרטי המשמרת</span>}
    >
      <Ready of={[roster, shifts]}>
        {() => {
          const a = roster.data!.assignments.find((x) => x.shift === d.shift);
          const shift = [...roster.data!.shifts, ...shifts.data!].find((s) => s.id === d.shift);
          return shift ? (
            <TaskPanel shift={shift} date={d.date} assignment={a} people={roster.data!.people} />
          ) : (
            <Empty title="המשמרת לא נמצאה" text="ייתכן שהיא הוסרה מהלוח." />
          );
        }}
      </Ready>
    </Modal>
  );
});
const DayTasksDialog = observer(({ date }: { date: string }) => {
  const { team } = useTeams();
  const roster = useRoster(date, date, team ? [team.id] : undefined);
  return (
    <Modal
      open
      footer={null}
      onCancel={close}
      centered
      width={520}
      className={css.mirror}
      title={
        <span className={css.dayTitle}>
          <span>
            כל המשימות של היום - <span className="num">{dayjs(date).format('D.M.YYYY')}</span>
          </span>
          <BsClipboardCheck aria-hidden="true" />
        </span>
      }
    >
      <div data-tour="day-tasks">
        <Ready of={[roster]}>
          {() => {
            const rows = roster
              .data!.assignments.flatMap((a) => {
                const s = roster.data!.shifts.find((x) => x.id === a.shift);
                return s && s.kind !== 'absence' ? [{ a, s }] : [];
              })
              .sort((x, y) => byOrder(x.s, y.s));
            return rows.length ? (
              <div className={css.day}>
                {rows.map(({ a, s }) => (
                  <TaskPanel key={a.id} shift={s} date={date} assignment={a} people={roster.data!.people} />
                ))}
              </div>
            ) : (
              <Empty
                icon={<CheckCircleOutlined aria-hidden="true" />}
                title="אין משימות ליום הזה"
                text="משימות מופיעות כאן אחרי ששיבצו מישהו למשמרת."
              />
            );
          }}
        </Ready>
      </div>
    </Modal>
  );
});
/** The worker's own unfinished tasks, from the last three months on. */
const OpenTasksDialog = observer(() => {
  const { teams } = useTeams();
  const me = session.me!;
  const roster = useRoster(
    addDays(today(), -90),
    addDays(today(), 60),
    teams.length ? teams.map((t) => t.id) : undefined,
  );
  return (
    <Modal open footer={null} onCancel={close} title="המשימות הפתוחות שלי">
      <Ready of={[roster]}>
        {() => {
          const rows = roster
            .data!.assignments.filter((a) => a.people.includes(me.id))
            .flatMap((a) =>
              a.tasks
                .filter((t) => !t.done && (!t.person || t.person === me.id))
                .map((t) => ({ a, t, s: roster.data!.shifts.find((x) => x.id === a.shift)! })),
            );
          return rows.length ? (
            <ul className="plain-list">
              {rows.map(({ a, t, s }) => (
                <li key={t.id} className={css.row}>
                  <Checkbox checked={t.done} onChange={() => changeTask(a, t, { done: true })}>
                    {t.text}
                  </Checkbox>
                  <Button
                    type="link"
                    onClick={() =>
                      ui.open({
                        name: 'tasks',
                        shift: s.id,
                        date: a.date,
                        team: a.teams.find((x) => teams.some((y) => y.id === x)),
                      })
                    }
                  >
                    <ShiftChip shift={s} /> {fmtDay(a.date)}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={<CheckCircleOutlined aria-hidden="true" />} title="הכול בוצע" text="אין לכם משימות פתוחות." />
          );
        }}
      </Ready>
    </Modal>
  );
});

const Contact = ({ label, address }: { label: string; address: string }) => (
  <div>
    <dt>{label}</dt>
    <dd>
      {address ? (
        <a href={address.includes('@') ? `mailto:${address}` : address} dir="ltr">
          {address}
        </a>
      ) : (
        <span className={css.missing}>הכתובת עוד לא הוגדרה. פנו לראש הצוות שלכם.</span>
      )}
    </dd>
  </div>
);
export const ContactDialog = observer(() => {
  const c = (session.me ?? session.visitor)!.config.contact;
  return (
    <Modal
      open
      footer={null}
      onCancel={close}
      width="max(50vw, 520px)"
      title={<span className={css.big}>צור קשר</span>}
    >
      <p className={css.lead}>אנחנו כאן בשבילכם.</p>
      <dl className={css.contact}>
        <Contact label="לקבלת מענה לכל שאלה או תקלה" address={c.support} />
        <Contact label="להמלצות ושיפורים במערכת" address={c.product} />
        <Contact label="רכז נגישות" address={c.accessibility} />
      </dl>
    </Modal>
  );
});
const ReportDialog = ({ d }: { d: Of<'report'> }) => {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async () => {
    setBusy(true);
    try {
      await api.post('/reports', { kind: d.kind, target: d.target, reason: reason.trim() });
      notify.success('הדיווח נשלח לאדמין');
      close();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      title="דיווח על טקסט פוגעני"
      onCancel={close}
      onOk={send}
      okText="שליחת הדיווח"
      cancelText="ביטול"
      confirmLoading={busy}
    >
      <p className={css.quote} dir="auto">
        {d.text}
      </p>
      <div className={css.field}>
        <label htmlFor="report-reason">מה הבעיה? (לא חובה)</label>
        <Input.TextArea
          id="report-reason"
          value={reason}
          maxLength={200}
          showCount
          rows={3}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
      <p>הדיווח מגיע לאדמין של המערכת עם השם שלכם ועם הטקסט.</p>
      {error && <p role="alert">{error}</p>}
    </Modal>
  );
};

export const Dialogs = observer(() => {
  const d = ui.dialog;
  if (!d) return null;
  switch (d.name) {
    case 'tasks':
      return <TasksDialog key={`${d.shift}${d.date}`} d={d} />;
    case 'dayTasks':
      return <DayTasksDialog date={d.date} />;
    case 'openTasks':
      return <OpenTasksDialog />;
    case 'notes':
      return (
        <Modal
          open
          footer={null}
          onCancel={close}
          width={520}
          className={css.notes}
          title={<span className="sr-only">הודעות, {fmtDay(d.date)}</span>}
        >
          <div data-tour="day-notes">
            <NotesPanel team={d.team} date={d.date} heading={false} />
          </div>
        </Modal>
      );
    case 'vacations':
      return <VacationsDialog tab={d.tab} close={close} />;
    case 'contact':
      return <ContactDialog />;
    case 'report':
      return <ReportDialog d={d} />;
  }
});
