import { Checkbox, DatePicker, Input, Modal, Segmented, Select, Switch } from 'antd';
import { observer } from 'mobx-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { ApiError, errorText } from '../../services/errors';
import { notify } from '../../services/notify';
import { dataStore, useApi } from '../../stores/data.store';
import { session } from '../../stores/session.store';
import { PROFESSIONS, SECTIONS, type Manager, type Member, type Role, type Team, type Track } from '../../types/types';
import { DATE_FORMAT, dayjs, fmt, iso } from '../../utils/dates';
import { ROLE_NAMES, canGiveRole, isAdmin } from '../../utils/permissions';
import { TRACK_OPTIONS } from '../../utils/tracks';
import css from './Users.module.css';
import { pickOnEnter } from '../../utils/forms';

type Errors = Partial<Record<'name' | 'username' | 'section' | 'profession' | 'workId' | 'role' | 'all', string>>;
const Field = ({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) => (
  <div className={css.field}>
    <label htmlFor={id}>{label}</label>
    {children}
    {hint && <span className={css.muted}>{hint}</span>}
    {error && (
      <span id={`${id}-error`} className={css.error}>
        {error}
      </span>
    )}
  </div>
);
const focusFirst = (e: Errors, prefix: string) => {
  const k = Object.keys(e).find((x) => e[x as keyof Errors]);
  if (k) document.getElementById(`${prefix}-${k}`)?.focus();
};
const fromServer = (e: unknown): Errors => {
  if (
    e instanceof ApiError &&
    ['USERNAME_TAKEN', 'ALREADY_IN_TEAM', 'IN_ARCHIVE', 'IN_OTHER_TEAM', 'USERNAME_LOCKED', 'HAS_ROLE'].includes(e.code)
  )
    return { username: errorText(e) };
  return { all: errorText(e) };
};

/** Adding or changing a permanent member or an on-call one. */
export const MemberForm = observer(
  ({ team, member, onCall, close }: { team: Team; member?: Member; onCall: boolean; close: () => void }) => {
    const leaves = useApi<Partial<Record<Track, string | null>>>(onCall ? null : '/teams/tracks');
    const taken = new Set(member?.takenDates);
    const [f, setF] = useState(() => ({
      name: member?.person.name ?? '',
      username: member?.person.username ?? '',
      workId: member?.person.workId ?? '',
      phone: member?.person.phone ?? '',
      profession: member?.profession,
      section: member?.section ?? (team.section as string | undefined),
      active: member?.active ?? true,
      lead: member?.role === 'teamLead',
      activeDates: member?.activeDates ?? [],
      track: member?.track ?? null,
    }));
    const [errors, setErrors] = useState<Errors>({});
    const [busy, setBusy] = useState(false);
    const set = (p: Partial<typeof f>) => {
      setF((x) => ({ ...x, ...p }));
      setErrors((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !(k in p))));
    };
    const rules: Record<string, () => string> = {
      name: () => (f.name.trim().length < 2 ? 'חייב להקליד שם' : ''),
      username: () =>
        /^[A-Za-z0-9._-]{2,40}$/.test(f.username.trim())
          ? ''
          : f.username.trim()
            ? 'אותיות באנגלית, ספרות, נקודה או מקף'
            : 'חייב להקליד שם משתמש',
      workId: () => (/^\d{0,7}$/.test(f.workId) ? '' : 'עד 7 ספרות'),
      profession: () => (f.profession ? '' : 'חובה לבחור תפקיד'),
      section: () => (f.section ? '' : 'חייב לבחור אזור'),
    };
    const blur = (k: keyof Errors) => () => setErrors((e) => ({ ...e, [k]: rules[k]?.() }));
    const save = async () => {
      const e = Object.fromEntries(
        Object.entries(rules)
          .map(([k, r]) => [k, r()])
          .filter(([, v]) => v),
      ) as Errors;
      setErrors(e);
      if (Object.keys(e).length) {
        focusFirst(e, 'member');
        return;
      }
      setBusy(true);
      const body = {
        name: f.name.trim(),
        username: f.username.trim(),
        workId: f.workId,
        phone: f.phone.trim(),
        profession: f.profession,
        section: f.section,
        active: f.active,
        onCall,
        role: f.lead ? 'teamLead' : 'readonly',
        ...(onCall ? { activeDates: f.activeDates } : { track: f.track }),
      };
      try {
        if (member) await api.patch(`/members/${member.id}`, body);
        else await api.post(`/teams/${team.id}/members`, body);
        dataStore.invalidate('members', 'vacations');
        notify.success(member ? 'הפרטים נשמרו' : `${body.name} נוסף לצוות`);
        close();
      } catch (err) {
        const x = fromServer(err);
        setErrors(x);
        focusFirst(x, 'member');
        setBusy(false);
      }
    };
    const bad = (k: keyof Errors) => ({
      id: `member-${k}`,
      status: errors[k] ? ('error' as const) : undefined,
      'aria-invalid': Boolean(errors[k]),
      'aria-describedby': errors[k] ? `member-${k}-error` : undefined,
    });
    return (
      <Modal
        open
        title={member ? `עריכת ${member.person.name}` : onCall ? 'הוספת onCall' : 'הוספת עובד'}
        maskClosable={false}
        onCancel={close}
        onOk={save}
        okText={member ? 'שמירת השינויים' : 'הוספה לצוות'}
        cancelText="ביטול"
        confirmLoading={busy}
      >
        <form
          className={css.form}
          onKeyDown={pickOnEnter}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Field id="member-name" label="שם מלא" error={errors.name}>
            <Input
              {...bad('name')}
              value={f.name}
              maxLength={60}
              autoComplete="off"
              onChange={(e) => set({ name: e.target.value })}
              onBlur={blur('name')}
            />
          </Field>
          <Field id="member-username" label="שם משתמש" error={errors.username}>
            <Input
              {...bad('username')}
              dir="ltr"
              value={f.username}
              maxLength={40}
              autoComplete="off"
              onChange={(e) => set({ username: e.target.value })}
              onBlur={blur('username')}
            />
          </Field>
          <div className={css.two}>
            <Field id="member-workId" label="מספר אישי (לא חובה)" error={errors.workId}>
              <Input
                {...bad('workId')}
                dir="ltr"
                inputMode="numeric"
                value={f.workId}
                maxLength={7}
                onChange={(e) => set({ workId: e.target.value })}
                onBlur={blur('workId')}
              />
            </Field>
            <Field id="member-phone" label="טלפון (לא חובה)">
              <Input
                id="member-phone"
                dir="ltr"
                type="tel"
                value={f.phone}
                maxLength={20}
                onChange={(e) => set({ phone: e.target.value })}
              />
            </Field>
          </div>
          <div className={css.two}>
            <Field id="member-profession" label="תפקיד" error={errors.profession}>
              <Select
                {...bad('profession')}
                placeholder="בחירת תפקיד"
                value={f.profession}
                onChange={(profession) => {
                  set({ profession });
                  setErrors((e) => ({ ...e, profession: '' }));
                }}
                options={PROFESSIONS.map((value) => ({ value }))}
              />
            </Field>
            <Field id="member-section" label="מקום" error={errors.section}>
              <Select
                {...bad('section')}
                placeholder="בחירת אזור"
                value={f.section}
                onChange={(section) => {
                  set({ section });
                  setErrors((e) => ({ ...e, section: '' }));
                }}
                options={SECTIONS.map((value) => ({ value }))}
              />
            </Field>
          </div>
          {onCall ? (
            <Field
              id="member-dates"
              label="פעיל בתאריכים"
              hint={`אפשר לשבץ רק בתאריכים האלה.${taken.size ? ' ימים שהעובד פעיל בהם בצוות אחר חסומים.' : ''}`}
            >
              <DatePicker
                id="member-dates"
                disabledDate={(d) => taken.has(iso(d))}
                multiple
                maxTagCount="responsive"
                format={DATE_FORMAT}
                value={f.activeDates.map((d) => dayjs(d))}
                onChange={(d) => set({ activeDates: (Array.isArray(d) ? d : d ? [d] : []).map((x) => iso(x)).sort() })}
              />
            </Field>
          ) : (
            <Field
              id="member-track"
              label="מסלול סגירות (לא חובה)"
              hint="לפי המסלול המערכת רושמת את ימי היציאה והחזרה."
            >
              <Select
                id="member-track"
                allowClear
                placeholder="ללא מסלול"
                value={f.track}
                onChange={(track) => set({ track: track ?? null })}
                options={TRACK_OPTIONS.map((o) => ({
                  ...o,
                  label: leaves.data?.[o.value] ? `${o.label} - היציאה הבאה ${fmt(leaves.data[o.value]!)}` : o.label,
                }))}
              />
            </Field>
          )}
          <label>
            <Switch checked={f.active} onChange={(active) => set({ active })} /> פעיל
          </label>
          {!onCall && (
            <Checkbox checked={f.lead} onChange={(e) => set({ lead: e.target.checked })}>
              ראש צוות: יכול לשבץ, לערוך ולאשר חופשות
            </Checkbox>
          )}
          {errors.all && (
            <p role="alert" className={css.error}>
              {errors.all}
            </p>
          )}
          <p className={css.muted}>
            הפרטים נשמרים לניהול הצוות בלבד.{' '}
            <Link to="/privacy" target="_blank">
              מדיניות הפרטיות
            </Link>
          </p>
          <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
        </form>
      </Modal>
    );
  },
);

