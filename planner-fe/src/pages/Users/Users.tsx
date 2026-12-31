import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  FilterFilled,
  InboxOutlined,
  PlusCircleOutlined,
  SearchOutlined,
  SwapOutlined,
  TeamOutlined,
  UndoOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Button, Input, Modal, Table, Tooltip, type TableColumnsType } from 'antd';
import { observer } from 'mobx-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Empty } from '../../components/common/Empty';
import { PageHeader } from '../../components/common/PageHeader';
import { Ready } from '../../components/common/Ready';
import { TeamPicker } from '../../components/common/TeamPicker';
import { OnCallReport } from '../../components/OnCallReport/OnCallReport';
import { useMembers, useTeams } from '../../hooks/useTeams';
import { useIsPhone } from '../../hooks/useMedia';
import { api, withQuery } from '../../services/api';
import { confirm, notify } from '../../services/notify';
import { notifyUndo } from '../../services/undo';
import { dataStore, useApi } from '../../stores/data.store';
import { session } from '../../stores/session.store';
import type { Manager, Member, PersonLite } from '../../types/types';
import { addDays, fmt, fmtShort, today } from '../../utils/dates';
import { ROLE_NAMES, canEdit, canGiveRole, isAdmin } from '../../utils/permissions';
import { TRACK_NAMES } from '../../utils/tracks';
import { ManagerForm, MemberForm } from './MemberForm';
import css from './Users.module.css';

type Tab = 'members' | 'onCall' | 'managers';
const send = async (work: () => Promise<unknown>) => {
  try {
    await work();
    return true;
  } catch (e) {
    notify.error(e);
    return false;
  } finally {
    dataStore.invalidate('members', 'vacations');
  }
};
const matches = (p: PersonLite, q: string) =>
  !q || [p.name, p.username, p.workId ?? ''].some((x) => x.toLowerCase().includes(q.toLowerCase()));
const byText =
  <T,>(get: (x: T) => string) =>
  (a: T, b: T) =>
    get(a).localeCompare(get(b), 'he');
/** Upcoming dates, days in a row as a range: "03/01 - 06/01, 12/01". */
const datesText = (dates: string[]) => {
  const runs: [string, string][] = [];
  for (const d of dates.filter((x) => x >= today()).sort()) {
    const last = runs.at(-1);
    if (last && addDays(last[1], 1) === d) last[1] = d;
    else runs.push([d, d]);
  }
  return (
    runs.map(([a, b]) => (a === b ? fmtShort(a) : `${fmtShort(a)} - ${fmtShort(b)}`)).join(', ') || 'אין תאריכים קרובים'
  );
};

