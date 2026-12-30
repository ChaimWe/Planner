import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  FlagOutlined,
  InboxOutlined,
  PlusOutlined,
  UndoOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import { Button, Checkbox, ColorPicker, Input, Modal, Select, Table, Tabs, Tooltip } from 'antd';
import { observer } from 'mobx-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Empty } from '../../components/common/Empty';
import { PageHeader } from '../../components/common/PageHeader';
import { Ready } from '../../components/common/Ready';
import { ShiftChip } from '../../components/common/ShiftChip';
import { TeamPicker } from '../../components/common/TeamPicker';
import { useTeams } from '../../hooks/useTeams';
import { api } from '../../services/api';
import { ApiError, errorText } from '../../services/errors';
import { confirm, notify } from '../../services/notify';
import { notifyUndo } from '../../services/undo';
import { dataStore, useApi } from '../../stores/data.store';
import { ui } from '../../stores/ui.store';
import {
  PROFESSIONS,
  SECTIONS,
  TEAM_TYPES,
  type Department,
  type JoinRequest,
  type Report,
  type Shift,
  type Team,
  type Topic,
} from '../../types/types';
import { shiftVars } from '../../utils/color';
import { dayjs, fmtTimes } from '../../utils/dates';
import { byOrder } from '../../utils/roster';
import { DUTY_TYPES, ShiftForm } from '../../components/ShiftForm/ShiftForm';
import { Users } from '../Users/Users';
import css from './AdminPage.module.css';

