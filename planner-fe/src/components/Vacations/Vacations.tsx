import {
  CalendarOutlined,
  CheckCircleOutlined,
  CheckOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  CloseOutlined,
  FlagOutlined,
  InboxOutlined,
} from '@ant-design/icons';
import { Button, DatePicker, Input, Modal, Select, Tabs, TimePicker } from 'antd';
import { observer } from 'mobx-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useShifts, useTeams } from '../../hooks/useTeams';
import { api } from '../../services/api';
import { ApiError, errorText } from '../../services/errors';
import { notify } from '../../services/notify';
import { notifyUndo } from '../../services/undo';
import { dataStore, useApi } from '../../stores/data.store';
import { session } from '../../stores/session.store';
import { ui } from '../../stores/ui.store';
import type { Vacation } from '../../types/types';
import { shiftVars } from '../../utils/color';
import { DATE_FORMAT, fmt, fmtRange, iso, today, type Dayjs } from '../../utils/dates';
import { canDecideVacation, isOverTeams } from '../../utils/permissions';
import { Empty } from '../common/Empty';
import { Ready } from '../common/Ready';
import { HolidayVacations } from './HolidayVacations';
import css from './Vacations.module.css';
import { pickOnEnter } from '../../utils/forms';

const OTHER = 'other';
const NewRequest = observer(({ done }: { done: () => void }) => {
  const { team } = useTeams();
  const shifts = useShifts(team ? [team.id] : undefined);
  const [type, setType] = useState<string>();
  const [start, setStart] = useState<Dayjs | null>(null);
  const [end, setEnd] = useState<Dayjs | null>(null);
  const [endOpen, setEndOpen] = useState(false);
  const [from, setFrom] = useState<Dayjs | null>(null);
  const [to, setTo] = useState<Dayjs | null>(null);
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const send = async () => {
    const bad: Record<string, string> = {};
    if (!type) bad.type = 'בחרו סוג חופשה.';
    if (!start || !end) bad.dates = 'בחרו תאריכים.';
    if (type === OTHER && (!from || !to)) bad.hours = 'בחרו שעת התחלה ושעת סיום.';
    else if (
      type === OTHER &&
      iso(start ?? from!) === iso(end ?? from!) &&
      to!.format('HH:mm') <= from!.format('HH:mm')
    )
      bad.hours = 'שעת הסיום צריכה להיות אחרי שעת ההתחלה.';
    setErrors(bad);
    if (Object.keys(bad).length || !team) return;
    setBusy(true);
    try {
      await api.post('/vacations', {
        team: team.id,
        shift: type === OTHER ? null : type,
        description: text.trim(),
        startDate: iso(start!),
        endDate: iso(end!),
        startTime: type === OTHER ? from!.format('HH:mm') : null,
        endTime: type === OTHER ? to!.format('HH:mm') : null,
      });
      dataStore.invalidate('vacations');
      notify.success('הבקשה נשלחה לאישור ראש הצוות');
      done();
    } catch (e) {
      setErrors({
        all: errorText(e),
        ...(e instanceof ApiError && e.code === 'BLOCKED_WORD' ? { text: errorText(e) } : {}),
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className={css.form}
      onKeyDown={pickOnEnter}
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
      noValidate
    >
      <div className={css.field}>
        <label htmlFor="vac-type">סוג החופשה:</label>
        <Select
          id="vac-type"
          value={type}
          status={errors.type ? 'error' : undefined}
          placeholder="בחירת סוג חופשה"
          loading={shifts.loading}
          onChange={(v) => {
            setType(v);
            setErrors({});
          }}
          aria-describedby="vac-type-error"
          options={[
            ...(shifts.data ?? []).filter((s) => s.kind === 'absence').map((s) => ({ value: s.id, label: s.title })),
            { value: OTHER, label: 'אחר (לפי שעות)' },
          ]}
        />
        {errors.type && (
          <span className={css.error} id="vac-type-error" role="alert">
            {errors.type}
          </span>
        )}
      </div>
      <div className={css.field}>
        <label htmlFor="vac-text">סיבה/הערות (לא חובה):</label>
        <Input.TextArea
          id="vac-text"
          value={text}
          maxLength={300}
          showCount
          autoSize={{ minRows: 2, maxRows: 4 }}
          status={errors.text ? 'error' : undefined}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      <div className={css.field} role="group" aria-labelledby="vac-dates">
        <span id="vac-dates" className={css.datesTitle}>
          <CalendarOutlined aria-hidden="true" />
          בחירת תאריכים:
        </span>
        <div className={css.dates}>
          <div className={css.field}>
            <label htmlFor="vac-start">תאריך התחלה:</label>
            <DatePicker
              id="vac-start"
              value={start}
              status={errors.dates ? 'error' : undefined}
              format={DATE_FORMAT}
              placeholder="בחירת תאריך"
              disabledDate={(d) => iso(d) < today() || Boolean(end && iso(d) > iso(end))}
              onChange={(v) => {
                setStart(v);
                setErrors({});
                if (v && !end) setEndOpen(true);
              }}
            />
          </div>
          <div className={css.field}>
            <label htmlFor="vac-end">תאריך סיום:</label>
            <DatePicker
              id="vac-end"
              value={end}
              open={endOpen}
              onOpenChange={setEndOpen}
              status={errors.dates ? 'error' : undefined}
              format={DATE_FORMAT}
              placeholder="בחירת תאריך"
              disabledDate={(d) => iso(d) < (start ? iso(start) : today())}
              onChange={(v) => {
                setEnd(v);
                setErrors({});
              }}
            />
          </div>
        </div>
        {errors.dates && (
          <span className={css.error} role="alert">
            {errors.dates}
          </span>
        )}
      </div>
      {type === OTHER && (
        <div className={css.field}>
          <div className={css.two}>
            <div className={css.field}>
              <label htmlFor="vac-from">שעת התחלה:</label>
              <TimePicker
                id="vac-from"
                value={from}
                status={errors.hours ? 'error' : undefined}
                format="HH:mm"
                minuteStep={15}
                needConfirm={false}
                placeholder="בחירת שעה"
                onChange={(v) => {
                  setFrom(v);
                  setErrors({});
                }}
              />
            </div>
            <div className={css.field}>
              <label htmlFor="vac-to">שעת סיום:</label>
              <TimePicker
                id="vac-to"
                value={to}
                status={errors.hours ? 'error' : undefined}
                format="HH:mm"
                minuteStep={15}
                needConfirm={false}
                placeholder="בחירת שעה"
                onChange={(v) => {
                  setTo(v);
                  setErrors({});
                }}
              />
            </div>
          </div>
          {errors.hours && (
            <span className={css.error} role="alert">
              {errors.hours}
            </span>
          )}
        </div>
      )}
      <p className={css.hint}>
        הבקשה והפירוט יוצגו לראש הצוות ולמנהלים שמעליו. לא חייבים לכתוב סיבה, ועדיף לא לכתוב פרטים רפואיים.{' '}
        <Link to="/privacy" onClick={() => ui.open(null)}>
          מדיניות הפרטיות
        </Link>
      </p>
      {errors.all && (
        <p className={css.error} role="alert">
          {errors.all}
        </p>
      )}
      <div className={css.send}>
        <Button type="primary" htmlType="submit" loading={busy}>
          שליחת הבקשה
        </Button>
      </div>
    </form>
  );
});

const STATUS = { pending: 'ממתין', approved: 'אושר', rejected: 'נדחה' };
const ICON = {
  pending: <ClockCircleOutlined aria-hidden="true" />,
  approved: <CheckCircleOutlined aria-hidden="true" />,
  rejected: <CloseCircleOutlined aria-hidden="true" />,
};
const Card = observer(({ v, color }: { v: Vacation; color?: string }) => {
  const [busy, setBusy] = useState(false);
  const set = async (status: Vacation['status'], quiet = false) => {
    const before = v.status;
    setBusy(true);
    try {
      await api.put(`/vacations/${v.id}/status`, { status });
      if (!quiet)
        notifyUndo(
          status === 'approved'
            ? `החופשה של ${v.personName} אושרה ונוספה ללוח`
            : status === 'rejected'
              ? `הבקשה של ${v.personName} נדחתה`
              : 'הבקשה חזרה להמתנה',
          () => {
            void set(before, true);
          },
        );
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(false);
      dataStore.invalidate('vacations', 'assignments');
    }
  };
  return (
    <li className={css.request}>
      <h3 className={css.requestHead} style={shiftVars(color ?? '#26bfbf')}>
        {v.shift ? v.title : 'מיוחדת'}
      </h3>
      <div className={css.requestBody}>
        <p>
          <span className={css.hint}>מבקש: </span>
          <strong>{v.personName || 'הבקשה שלי'}</strong>
          {v.mayDecide && v.teamName && <small>, {v.teamName}</small>}
        </p>
        <p className={css.when}>
          <CalendarOutlined aria-hidden="true" />
          <span className="num">
            {fmtRange(v.startDate, v.endDate)}
            {v.startTime ? `, ${v.startTime} - ${v.endTime}` : ''}
          </span>
        </p>
        <p className={css.details} dir="auto" tabIndex={v.description.length > 60 ? 0 : undefined}>
          {v.description || 'אין פירוט'}
        </p>
        <p className={css.sent}>
          <ClockCircleOutlined aria-hidden="true" />
          הבקשה נשלחה: <span className="num">{fmt(v.createdAt)}</span>
        </p>
        {v.status !== 'pending' && v.decidedByName && (
          <p className={css.answer}>
            <span className={css.hint}>{v.status === 'approved' ? 'אושר' : 'נדחה'} על ידי:</span>
            <strong>{v.decidedByName}</strong>
            {v.decidedAt && <span className={css.hint}>בתאריך {fmt(v.decidedAt)}</span>}
          </p>
        )}
        {v.mayDecide && v.description && v.person !== session.me?.id && (
          <Button
            size="small"
            type="text"
            className={css.flag}
            icon={<FlagOutlined aria-hidden="true" />}
            aria-label="דיווח על הפירוט"
            onClick={() => ui.open({ name: 'report', kind: 'vacation', target: v.id, text: v.description })}
          />
        )}
      </div>
      <div className={css.requestFoot}>
        {(v.status !== 'pending' || !v.mayDecide) && (
          <p className={css.badge} data-status={v.status}>
            {ICON[v.status]} {STATUS[v.status]}
          </p>
        )}
        {v.mayDecide && (
          <div className={css.decide}>
            {v.status !== 'approved' && (
              <Button
                className={css.approve}
                icon={<CheckOutlined aria-hidden="true" />}
                loading={busy}
                aria-label={`אישור החופשה של ${v.personName}`}
                onClick={() => set('approved')}
              >
                אישור
              </Button>
            )}
            {v.status !== 'rejected' && (
              <Button
                danger
                icon={<CloseOutlined aria-hidden="true" />}
                disabled={busy}
                aria-label={`${v.status === 'approved' ? 'ביטול האישור' : 'דחיית הבקשה'} של ${v.personName}`}
                onClick={() => set('rejected')}
              >
                {v.status === 'approved' ? 'ביטול האישור' : 'דחייה'}
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
});

export const VacationsDialog = observer(({ tab, close }: { tab?: string; close: () => void }) => {
  const me = session.me!;
  const { team } = useTeams();
  const decides = canDecideVacation(me);
  const all = useApi<Vacation[]>(team ? '/vacations' : null, 'vacations');
  const kinds = useShifts(all.data?.length ? [...new Set(all.data.map((v) => v.team))] : undefined);
  const colorOf = (v: Vacation) => kinds.data?.find((s) => s.id === v.shift)?.color;
  // A manager above teams has no team to ask for a vacation in.
  const mayAsk = !isOverTeams(me) && me.role !== 'readonlyLead' && me.role !== 'taskAssigner';
  const [now, setNow] = useState(tab ?? (decides ? 'approve' : mayAsk ? 'new' : 'history'));
  const waiting = (all.data ?? []).filter((v) => v.status === 'pending');
  const decided = (all.data ?? []).filter((v) => v.status !== 'pending' || !decides);
  const items = [
    ...(mayAsk ? [{ key: 'new', label: 'בקשה חדשה', children: <NewRequest done={() => setNow('history')} /> }] : []),
    ...(decides
      ? [
          {
            key: 'approve',
            label: 'אישורים',
            children: (
              <Ready of={[all]}>
                {() =>
                  waiting.length ? (
                    <>
                      <div className={css.head}>
                        <h3>בקשות ממתינות לאישור</h3>
                        <span className={`${css.count} num`}>{waiting.length}</span>
                      </div>
                      <ul className={css.cards}>
                        {waiting.map((v) => (
                          <Card key={v.id} v={v} color={colorOf(v)} />
                        ))}
                      </ul>
                    </>
                  ) : (
                    <Empty
                      icon={<InboxOutlined aria-hidden="true" />}
                      title="אין בקשות לאישור"
                      text="בקשה חדשה של חבר צוות תופיע כאן."
                    />
                  )
                }
              </Ready>
            ),
          },
        ]
      : []),
    {
      key: 'history',
      label: 'היסטוריית חופשות',
      children: (
        <Ready of={[all]}>
          {() => (
            <>
              <div className={css.counts}>
                <span data-status="approved">
                  {ICON.approved} אושרו:{' '}
                  <strong className="num">{decided.filter((v) => v.status === 'approved').length}</strong>
                </span>
                <span data-status="rejected">
                  {ICON.rejected} נדחו:{' '}
                  <strong className="num">{decided.filter((v) => v.status === 'rejected').length}</strong>
                </span>
              </div>
              {decided.length ? (
                <ul className={css.cards}>
                  {decided.map((v) => (
                    <Card key={v.id} v={v} color={colorOf(v)} />
                  ))}
                </ul>
              ) : (
                <Empty
                  icon={<InboxOutlined aria-hidden="true" />}
                  title="אין היסטוריה"
                  text="בקשות שאושרו או נדחו יישמרו כאן."
                  action={mayAsk && <Button onClick={() => setNow('new')}>בקשה חדשה</Button>}
                />
              )}
            </>
          )}
        </Ready>
      ),
    },
    ...(decides && team ? [{ key: 'holiday', label: 'חופשות חג', children: <HolidayVacations team={team} /> }] : []),
  ];
  return (
    <Modal
      open
      centered
      title={<span className="sr-only">ניהול חופשות</span>}
      className={css.window}
      onCancel={close}
      footer={null}
      width={800}
    >
      <Tabs centered activeKey={now} onChange={setNow} items={items} />
    </Modal>
  );
});
