import { QuestionCircleOutlined } from '@ant-design/icons';
import { Button, Input } from 'antd';
import { observer } from 'mobx-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ContactDialog } from '../../components/Dialogs/Dialogs';
import { ui } from '../../stores/ui.store';
import { Failed } from '../../components/common/Failed';
import { Skeleton } from '../../components/common/Skeleton';
import { api } from '../../services/api';
import { errorText } from '../../services/errors';
import { notify } from '../../services/notify';
import { session } from '../../stores/session.store';
import type { JoinRequest } from '../../types/types';
import { dayjs } from '../../utils/dates';
import { Split } from '../../components/Split/Split';
import css from './Register.module.css';

const STATUS = {
  progress: 'הבקשה בטיפול. אדמין יעבור עליה בקרוב.',
  confirm: 'הבקשה אושרה. צאו והיכנסו שוב כדי להתחיל.',
  canceled: 'הבקשה בוטלה. אפשר לשלוח בקשה חדשה.',
};
/** Someone the organisation knows and the site does not: how to get a team. */
export const Register = observer(() => {
  const { username } = useParams();
  const [request, setRequest] = useState<JoinRequest | null | undefined>();
  const [failed, setFailed] = useState<unknown>(null);
  const [step, setStep] = useState<'welcome' | 'form' | 'sent'>('welcome');
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ fullName: '', teamName: '', workId: '', role: '', reason: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const visitor = session.visitor;
  const load = () => {
    setFailed(null);
    api.get<{ request: JoinRequest | null }>('/join-requests/mine').then((r) => setRequest(r.request), setFailed);
  };
  useEffect(() => {
    document.title = 'בקשה לפתיחת צוות - Planner';
    if (visitor) load();
  }, [visitor]);
  if (session.status === 'loading')
    return (
      <main className="splash">
        <Skeleton />
      </main>
    );
  if (!visitor) return <Navigate to="/" replace />;
  if (username !== visitor.username)
    return <Navigate to={`/register/${encodeURIComponent(visitor.username)}`} replace />;
  const rules: Record<string, () => string> = {
    fullName: () => (f.fullName.trim().length < 2 ? 'חייב להקליד שם' : ''),
    teamName: () => (f.teamName.trim().length < 2 ? 'חייב להקליד שם צוות' : ''),
    workId: () => (/^\d{0,7}$/.test(f.workId.trim()) ? '' : 'עד 7 ספרות'),
    reason: () => (f.reason.trim().length < 2 ? 'כתבו כמה מילים' : ''),
  };
  const send = async () => {
    const e = Object.fromEntries(
      Object.entries(rules)
        .map(([k, r]) => [k, r()])
        .filter(([, v]) => v),
    );
    setErrors(e);
    if (Object.keys(e).length) {
      document.getElementById(`request-${Object.keys(e)[0]}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      await api.post('/join-requests', Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()])));
      setStep('sent');
      load();
    } catch (x) {
      setErrors({ all: errorText(x) });
    } finally {
      setBusy(false);
    }
  };
  const field = (k: keyof typeof f, label: string, max: number, extra: object = {}) => (
    <div className={css.field}>
      <label htmlFor={`request-${k}`}>{label}</label>
      <Input
        id={`request-${k}`}
        value={f[k]}
        maxLength={max}
        status={errors[k] ? 'error' : undefined}
        aria-invalid={Boolean(errors[k])}
        aria-describedby={errors[k] ? `request-${k}-error` : undefined}
        onChange={(e) => {
          setF({ ...f, [k]: e.target.value });
          setErrors((x) => ({ ...x, [k]: '' }));
        }}
        onBlur={() => setErrors((x) => ({ ...x, [k]: rules[k]?.() ?? '' }))}
        {...extra}
      />
      {errors[k] && (
        <span id={`request-${k}-error`} className={css.error}>
          {errors[k]}
        </span>
      )}
    </div>
  );
  const body = () => {
    if (failed) return <Failed error={failed} retry={load} />;
    if (request === undefined) return <Skeleton rows={3} height={48} />;
    if (step === 'form')
      return (
        <form
          className={css.form}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <h1>הגשת בקשה לפתיחת צוות</h1>
          {field('fullName', 'שם מלא', 60, { autoComplete: 'name', autoFocus: true })}
          <div className={css.field}>
            <label htmlFor="request-username">שם משתמש</label>
            <Input id="request-username" dir="ltr" value={visitor.username} disabled />
          </div>
          {field('teamName', 'שם הצוות', 40)}
          <div className={css.two}>
            {field('workId', 'מספר אישי (לא חובה)', 7, { inputMode: 'numeric', dir: 'ltr' })}
            {field('role', 'תפקיד (לא חובה)', 40)}
          </div>
          <div className={css.field}>
            <label htmlFor="request-reason">איך הגעתם לעמוד?</label>
            <Input.TextArea
              id="request-reason"
              rows={3}
              maxLength={300}
              showCount
              value={f.reason}
              status={errors.reason ? 'error' : undefined}
              aria-invalid={Boolean(errors.reason)}
              aria-describedby="request-reason-error"
              onChange={(e) => {
                setF({ ...f, reason: e.target.value });
                setErrors((x) => ({ ...x, reason: '' }));
              }}
              onBlur={() => setErrors((x) => ({ ...x, reason: rules.reason() }))}
            />
            {errors.reason && (
              <span id="request-reason-error" className={css.error}>
                {errors.reason}
              </span>
            )}
          </div>
          <p className={css.muted}>
            הפרטים נשמרים רק כדי לטפל בבקשה, ואדמין רואה אותם. פירוט ב<Link to="/privacy">מדיניות הפרטיות</Link>.
          </p>
          {errors.all && (
            <p role="alert" className={css.error}>
              {errors.all}
            </p>
          )}
          <Button className={`${css.main} ${css.wide}`} htmlType="submit" loading={busy}>
            שליחת הבקשה
          </Button>
          <div className={css.footer}>
            <Button type="text" onClick={() => setStep('welcome')}>
              חזרה
            </Button>
          </div>
        </form>
      );
    if (request)
      return (
        <>
          <h1>{step === 'sent' ? 'הבקשה נשלחה' : 'הבקשה שלכם'}</h1>
          <div className={css.card}>
            <p className={css.state} role="status">
              <i className={css[request.status]} aria-hidden="true" />
              {STATUS[request.status]}
            </p>
            <dl>
              <dt>צוות</dt>
              <dd>{request.teamName}</dd>
              <dt>שם</dt>
              <dd>{request.fullName}</dd>
              <dt>נשלחה</dt>
              <dd className="num">{dayjs(request.createdAt).format('DD/MM/YYYY HH:mm')}</dd>
            </dl>
          </div>
          {request.status === 'canceled' && (
            <Button
              className={css.main}
              onClick={() => {
                setF({
                  fullName: request.fullName,
                  teamName: request.teamName,
                  workId: request.workId,
                  role: request.role,
                  reason: '',
                });
                setStep('form');
              }}
            >
              בקשה חדשה
            </Button>
          )}
        </>
      );
    return (
      <>
        <h1>
          מערכת Planner
          <br />
          הפלטפורמה לניהול הצוות
        </h1>
        <p className={css.sub}>משמרות, מטלות וחופשות במקום אחד</p>
        <p className={css.lead}>
          עדיין אין לכם משתמש במערכת. אם הצוות שלכם כבר עובד כאן, בקשו מראש הצוות להוסיף את שם המשתמש{' '}
          <bdi>
            <strong>{visitor.username}</strong>
          </bdi>
          . אם אתם רוצים לפתוח צוות חדש, שלחו בקשה.
        </p>
        <Button className={css.main} onClick={() => setStep('form')}>
          הגשת בקשה לפתיחת צוות
        </Button>
      </>
    );
  };
  return (
    <>
      <Split
        footer={
          <>
            <Button
              type="text"
              icon={<QuestionCircleOutlined aria-hidden="true" />}
              onClick={() => ui.open({ name: 'contact' })}
            >
              פנייה לצוות הפיתוח
            </Button>
            <Button type="text" onClick={() => session.signOut().catch(notify.error)}>
              יציאה
            </Button>
          </>
        }
      >
        {body()}
      </Split>
      {ui.dialog?.name === 'contact' && <ContactDialog />}
    </>
  );
});