const GRANTS: Role[] = ['readonlyLead', 'taskAssigner', 'departmentLead', 'departmentHead', 'seniorManager', 'admin'];
export const ManagerForm = ({ team, manager, close }: { team: Team; manager?: Manager; close: () => void }) => {
  const [f, setF] = useState({
    name: manager?.person.name ?? '',
    username: manager?.person.username ?? '',
    role: manager?.role as Role | undefined,
    active: manager?.active ?? true,
  });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const global = manager?.everyTeam;
  const roles = GRANTS.filter(
    (r) => canGiveRole(session.me, r) && (isAdmin(session.me) || !['admin', 'seniorManager'].includes(r)),
  );
  const save = async () => {
    const e: Errors = {};
    if (f.name.trim().length < 2) e.name = 'חייב להקליד שם';
    if (!manager && !/^[A-Za-z0-9._-]{2,40}$/.test(f.username.trim()))
      e.username = f.username.trim() ? 'אותיות באנגלית, ספרות, נקודה או מקף' : 'חייב להקליד שם משתמש';
    if (!f.role) e.role = 'בחרו הרשאה';
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirst(e, 'manager');
      return;
    }
    setBusy(true);
    try {
      if (manager)
        await api.patch(`/managers/${manager.id}`, {
          team: team.id,
          name: f.name.trim(),
          ...(global ? {} : { role: f.role, active: f.active }),
        });
      else
        await api.post(`/teams/${team.id}/managers`, {
          name: f.name.trim(),
          username: f.username.trim(),
          role: f.role,
        });
      dataStore.invalidate('members');
      notify.success(manager ? 'הפרטים נשמרו' : `${f.name.trim()} קיבל הרשאה`);
      close();
    } catch (err) {
      const x = fromServer(err);
      setErrors(x);
      focusFirst(x, 'manager');
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      title={manager ? `עריכת ${manager.person.name}` : 'הוספת מנהל'}
      maskClosable={false}
      onCancel={close}
      onOk={save}
      okText={manager ? 'שמירת השינויים' : 'מתן הרשאה'}
      cancelText="ביטול"
      confirmLoading={busy}
    >
      <form
        className={css.form}
        onKeyDown={pickOnEnter}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field id="manager-name" label="שם מלא" error={errors.name}>
          <Input
            id="manager-name"
            value={f.name}
            maxLength={60}
            status={errors.name ? 'error' : undefined}
            onChange={(e) => setF({ ...f, name: e.target.value })}
          />
        </Field>
        <Field id="manager-username" label="שם משתמש" error={errors.username}>
          <Input
            id="manager-username"
            dir="ltr"
            disabled={Boolean(manager)}
            value={f.username}
            maxLength={40}
            status={errors.username ? 'error' : undefined}
            onChange={(e) => setF({ ...f, username: e.target.value })}
          />
        </Field>
        <Field
          id="manager-role"
          label="הרשאה"
          error={errors.role}
          hint={f.role === 'admin' || f.role === 'seniorManager' ? 'ההרשאה הזו חלה על כל הצוותים.' : undefined}
        >
          <Select
            id="manager-role"
            placeholder="בחירת הרשאה"
            disabled={global}
            value={f.role}
            status={errors.role ? 'error' : undefined}
            onChange={(role) => {
              setF({ ...f, role });
              setErrors({ ...errors, role: '' });
            }}
            options={(global
              ? GRANTS
              : manager
                ? roles.filter((r) => r !== 'admin' && r !== 'seniorManager')
                : roles
            ).map((value) => ({ value, label: ROLE_NAMES[value] }))}
          />
        </Field>
        {manager && !global && (
          <Segmented
            aria-label="מצב"
            value={f.active}
            onChange={(active) => setF({ ...f, active: active as boolean })}
            options={[
              { value: true, label: 'פעיל' },
              { value: false, label: 'לא פעיל' },
            ]}
          />
        )}
        {errors.all && (
          <p role="alert" className={css.error}>
            {errors.all}
          </p>
        )}
        <p className={css.muted}>
          הפרטים נשמרים לניהול הצוות בלבד.{' '}
          <Link to="/privacy" target="_blank">
            מדיניות הפרטיות
          </Link>
        </p>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
};