/** The three round buttons beside the list, in the colours of the original. */
const ROUND = {
  edit: { color: '#eedda7', icon: <EditOutlined aria-hidden="true" /> },
  remove: { color: '#f38e8e', icon: <CloseOutlined aria-hidden="true" /> },
  add: { color: '#a7caee', icon: <PlusOutlined aria-hidden="true" /> },
  archive: { color: '#d3dbe0', icon: <InboxOutlined aria-hidden="true" /> },
};
const Round = ({
  look,
  label,
  ...rest
}: { look: keyof typeof ROUND; label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <Tooltip title={label}>
    <button type="button" className={css.round} style={shiftVars(ROUND[look].color)} aria-label={label} {...rest}>
      {ROUND[look].icon}
    </button>
  </Tooltip>
);
const send = async (work: () => Promise<unknown>, ...topics: Topic[]) => {
  try {
    await work();
    return true;
  } catch (e) {
    notify.error(e);
    return false;
  } finally {
    dataStore.invalidate(...topics);
  }
};
const options = (list: string[]) => list.map((value) => ({ value, label: value }));

/** A corrected field loses its message at once; the others keep theirs. */
const without = (errors: Record<string, string>, keys: string[]) =>
  Object.fromEntries(Object.entries(errors).filter(([k]) => !keys.includes(k)));
const told = (errors: Record<string, string>, key: string, form: string) =>
  errors[key] ? { status: 'error' as const, 'aria-invalid': true, 'aria-describedby': `${form}-${key}-error` } : {};
interface First {
  username: string;
  name: string;
  profession?: string;
  lead: boolean;
}
/** A new team, and its first people in the same form. */
const TeamForm = ({ team, request, close }: { team?: Team; request?: JoinRequest; close: () => void }) => {
  const navigate = useNavigate();
  const [f, setF] = useState({ name: team?.name ?? request?.teamName ?? '', section: team?.section, type: team?.type });
  const [people, setPeople] = useState<First[]>(
    request ? [{ username: request.username, name: request.fullName, lead: true }] : [],
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => {
    setF((x) => ({ ...x, ...p }));
    setErrors((x) => without(x, Object.keys(p)));
  };
  const setOne = (i: number, p: Partial<First>) => {
    setErrors((x) =>
      without(
        x,
        Object.keys(p).map((k) => `p${i}-${k}`),
      ),
    );
    setPeople((l) => l.map((x, j) => (j === i ? { ...x, ...p } : x)));
  };
  const save = async () => {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 2) e.name = 'חובה לכתוב שם לצוות';
    if (!f.section) e.section = 'בחרו אזור';
    if (!f.type) e.type = 'בחרו סוג';
    people.forEach((p, i) => {
      if (p.name.trim().length < 2) e[`p${i}-name`] = 'חייב להקליד שם';
      if (!/^[A-Za-z0-9._-]{2,40}$/.test(p.username.trim())) e[`p${i}-username`] = 'חייב להקליד שם משתמש באנגלית';
      if (!p.profession) e[`p${i}-profession`] = 'חובה לבחור תפקיד';
    });
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) {
      document.getElementById(`team-${first}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const body = { name: f.name.trim(), section: f.section, type: f.type };
      if (team) {
        await api.patch(`/teams/${team.id}`, body);
        notify.success('הצוות עודכן');
      } else {
        const made = await api.post<Team>('/teams', body);
        const failed: string[] = [];
        for (const p of people)
          await api
            .post(`/teams/${made.id}/members`, {
              username: p.username.trim(),
              name: p.name.trim(),
              profession: p.profession,
              section: f.section,
              role: p.lead ? 'teamLead' : 'readonly',
            })
            .catch((x) => failed.push(`${p.name}: ${errorText(x)}`));
        if (request)
          await api.patch(`/join-requests/${request.id}`, { status: 'confirm' }).catch(() => {
            /* adding the person already closed the request */
          });
        ui.setTeam(made.id);
        if (failed.length) notify.error(`הצוות נוסף, אבל לא כל המשתמשים: ${failed.join(' ')}`);
        else notify.success('הצוות נוסף בהצלחה');
        navigate(failed.length ? '/protected/users' : '/private/adminPage');
      }
      dataStore.invalidate('teams', 'members', 'departments', 'joinRequests');
      close();
    } catch (x) {
      if (x instanceof ApiError && x.code === 'TEAM_NAME_TAKEN') {
        setErrors({ name: errorText(x) });
        document.getElementById('team-name')?.focus();
      } else setErrors({ all: errorText(x) });
      setBusy(false);
    }
  };
  const err = (k: string) =>
    errors[k] && (
      <span id={`team-${k}-error`} className={css.error}>
        {errors[k]}
      </span>
    );
  return (
    <Modal
      open
      width={600}
      title={team ? `עריכת ${team.name}` : 'יצירת צוות'}
      maskClosable={false}
      onCancel={close}
      onOk={save}
      okText={team ? 'שמירת השינויים' : 'יצירת הצוות'}
      cancelText="ביטול"
      confirmLoading={busy}
    >
      <div className={css.form}>
        <div className={css.field}>
          <label htmlFor="team-name">שם הצוות</label>
          <Input
            id="team-name"
            {...told(errors, 'name', 'team')}
            value={f.name}
            maxLength={40}
            onChange={(e) => set({ name: e.target.value })}
          />
          {err('name')}
        </div>
        <div className={css.two}>
          <div className={css.field}>
            <label htmlFor="team-section">אזור</label>
            <Select
              id="team-section"
              {...told(errors, 'section', 'team')}
              placeholder="בחירת אזור"
              value={f.section}
              onChange={(section) => set({ section })}
              options={options(SECTIONS)}
            />
            {err('section')}
          </div>
          <div className={css.field}>
            <label htmlFor="team-type">סוג</label>
            <Select
              id="team-type"
              {...told(errors, 'type', 'team')}
              placeholder="בחירת סוג"
              value={f.type}
              onChange={(type) => set({ type })}
              options={options(TEAM_TYPES)}
            />
            {err('type')}
          </div>
        </div>
        {!team && (
          <>
            {people.map((p, i) => (
              <fieldset key={i} className={css.person}>
                <legend className="sr-only">משתמש {i + 1}</legend>
                <div className={css.two}>
                  <div className={css.field}>
                    <label htmlFor={`team-p${i}-name`}>שם מלא</label>
                    <Input
                      id={`team-p${i}-name`}
                      {...told(errors, `p${i}-name`, 'team')}
                      value={p.name}
                      maxLength={60}
                      onChange={(e) => setOne(i, { name: e.target.value })}
                    />
                    {err(`p${i}-name`)}
                  </div>
                  <div className={css.field}>
                    <label htmlFor={`team-p${i}-username`}>שם משתמש</label>
                    <Input
                      id={`team-p${i}-username`}
                      {...told(errors, `p${i}-username`, 'team')}
                      dir="ltr"
                      value={p.username}
                      maxLength={40}
                      onChange={(e) => setOne(i, { username: e.target.value })}
                    />
                    {err(`p${i}-username`)}
                  </div>
                </div>
                <div className={css.field}>
                  <label htmlFor={`team-p${i}-profession`}>תפקיד</label>
                  <Select
                    id={`team-p${i}-profession`}
                    {...told(errors, `p${i}-profession`, 'team')}
                    placeholder="בחירת תפקיד"
                    value={p.profession}
                    onChange={(profession) => setOne(i, { profession })}
                    options={options(PROFESSIONS)}
                  />
                  {err(`p${i}-profession`)}
                </div>
                <div className={css.titleRow}>
                  <Checkbox checked={p.lead} onChange={(e) => setOne(i, { lead: e.target.checked })}>
                    ראש צוות
                  </Checkbox>
                  <Button
                    type="text"
                    icon={<DeleteOutlined aria-hidden="true" />}
                    aria-label={`הסרת משתמש ${i + 1} מהטופס`}
                    onClick={() => {
                      setErrors({});
                      setPeople((l) => l.filter((_, j) => j !== i));
                    }}
                  />
                </div>
              </fieldset>
            ))}
            <div>
              <Button
                icon={<UserAddOutlined aria-hidden="true" />}
                onClick={() => setPeople((l) => [...l, { username: '', name: '', lead: !l.length }])}
              >
                הוספת משתמש לצוות
              </Button>
            </div>
          </>
        )}
        {errors.all && (
          <p role="alert" className={css.error}>
            {errors.all}
          </p>
        )}
      </div>
    </Modal>
  );
};
const TeamsTab = observer(() => {
  const { team, ...state } = useTeams();
  const [form, setForm] = useState<{ team?: Team } | null>(null);
  const remove = async (t: Team) => {
    if (
      await confirm(
        `למחוק את ${t.name} לצמיתות?`,
        'כל המשמרות, השיבוצים, ההודעות והבקשות של הצוות יימחקו. אי אפשר לבטל את זה.',
        'מחיקת הצוות',
      )
    )
      if (await send(() => api.del(`/teams/${t.id}`), 'teams', 'departments')) notify.success(`${t.name} נמחק`);
  };
  return (
    <div className={css.panel}>
      <div className={css.top}>
        {team && (
          <>
            <TeamPicker id="admin-team" />
            <Round look="edit" label="עריכת צוות" onClick={() => setForm({ team })} />
            <Round look="remove" label="מחיקת צוות" onClick={() => remove(team)} />
          </>
        )}
        <Round look="add" label="הוספת צוות" onClick={() => setForm({})} />
      </div>
      <Ready of={[state]}>
        {() =>
          team ? (
            <>
              <dl className={css.facts}>
                <dt>שם הצוות:</dt>
                <dd>{team.name}</dd>
                <dt>אזור:</dt>
                <dd>{team.section}</dd>
                <dt>תחום עיסוק:</dt>
                <dd>{team.type}</dd>
              </dl>
              <Users key={team.id} embedded />
            </>
          ) : (
            <Empty title="אין עדיין צוותים" />
          )
        }
      </Ready>
      {form && <TeamForm team={form.team} close={() => setForm(null)} />}
    </div>
  );
});
const STATUS = { progress: 'בתהליך', confirm: 'אושרה', canceled: 'בוטלה' };
const RequestsTab = observer(() => {
  const state = useApi<JoinRequest[]>('/join-requests', 'joinRequests');
  const [form, setForm] = useState<JoinRequest | null>(null);
  const set = async (r: JoinRequest, status: JoinRequest['status']) => {
    if (await send(() => api.patch(`/join-requests/${r.id}`, { status }), 'joinRequests'))
      notifyUndo(`הבקשה של ${r.fullName}: ${STATUS[status]}`, () => {
        void send(() => api.patch(`/join-requests/${r.id}`, { status: r.status }), 'joinRequests');
      });
  };
  return (
    <>
      <Ready of={[state]}>
        {() =>
          state.data!.length ? (
            <div className={css.grid}>
              {state.data!.map((r) => (
                <article key={r.id} className={css.card}>
                  <div className={css.cardTop}>
                    <span className={css.statusDot}>
                      <i className={css[r.status]} aria-hidden="true" />
                      {STATUS[r.status]}
                    </span>
                    <div className={css.icons}>
                      {r.status !== 'canceled' && (
                        <Tooltip title="ביטול הבקשה">
                          <Button
                            type="text"
                            icon={<CloseCircleOutlined aria-hidden="true" />}
                            aria-label={`ביטול הבקשה של ${r.fullName}`}
                            onClick={() => set(r, 'canceled')}
                          />
                        </Tooltip>
                      )}
                      {r.status !== 'confirm' && (
                        <Tooltip title="אישור ויצירת צוות">
                          <Button
                            type="text"
                            icon={<CheckCircleOutlined aria-hidden="true" />}
                            aria-label={`אישור ויצירת צוות: ${r.fullName}`}
                            onClick={() => setForm(r)}
                          />
                        </Tooltip>
                      )}
                      {r.status !== 'progress' && (
                        <Tooltip title="החזרה לטיפול">
                          <Button
                            type="text"
                            icon={<UndoOutlined aria-hidden="true" />}
                            aria-label={`החזרה לטיפול: ${r.fullName}`}
                            onClick={() => set(r, 'progress')}
                          />
                        </Tooltip>
                      )}
                      {r.status !== 'progress' && (
                        <Tooltip title="מחיקת הבקשה">
                          <Button
                            type="text"
                            danger
                            icon={<DeleteOutlined aria-hidden="true" />}
                            aria-label={`מחיקת הבקשה של ${r.fullName}`}
                            onClick={async () => {
                              if (
                                await confirm(
                                  `למחוק את הבקשה של ${r.fullName}?`,
                                  'הפרטים שלו יימחקו מהמערכת. אי אפשר לבטל את זה.',
                                  'מחיקת הבקשה',
                                )
                              )
                                void send(() => api.del(`/join-requests/${r.id}`), 'joinRequests');
                            }}
                          />
                        </Tooltip>
                      )}
                    </div>
                  </div>
                  <dl>
                    <dt>שם מלא:</dt>
                    <dd>{r.fullName}</dd>
                    <dt>שם משתמש:</dt>
                    <dd>
                      <bdi>{r.username}</bdi>
                    </dd>
                    {r.workId && (
                      <>
                        <dt>מספר:</dt>
                        <dd className="num">{r.workId}</dd>
                      </>
                    )}
                    {r.role && (
                      <>
                        <dt>תפקיד:</dt>
                        <dd>{r.role}</dd>
                      </>
                    )}
                    <dt>שם צוות:</dt>
                    <dd>{r.teamName}</dd>
                    <dt>נשלחה:</dt>
                    <dd className="num">{dayjs(r.createdAt).format('DD/MM/YYYY HH:mm')}</dd>
                  </dl>
                  <p className={css.quote}>{r.reason}</p>
                </article>
              ))}
            </div>
          ) : (
            <Empty
              title="אין בקשות של משתמשים להרשמה"
              text="מי שנכנס בלי משתמש יכול לשלוח בקשה לפתיחת צוות, והיא תופיע כאן."
            />
          )
        }
      </Ready>
      {form && <TeamForm request={form} close={() => setForm(null)} />}
    </>
  );
});
const DepartmentForm = observer(
  ({ department, all, close }: { department?: Department; all: Department[]; close: () => void }) => {
    const { teams } = useTeams();
    const [f, setF] = useState({
      name: department?.name ?? '',
      section: department?.section,
      subject: department?.subject ?? '',
      color: department?.color ?? '#a5b4fc',
      teams: department?.teams.map((t) => t.id) ?? [],
    });
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const set = (p: Partial<typeof f>) => {
      setF((x) => ({ ...x, ...p }));
      setErrors((x) => without(x, Object.keys(p)));
    };
    const taken = new Map(
      all.filter((d) => d.id !== department?.id).flatMap((d) => d.teams.map((t) => [t.id, d.name] as const)),
    );
    const save = async () => {
      const e: Record<string, string> = {};
      if (f.name.trim().length < 2) e.name = 'חובה לכתוב שם';
      if (!f.section) e.section = 'בחרו אזור';
      setErrors(e);
      if (Object.keys(e).length) {
        document.getElementById(`dep-${Object.keys(e)[0]}`)?.focus();
        return;
      }
      setBusy(true);
      const body = { ...f, name: f.name.trim(), subject: f.subject.trim() };
      try {
        if (department) await api.patch(`/departments/${department.id}`, body);
        else await api.post('/departments', body);
        dataStore.invalidate('departments', 'teams');
        notify.success(department ? 'המחלקה עודכנה' : 'המחלקה נוספה');
        close();
      } catch (x) {
        setErrors({ all: errorText(x) });
        setBusy(false);
      }
    };
    return (
      <Modal
        open
        title={department ? `עריכת ${department.name}` : 'הוספת מחלקה'}
        maskClosable={false}
        onCancel={close}
        onOk={save}
        okText={department ? 'שמירת השינויים' : 'הוספת המחלקה'}
        cancelText="ביטול"
        confirmLoading={busy}
      >
        <div className={css.form}>
          <div className={css.field}>
            <label htmlFor="dep-name">שם המחלקה</label>
            <Input
              id="dep-name"
              {...told(errors, 'name', 'dep')}
              value={f.name}
              maxLength={40}
              onChange={(e) => set({ name: e.target.value })}
            />
            {errors.name && (
              <span id="dep-name-error" className={css.error}>
                {errors.name}
              </span>
            )}
          </div>
          <div className={css.field}>
            <label htmlFor="dep-section">אזור</label>
            <Select
              id="dep-section"
              {...told(errors, 'section', 'dep')}
              placeholder="בחירת אזור"
              value={f.section}
              onChange={(section) =>
                set({ section, teams: f.teams.filter((id) => teams.find((t) => t.id === id)?.section === section) })
              }
              options={options(SECTIONS)}
            />
            {errors.section && (
              <span id="dep-section-error" className={css.error}>
                {errors.section}
              </span>
            )}
          </div>
          <div className={css.field}>
            <label htmlFor="dep-subject">תחום (לא חובה)</label>
            <Input
              id="dep-subject"
              value={f.subject}
              maxLength={60}
              onChange={(e) => set({ subject: e.target.value })}
            />
          </div>
          <div className={css.field}>
            <label htmlFor="dep-color">צבע</label>
            <div>
              <ColorPicker value={f.color} showText disabledAlpha onChange={(c) => set({ color: c.toHexString() })}>
                <Button id="dep-color" icon={<span className={css.swatch} style={shiftVars(f.color)} />}>
                  בחירת צבע
                </Button>
              </ColorPicker>
            </div>
          </div>
          <div className={css.field}>
            <label htmlFor="dep-teams">צוותים</label>
            <Select
              id="dep-teams"
              mode="multiple"
              optionFilterProp="label"
              disabled={!f.section}
              placeholder={f.section ? 'בחירת צוותים' : 'בחרו קודם אזור'}
              value={f.teams}
              onChange={(v) => set({ teams: v })}
              options={teams
                .filter((t) => t.section === f.section)
                .map((t) => ({
                  value: t.id,
                  label: taken.has(t.id) ? `${t.name} (שייך ל${taken.get(t.id)})` : t.name,
                  disabled: taken.has(t.id),
                }))}
            />
          </div>
          {errors.all && (
            <p role="alert" className={css.error}>
              {errors.all}
            </p>
          )}
        </div>
      </Modal>
    );
  },
);
const DepartmentsTab = observer(() => {
  const state = useApi<Department[]>('/departments', 'departments', 'teams');
  const [form, setForm] = useState<{ department?: Department } | null>(null);
  const [id, setId] = useState<string>();
  const d = state.data?.find((x) => x.id === id) ?? state.data?.[0];
  const remove = async (x: Department) => {
    if (
      await confirm(
        `למחוק את ${x.name}?`,
        'הצוותים עצמם יישארו, בלי מחלקה. שיבוצי "מחלקה אחראית" שלה יימחקו.',
        'מחיקת המחלקה',
      )
    )
      if (await send(() => api.del(`/departments/${x.id}`), 'departments', 'teams')) notify.success(`${x.name} נמחקה`);
  };
  return (
    <div className={css.panel}>
      <div className={css.top}>
        {d && (
          <>
            <Select
              className={css.pick}
              aria-label="מחלקה"
              value={d.id}
              onChange={setId}
              options={state.data!.map((x) => ({ value: x.id, label: x.name }))}
            />
            <Round look="edit" label="עריכת מחלקה" onClick={() => setForm({ department: d })} />
            <Round look="remove" label="מחיקת מחלקה" onClick={() => remove(d)} />
          </>
        )}
        <Round look="add" label="הוספת מחלקה" onClick={() => setForm({})} />
      </div>
      <Ready of={[state]}>
        {() =>
          d ? (
            <>
              <dl className={css.facts}>
                <dt>שם :</dt>
                <dd className={css.named}>
                  <span className={css.swatch} style={shiftVars(d.color)} aria-hidden="true" />
                  {d.name}
                </dd>
                <dt className="sr-only">אזור ותחום</dt>
                <dd>
                  {d.section}
                  {d.subject && `, ${d.subject}`}
                </dd>
                <dt>צוותי :</dt>
              </dl>
              <Table
                className={css.table}
                rowKey="id"
                pagination={false}
                dataSource={d.teams}
                locale={{ emptyText: 'אין צוותים במחלקה' }}
                scroll={{ x: true }}
                columns={[
                  { title: 'שם הצוות', dataIndex: 'name' },
                  { title: 'אזור', dataIndex: 'section' },
                  {
                    title: 'מספר עובדים',
                    dataIndex: 'people',
                    render: (n: number) => <span className="num">{n}</span>,
                  },
                ]}
              />
            </>
          ) : (
            <Empty title="אין עדיין מחלקות" />
          )
        }
      </Ready>
      {form && <DepartmentForm department={form.department} all={state.data ?? []} close={() => setForm(null)} />}
    </div>
  );
});
const SectionTab = observer(() => {
  const [section, setSection] = useState(SECTIONS[0]);
  const [archive, setArchive] = useState(false);
  const [form, setForm] = useState<{ shift?: Shift } | null>(null);
  const state = useApi<Shift[]>(`/shifts?scope=section${archive ? '&archived=true' : ''}`, 'shifts');
  const setArchived = async (s: Shift, v: boolean) => {
    const go = (x: boolean) => send(() => api.put(`/shifts/${s.id}/archived`, { archived: x }), 'shifts');
    if (await go(v))
      notifyUndo(v ? `${s.title} הועבר לארכיון` : `${s.title} שוחזר`, () => {
        void go(!v);
      });
  };
  return (
    <div className={css.panel}>
      <div className={css.top}>
        <Select
          className={css.pick}
          aria-label="אזור"
          value={section}
          onChange={setSection}
          options={options(SECTIONS)}
        />
        <Round
          look="archive"
          label={archive ? 'חזרה לפעילים' : 'ארכיון'}
          aria-pressed={archive}
          onClick={() => setArchive(!archive)}
        />
        <Round look="add" label="הוספת משמרת לאזור" disabled={archive} onClick={() => setForm({})} />
      </div>
      <Ready of={[state]}>
        {() => {
          const list = state
            .data!.filter((s) => s.section === section && Boolean(s.archivedAt) === archive)
            .sort(byOrder);
          return list.length ? (
            <div className={css.grid}>
              {list.map((s) => (
                <article key={s.id} className={css.card}>
                  <div>
                    <ShiftChip shift={s} />
                  </div>
                  <p className="num">{fmtTimes(s)}</p>
                  {s.system && <p className={css.muted}>{DUTY_TYPES.find((d) => d.value === s.system)?.label}</p>}
                  <div className={css.actions}>
                    {archive ? (
                      <Button onClick={() => setArchived(s, false)}>שחזור</Button>
                    ) : (
                      <>
                        <Button icon={<EditOutlined aria-hidden="true" />} onClick={() => setForm({ shift: s })}>
                          עריכה
                        </Button>
                        <Button onClick={() => setArchived(s, true)}>לארכיון</Button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty
              title={archive ? 'הארכיון ריק' : 'אין משמרות לאזור הזה'}
              text={archive ? undefined : 'משמרות של אזור מופיעות בטבלת התורנים.'}
            />
          );
        }}
      </Ready>
      {form && (
        <ShiftForm
          shift={form.shift}
          preset={{ kind: 'shift', scope: 'section', teams: [], section }}
          close={() => setForm(null)}
        />
      )}
    </div>
  );
});
const KIND = { note: 'הודעה', task: 'משימה', leadNote: 'הערת ראש צוות', vacation: 'בקשת חופשה' };
const ReportsTab = observer(() => {
  const state = useApi<Report[]>('/reports', 'reports');
  const close = (r: Report, remove: boolean) =>
    send(() => api.put(`/reports/${r.id}/closed`, { remove }), 'reports', 'notes', 'assignments', 'vacations').then(
      (ok) => {
        if (ok) notify.success(remove ? 'הטקסט נמחק והדיווח נסגר' : 'הדיווח נסגר');
      },
    );
  return (
    <Ready of={[state]}>
      {() => {
        const list = state.data!;
        return list.length ? (
          <div className={css.grid}>
            {list.map((r) => (
              <article key={r.id} className={css.card}>
                <div className={css.titleRow}>
                  <h2 className="card-title">
                    {KIND[r.kind]}
                    {r.teamName && `, ${r.teamName}`}
                  </h2>
                  <span className={`${css.status} ${r.status === 'open' ? css.progress : css.confirm}`}>
                    {r.status === 'open' ? 'פתוח' : 'טופל'}
                  </span>
                </div>
                <p className={css.quote} dir="auto">
                  {r.text}
                </p>
                {r.reason && <p>סיבה: {r.reason}</p>}
                <p className={css.muted}>
                  דיווח: {r.reporterName}, <span className="num">{dayjs(r.createdAt).format('DD/MM/YYYY HH:mm')}</span>
                </p>
                {r.status === 'open' && (
                  <div className={css.actions}>
                    <Button
                      danger
                      onClick={async () => {
                        if (
                          await confirm(
                            'למחוק את הטקסט הזה?',
                            'הוא יוסר מהלוח לכולם. אי אפשר לבטל את זה.',
                            'מחיקת הטקסט',
                          )
                        )
                          void close(r, true);
                      }}
                    >
                      מחיקת הטקסט
                    </Button>
                    <Button onClick={() => close(r, false)}>סגירה בלי מחיקה</Button>
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : (
          <Empty
            icon={<FlagOutlined aria-hidden="true" />}
            title="אין דיווחים"
            text="כשמישהו ידווח על טקסט פוגעני, הוא יופיע כאן."
          />
        );
      }}
    </Ready>
  );
});

export const AdminPage = observer(() => {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'teams';
  const requests = useApi<JoinRequest[]>('/join-requests', 'joinRequests');
  const reports = useApi<Report[]>('/reports', 'reports');
  const waiting = requests.data?.filter((r) => r.status === 'progress').length ?? 0;
  const openReports = reports.data?.filter((r) => r.status === 'open').length ?? 0;
  return (
    <div className={css.page}>
      <PageHeader title="ניהול המערכת" />
      <Tabs
        className={css.tabs}
        activeKey={tab}
        destroyOnHidden
        onChange={(k) => setParams(k === 'teams' ? {} : { tab: k }, { replace: true })}
        items={[
          { key: 'teams', label: 'יצירת צוות', children: <TeamsTab /> },
          { key: 'requests', label: `בקשות הצטרפות${waiting ? ` (${waiting})` : ''}`, children: <RequestsTab /> },
          { key: 'departments', label: 'ניהול מחלקות', children: <DepartmentsTab /> },
          { key: 'sections', label: 'משמרות לאזורים', children: <SectionTab /> },
          { key: 'reports', label: `דיווחים${openReports ? ` (${openReports})` : ''}`, children: <ReportsTab /> },
        ]}
      />
    </div>
  );
});