const TABS: { key: Tab; label: string; icon: React.ReactNode }[] = [
  { key: 'members', label: 'עובדים', icon: <UserOutlined aria-hidden="true" /> },
  { key: 'onCall', label: 'onCall', icon: <TeamOutlined aria-hidden="true" /> },
  { key: 'managers', label: 'מנהלים', icon: <EyeOutlined aria-hidden="true" /> },
];
/** `embedded`: inside the team management of the admin, which has its own title and team list. */
export const Users = observer(({ embedded = false }: { embedded?: boolean }) => {
  const me = session.me!;
  const mayEdit = canEdit(me);
  const phone = useIsPhone();
  const { team, ...teamState } = useTeams();
  const [params, setParams] = useSearchParams();
  const [inner, setInner] = useState<Tab>('members');
  const tab = embedded ? inner : (params.get('tab') as Tab) || 'members';
  const setTab = (k: Tab) => {
    if (embedded) setInner(k);
    else setParams(k === 'members' ? {} : { tab: k }, { replace: true });
    setQ('');
  };
  const [archive, setArchive] = useState(false);
  const [q, setQ] = useState('');
  const [form, setForm] = useState<{ member?: Member; manager?: Manager } | null>(null);
  const members = useMembers(team ? [team.id] : undefined);
  const oldMembers = useMembers(team && archive ? [team.id] : undefined, true);
  const managers = useApi<Manager[]>(team ? `/teams/${team.id}/managers` : null, 'members');
  const oldManagers = useApi<Manager[]>(
    team && archive ? withQuery(`/teams/${team.id}/managers`, { archived: true }) : null,
    'members',
  );

  const archiveMember = async (m: Member, archived: boolean) => {
    if (await send(() => api.put(`/members/${m.id}/archived`, { archived })))
      notifyUndo(archived ? `${m.person.name} הועבר לארכיון` : `${m.person.name} שוחזר`, () => {
        void send(() => api.put(`/members/${m.id}/archived`, { archived: !archived }));
      });
  };
  const move = async (m: Member) => {
    if (await send(() => api.patch(`/members/${m.id}`, { onCall: !m.onCall })))
      notifyUndo(`${m.person.name} עבר ל${m.onCall ? 'עובדים קבועים' : '-onCall'}`, () => {
        void send(() =>
          api.patch(`/members/${m.id}`, { onCall: m.onCall, activeDates: m.activeDates, track: m.track }),
        );
      });
  };
  const remove = async (m: Member) => {
    if (
      await confirm(
        `למחוק את ${m.person.name} מהצוות לצמיתות?`,
        'השיבוצים והבקשות שלו בצוות הזה יימחקו. אי אפשר לבטל את זה. ארכיון שומר את הכול.',
        'מחיקה לצמיתות',
      )
    )
      if (await send(() => api.del(`/members/${m.id}`))) notify.success(`${m.person.name} נמחק מהצוות`);
  };
  const setManager = (m: Manager, body: object) =>
    send(() => api.patch(`/managers/${m.id}`, { team: team!.id, role: m.role, ...body }));
  const memberActions = (m: Member) =>
    mayEdit ? (
      <div className={css.actions}>
        {!m.archivedAt && (
          <>
            <Tooltip title="עריכה">
              <Button
                icon={<EditOutlined aria-hidden="true" />}
                aria-label={`עריכת ${m.person.name}`}
                onClick={() => setForm({ member: m })}
              />
            </Tooltip>
            {m.role !== 'teamLead' && (
              <Tooltip title={m.onCall ? 'העברה לעובדים קבועים' : 'העברה ל-onCall'}>
                <Button
                  icon={<SwapOutlined aria-hidden="true" />}
                  aria-label={`העברת ${m.person.name} ל${m.onCall ? 'עובדים קבועים' : '-onCall'}`}
                  onClick={() => move(m)}
                />
              </Tooltip>
            )}
          </>
        )}
        <Tooltip title={m.archivedAt ? 'שחזור' : 'העברה לארכיון'}>
          <Button
            icon={m.archivedAt ? <UndoOutlined aria-hidden="true" /> : <InboxOutlined aria-hidden="true" />}
            aria-label={`${m.archivedAt ? 'שחזור' : 'העברה לארכיון'}: ${m.person.name}`}
            onClick={() => archiveMember(m, !m.archivedAt)}
          />
        </Tooltip>
        {isAdmin(me) && (
          <Tooltip title="מחיקה לצמיתות">
            <Button
              danger
              icon={<DeleteOutlined aria-hidden="true" />}
              aria-label={`מחיקת ${m.person.name} לצמיתות`}
              onClick={() => remove(m)}
            />
          </Tooltip>
        )}
      </div>
    ) : null;
  const managerActions = (m: Manager) =>
    mayEdit && canGiveRole(me, m.role) && (!m.everyTeam || isAdmin(me)) ? (
      <div className={css.actions}>
        {!m.archivedAt && (
          <Tooltip title="עריכה">
            <Button
              icon={<EditOutlined aria-hidden="true" />}
              aria-label={`עריכת ${m.person.name}`}
              onClick={() => setForm({ manager: m })}
            />
          </Tooltip>
        )}
        {!m.everyTeam && (
          <Tooltip title={m.archivedAt ? 'שחזור' : 'העברה לארכיון'}>
            <Button
              icon={m.archivedAt ? <UndoOutlined aria-hidden="true" /> : <InboxOutlined aria-hidden="true" />}
              aria-label={`${m.archivedAt ? 'שחזור' : 'העברה לארכיון'}: ${m.person.name}`}
              onClick={async () => {
                const v = !m.archivedAt;
                if (await setManager(m, { archived: v }))
                  notifyUndo(v ? `${m.person.name} הועבר לארכיון` : `${m.person.name} שוחזר`, () => {
                    void setManager(m, { archived: !v });
                  });
              }}
            />
          </Tooltip>
        )}
        {(m.everyTeam || m.archivedAt) && (
          <Tooltip title="הסרת ההרשאה">
            <Button
              danger
              icon={<DeleteOutlined aria-hidden="true" />}
              aria-label={`הסרת ההרשאה של ${m.person.name}`}
              onClick={async () => {
                if (
                  await confirm(
                    `להסיר את ההרשאה "${ROLE_NAMES[m.role]}" מ${m.person.name}?`,
                    'הגישה תיפסק מיד. אפשר לתת אותה שוב.',
                    'הסרת ההרשאה',
                  )
                )
                  if (await setManager(m, { remove: true })) notify.success('ההרשאה הוסרה');
              }}
            />
          </Tooltip>
        )}
      </div>
    ) : null;
  const active = (
    m: { active: boolean; person: PersonLite },
    save: (v: boolean) => Promise<unknown>,
    may = true,
    old = false,
  ) => {
    const look = `${css.tag} ${m.active ? '' : css.tagOff}`;
    const text = m.active ? 'פעיל' : 'לא פעיל';
    return mayEdit && may && !old ? (
      <Tooltip title="לחיצה משנה את המצב">
        <button
          type="button"
          role="switch"
          aria-checked={m.active}
          aria-label={`פעיל: ${m.person.name}`}
          className={look}
          onClick={() => save(!m.active)}
        >
          {text}
        </button>
      </Tooltip>
    ) : (
      <span className={look}>{text}</span>
    );
  };
  const pill = (text?: string) => (text ? <span className={css.pill}>{text}</span> : '-');
  const memberColumns: TableColumnsType<Member> = [
    {
      title: 'שם מלא',
      key: 'name',
      width: '11%',
      render: (_, m) => m.person.name,
      sorter: byText((m) => m.person.name),
      defaultSortOrder: 'ascend',
    },
    {
      title: 'שם משתמש',
      key: 'username',
      width: '12%',
      render: (_, m) => <bdi>{m.person.username}</bdi>,
      sorter: byText((m) => m.person.username),
    },
    {
      title: 'מספר',
      key: 'workId',
      width: '9%',
      render: (_, m) => <span className="num">{m.person.workId || '-'}</span>,
    },
    {
      title: 'תפקיד',
      dataIndex: 'profession',
      width: '12%',
      render: (v: string) => pill(v),
      filterIcon: <FilterFilled aria-label="סינון לפי תפקיד" />,
      sorter: byText((m) => m.profession),
      filters: [...new Set((members.data ?? []).map((m) => m.profession))].map((v) => ({ text: v, value: v })),
      onFilter: (v, m) => m.profession === v,
    },
    { title: 'מקום', dataIndex: 'section', width: '9%', sorter: byText((m) => m.section) },
    {
      title: 'האם פעיל',
      key: 'active',
      width: '9%',
      sorter: (a, b) => Number(b.active) - Number(a.active),
      render: (_, m) =>
        active(m, (v) => send(() => api.patch(`/members/${m.id}`, { active: v })), true, Boolean(m.archivedAt)),
    },
    tab === 'onCall'
      ? {
          title: 'פעיל בתאריכים',
          key: 'dates',
          width: '15%',
          render: (_, m) => <span className="num">{datesText(m.activeDates)}</span>,
        }
      : {
          title: 'באיזה מסלול סגירות',
          key: 'track',
          width: '19%',
          sorter: byText((m) => (m.track ? TRACK_NAMES[m.track] : '')),
          render: (_, m) =>
            m.track ? (
              <>
                {TRACK_NAMES[m.track]}
                {m.nextLeave && (
                  <div className={css.next}>
                    היציאה הבאה: <span className="num">{fmt(m.nextLeave)}</span>
                  </div>
                )}
              </>
            ) : (
              '-'
            ),
        },
    { title: 'הרשאות', key: 'role', width: '11%', render: (_, m) => ROLE_NAMES[m.role], sorter: byText((m) => m.role) },
    ...(mayEdit
      ? [
          {
            title: <span className="sr-only">פעולות</span>,
            key: 'actions',
            width: '14%',
            render: (_: unknown, m: Member) => memberActions(m),
          },
        ]
      : []),
  ];
  const managerColumns: TableColumnsType<Manager> = [
    {
      title: 'שם מלא',
      key: 'name',
      width: '11%',
      render: (_, m) => m.person.name,
      sorter: byText((m) => m.person.name),
      defaultSortOrder: 'ascend',
    },
    {
      title: 'שם משתמש',
      key: 'username',
      width: '12%',
      render: (_, m) => <bdi>{m.person.username}</bdi>,
      sorter: byText((m) => m.person.username),
    },
    {
      title: 'מספר',
      key: 'workId',
      width: '9%',
      render: (_, m) => <span className="num">{m.person.workId || '-'}</span>,
    },
    {
      title: 'תפקיד',
      key: 'profession',
      width: '11%',
      render: (_, m) => pill(m.profession),
      sorter: byText((m) => m.profession),
    },
    {
      title: 'מקום',
      key: 'section',
      width: '9%',
      render: (_, m) => m.section || '-',
      sorter: byText((m) => m.section),
    },
    {
      title: 'הרשאות',
      key: 'role',
      width: '11%',
      sorter: byText((m) => ROLE_NAMES[m.role]),
      render: (_, m) => (
        <>
          {ROLE_NAMES[m.role]}
          {m.everyTeam && <div className={css.muted}>בכל הצוותים</div>}
        </>
      ),
    },
    {
      title: 'האם פעיל',
      key: 'active',
      width: '9%',
      render: (_, m) =>
        active(m, (v) => setManager(m, { active: v }), !m.everyTeam && canGiveRole(me, m.role), Boolean(m.archivedAt)),
    },
    ...(mayEdit
      ? [
          {
            title: <span className="sr-only">פעולות</span>,
            key: 'actions',
            width: '14%',
            render: (_: unknown, m: Manager) => managerActions(m),
          },
        ]
      : []),
  ];
  const add = tab === 'managers' ? 'הוספת מנהל' : 'הוספת משתמשים';
  const body = (old: boolean) => {
    const table = {
      pagination: false as const,
      className: css.table,
      scroll: { x: 960, y: old ? '50dvh' : embedded ? undefined : 'calc(100dvh - 270px)' },
    };
    const word = old ? '' : q;
    const empty = (
      <Empty
        title={word ? 'לא נמצא אף אחד' : old ? 'הארכיון ריק' : 'אין כאן עדיין אף אחד'}
        text={word ? 'נסו שם אחר, שם משתמש או מספר.' : undefined}
        action={word ? <Button onClick={() => setQ('')}>ניקוי החיפוש</Button> : undefined}
      />
    );
    if (tab === 'managers') {
      const list = (old ? oldManagers : managers).data!.filter((m) => matches(m.person, word));
      if (!list.length) return empty;
      if (phone)
        return (
          <ul className={css.cards}>
            {list.map((m) => (
              <li key={m.id} className={css.card}>
                <h2 className="card-title">{m.person.name}</h2>
                <dl>
                  <dt>שם משתמש</dt>
                  <dd>
                    <bdi>{m.person.username}</bdi>
                  </dd>
                  <dt>הרשאה</dt>
                  <dd>
                    {ROLE_NAMES[m.role]}
                    {m.everyTeam && ', בכל הצוותים'}
                  </dd>
                  <dt>פעיל</dt>
                  <dd>{m.active ? 'כן' : 'לא'}</dd>
                </dl>
                {managerActions(m)}
              </li>
            ))}
          </ul>
        );
      return <Table rowKey="id" columns={managerColumns} dataSource={list} {...table} />;
    }
    const list = (old ? oldMembers : members).data!.filter(
      (m) => m.onCall === (tab === 'onCall') && Boolean(m.archivedAt) === old && matches(m.person, word),
    );
    if (!list.length) return empty;
    if (phone)
      return (
        <ul className={css.cards}>
          {list.map((m) => (
            <li key={m.id} className={css.card}>
              <h2 className="card-title">{m.person.name}</h2>
              <dl>
                <dt>שם משתמש</dt>
                <dd>
                  <bdi>{m.person.username}</bdi>
                </dd>
                <dt>מספר</dt>
                <dd className="num">{m.person.workId || '-'}</dd>
                <dt>תפקיד</dt>
                <dd>{m.profession}</dd>
                <dt>מקום</dt>
                <dd>{m.section}</dd>
                <dt>פעיל</dt>
                <dd>{active(m, (v) => send(() => api.patch(`/members/${m.id}`, { active: v })))}</dd>
                {m.onCall ? (
                  <>
                    <dt>תאריכים</dt>
                    <dd className="num">{datesText(m.activeDates)}</dd>
                  </>
                ) : (
                  <>
                    <dt>מסלול</dt>
                    <dd>{m.track ? TRACK_NAMES[m.track] : '-'}</dd>
                  </>
                )}
                <dt>הרשאות</dt>
                <dd>{ROLE_NAMES[m.role]}</dd>
              </dl>
              {memberActions(m)}
            </li>
          ))}
        </ul>
      );
    return <Table rowKey="id" columns={memberColumns} dataSource={list} {...table} />;
  };
  return (
    <div className={embedded ? undefined : css.page}>
      {!embedded && <PageHeader title="ניהול משתמשים" subtitle={team?.name} />}
      <div className={css.row}>
        <div className={css.tabs} role="group" aria-label="סוג המשתמשים">
          {TABS.map((t) => (
            <Button
              key={t.key}
              type={t.key === tab ? 'primary' : 'default'}
              aria-pressed={t.key === tab}
              icon={t.icon}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </Button>
          ))}
        </div>
        <Input
          className={css.search}
          allowClear
          prefix={<SearchOutlined aria-hidden="true" />}
          aria-label="חיפוש לפי שם, שם משתמש או מספר"
          placeholder="חיפוש לפי שם או מספר"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {!embedded && <TeamPicker />}
      </div>
      <Ready of={[teamState, tab === 'managers' ? managers : members]}>{() => body(false)}</Ready>
      <div className={css.bottom}>
        <Button onClick={() => setArchive(true)}>ארכיון</Button>
        {tab === 'onCall' && team && <OnCallReport teams={[team]} />}
        {mayEdit && (
          <Button
            type="primary"
            icon={<PlusCircleOutlined aria-hidden="true" />}
            iconPosition="end"
            onClick={() => setForm({})}
          >
            {add}
          </Button>
        )}
      </div>
      <Modal open={archive} onCancel={() => setArchive(false)} footer={null} width="min(1200px, 90vw)" title="ארכיון">
        <Ready of={[tab === 'managers' ? oldManagers : oldMembers]}>{() => body(true)}</Ready>
      </Modal>
      {form &&
        team &&
        (tab === 'managers' ? (
          <ManagerForm team={team} manager={form.manager} close={() => setForm(null)} />
        ) : (
          <MemberForm
            team={team}
            member={form.member}
            onCall={form.member?.onCall ?? tab === 'onCall'}
            close={() => setForm(null)}
          />
        ))}
    </div>
  );
});
