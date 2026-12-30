import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  BarChartOutlined,
  EyeOutlined,
  SearchOutlined,
  SettingOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Button, Input, Modal, Segmented, Table, Tooltip } from 'antd';
import { observer } from 'mobx-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LinkButton } from '../../components/common/LinkButton';
import { Pop } from '../../components/common/Pop';
import { Avatar } from '../../components/common/Avatar';
import { Empty } from '../../components/common/Empty';
import { PageHeader } from '../../components/common/PageHeader';
import { RangeNav, goToday } from '../../components/common/RangeNav';
import { Ready } from '../../components/common/Ready';
import { useMembers, useRoster, useShifts, useTeams } from '../../hooks/useTeams';
import { withQuery } from '../../services/api';
import { useApi } from '../../stores/data.store';
import { session } from '../../stores/session.store';
import { ui, type Range } from '../../stores/ui.store';
import type { Shift, Vacation } from '../../types/types';
import { shiftVars } from '../../utils/color';
import { WEEKDAYS, dayjs, fmt, fmtShort, fmtTimes, weekdayOf } from '../../utils/dates';
import { canManageShift } from '../../utils/permissions';
import { KIND_ONE, byOrder, recurs, slotsOf } from '../../utils/roster';
import { rangeOf } from '../../utils/range';
import css from './Statistics.module.css';

const SUMMARY: Record<Range, string> = { day: 'סיכום יומי', week: 'סיכום שבועי', month: 'סיכום חודשי' };
const BALANCE: Record<Range, string> = { day: 'מאזן יומי', week: 'מאזן שבועי', month: 'מאזן חודשי' };

/** The magnifier in the coloured head of a table. */
const Search = ({ hint, value, set }: { hint: string; value: string; set: (v: string) => void }) => {
  const [open, setOpen] = useState(false);
  return (
    <Pop
      open={open}
      onOpenChange={setOpen}
      placement="bottomLeft"
      content={
        <form
          className={css.search}
          onSubmit={(e) => {
            e.preventDefault();
            setOpen(false);
          }}
        >
          <Input aria-label="חיפוש בטבלה" placeholder={hint} value={value} onChange={(e) => set(e.target.value)} />
          <div>
            <Button
              size="small"
              onClick={() => {
                set('');
                setOpen(false);
              }}
            >
              נקה
            </Button>
            <Button size="small" type="primary" htmlType="submit">
              אישור
            </Button>
          </div>
        </form>
      }
    >
      <Button
        type="text"
        size="small"
        className={value ? css.on : undefined}
        icon={<SearchOutlined aria-hidden="true" />}
        aria-label={value ? `חיפוש בטבלה: ${value}` : 'חיפוש בטבלה'}
      />
    </Pop>
  );
};

/** How the load is shared: what is short of people, who did how much, and what was finished. */
export const Statistics = observer(() => {
  const { team, ...teamState } = useTeams();
  const r = rangeOf(ui.range, ui.date);
  const days = ui.range === 'month' ? r.days.filter((d) => d.slice(0, 7) === ui.date.slice(0, 7)) : r.days;
  const ids = team ? [team.id] : undefined;
  const roster = useRoster(days[0], days.at(-1)!, ids);
  const shiftsState = useShifts(ids);
  const membersState = useMembers(ids);
  const requests = useApi<Vacation[]>(team ? withQuery('/vacations', { teams: ids }) : null, 'vacations');
  const [open, setOpen] = useState<string | null>(null);
  const [sort, setSort] = useState<'most' | 'least'>('most');
  const [findTask, setFindTask] = useState('');
  const [findOther, setFindOther] = useState('');
  const [who, setWho] = useState<string | null>(null);
  const body = () => {
    const live = shiftsState.data!;
    const all = [...live, ...roster.data!.shifts.filter((s) => !live.some((x) => x.id === s.id))].sort(byOrder);
    const assignments = roster.data!.assignments.filter((a) => a.date >= days[0]);
    const members = membersState.data!.filter(
      (m) => m.active && (!ui.people.length || ui.people.includes(m.person.id)),
    );
    const people = members.map((m) => m.person);
    const cards = live
      .filter((s) => s.kind === 'shift')
      .sort(byOrder)
      .map((s) => {
        const list = days
          .filter((d) => recurs(s, d) || (s.optional && assignments.some((a) => a.shift === s.id && a.date === d)))
          .map((d) => ({ date: d, have: slotsOf(d, [s], assignments).reduce((n, x) => n + x.people.length, 0) }));
        return {
          s,
          list,
          missing: s.staffing ? list.reduce((n, x) => n + Math.max(0, s.staffing - x.have), 0) : 0,
          people: list.reduce((n, x) => n + x.have, 0),
        };
      });
    const did = (person: string, s: Shift) =>
      assignments.filter((a) => a.shift === s.id && a.people.includes(person)).length;
    const shifts = all.filter((s) => s.kind === 'shift');
    const way = sort === 'most' ? 1 : -1;
    const justice = people
      .map((p) => {
        const rows = shifts
          .map((s) => {
            const n = did(p.id, s);
            return { s, n, points: n * s.weight };
          })
          .sort((a, b) => way * (b.points - a.points));
        return { p, rows, total: rows.reduce((n, r) => n + r.points, 0) };
      })
      .sort((a, b) => way * (b.total - a.total) || a.p.name.localeCompare(b.p.name, 'he'));
    const has = (q: string, ...words: string[]) => !q.trim() || words.some((w) => w.includes(q.trim()));
    const tasks = people
      .map((p) => {
        const own = assignments.flatMap((a) => a.tasks.filter((t) => t.person === p.id));
        return { key: p.id, name: p.name, total: own.length, done: own.filter((t) => t.done).length };
      })
      .filter((x) => has(findTask, x.name, String(x.total), String(x.done)))
      .sort((a, b) => b.total - a.total || b.done - a.done || a.name.localeCompare(b.name, 'he'));
    // Every chore, absence and vacation request, a row for each day.
    const others = all.filter((s) => s.kind !== 'shift');
    const log = [
      ...assignments.flatMap((a) => {
        const s = others.find((x) => x.id === a.shift);
        return s
          ? a.people.flatMap((id) => {
              const p = people.find((x) => x.id === id);
              return p
                ? [
                    {
                      key: `${a.id}${id}`,
                      date: a.date,
                      name: p.name,
                      chore: s.kind === 'chore',
                      type: KIND_ONE[s.kind],
                      what: s.title,
                      note: a.leadNote,
                    },
                  ]
                : [];
            })
          : [];
      }),
      ...(requests.data ?? [])
        .filter((v) => v.team === team!.id && v.status !== 'approved' && people.some((p) => p.id === v.person))
        .flatMap((v) =>
          days
            .filter((d) => d >= v.startDate && d <= v.endDate)
            .map((d) => ({
              key: `${v.id}${d}`,
              date: d,
              name: v.personName,
              chore: false,
              type: v.status === 'pending' ? 'בקשה ממתינה' : 'בקשה שנדחתה',
              what: v.title,
              note: v.description,
            })),
        ),
    ]
      .filter((x) => has(findOther, x.name, x.what, x.type, x.note, fmtShort(x.date)))
      .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, 'he'));
    const general = assignments.flatMap((a) => a.tasks.filter((t) => !t.person));
    const person = people.find((p) => p.id === who);
    const groups = assignments.flatMap((a) => {
      const s = all.find((x) => x.id === a.shift);
      const own = a.tasks.filter((t) => t.person === who);
      return s && own.length ? [{ a, s, own }] : [];
    });
    const picked = cards.find((x) => x.s.id === open);
    const none = (q: string, text: string) => ({ emptyText: q ? `אין תוצאות ל-"${q}"` : text });
    return (
      <>
        <section className={`${css.part} ${css.fixed}`} aria-labelledby="stat-shifts">
          <h2 className={css.title} id="stat-shifts">
            חוסרים במשמרות
          </h2>
          {cards.length ? (
            <ul className={css.cards} tabIndex={0} aria-labelledby="stat-shifts">
              {cards.map(({ s, list, missing, people: n }) => (
                <li key={s.id}>
                  <article className={css.card} style={shiftVars(s.color)}>
                    <div className={css.cardHead}>
                      <h3>{s.title}</h3>
                    </div>
                    <p className={`${css.when} num`}>{fmtTimes(s)}</p>
                    <div className={css.boxes}>
                      <Tooltip title="כמות המשמרות">
                        <span className={css.box}>
                          <span className="sr-only">כמות המשמרות: </span>
                          <b className="num">{list.length}</b>
                          <BarChartOutlined aria-hidden="true" />
                        </span>
                      </Tooltip>
                      <Tooltip title="כמות האנשים">
                        <span className={css.box}>
                          <span className="sr-only">כמות האנשים: </span>
                          <b className="num">{n}</b>
                          <UserOutlined aria-hidden="true" />
                        </span>
                      </Tooltip>
                    </div>
                    <div className={css.cardFoot}>
                      <Button
                        aria-label={`איוש ומשמרות: ${s.title}${missing ? `, ${missing} שיבוצים חסרים` : ''}`}
                        onClick={() => setOpen(s.id)}
                      >
                        איוש ומשמרות
                        {missing > 0 && (
                          <Tooltip title="שיבוצים חסרים">
                            <span className={`${css.short} num`}>{missing}</span>
                          </Tooltip>
                        )}
                      </Button>
                      {canManageShift(session.me, s.scope) && (
                        <Tooltip title="הגדרות">
                          <LinkButton
                            className={css.gear}
                            to={`/protected/config?editShift=${s.id}`}
                            aria-label={`הגדרות: ${s.title}`}
                            icon={<SettingOutlined aria-hidden="true" />}
                          />
                        </Tooltip>
                      )}
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="אין משמרות בצוות" />
          )}
        </section>
        <section className={css.part} aria-labelledby="stat-justice">
          <div className={css.titleRow}>
            <h2
              className={css.title}
              id="stat-justice"
              title="המאזן הוא סכום הניקוד של המשמרות. את הניקוד קובעים בהגדרות הצוות."
            >
              טבלת צדק
            </h2>
            <Button
              className={css.sort}
              icon={sort === 'most' ? <ArrowDownOutlined aria-hidden="true" /> : <ArrowUpOutlined aria-hidden="true" />}
              aria-label={`סדר לפי ניקוד: ${sort === 'most' ? 'יורד' : 'עולה'}`}
              onClick={() => setSort(sort === 'most' ? 'least' : 'most')}
            >
              {sort === 'most' ? 'יורד' : 'עולה'}
            </Button>
          </div>
          {people.length ? (
            <ul className={css.cards} tabIndex={0} aria-labelledby="stat-justice">
              {justice.map(({ p, rows, total }) => (
                <li key={p.id}>
                  <article className={css.person}>
                    <div className={css.personHead}>
                      <Avatar id={p.id} name={p.name} big />
                      <div>
                        <h3>{p.name}</h3>
                        <span className={css.balance}>
                          {BALANCE[ui.range]}: <span className="num">{total}</span>
                        </span>
                      </div>
                    </div>
                    <div className={css.rows} tabIndex={0} role="region" aria-label={`הניקוד של ${p.name}`}>
                      <table>
                        <thead>
                          <tr>
                            <th scope="col">שם משמרת</th>
                            <th scope="col">כמות הנקודות</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map(({ s, n, points }) => (
                            <tr key={s.id} title={`${n} משמרות, ניקוד ${s.weight} לכל אחת`}>
                              <th scope="row">
                                <span style={shiftVars(s.color)}>{s.title}</span>
                              </th>
                              <td className={points ? 'num' : css.zero}>{points}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          ) : (
            <p className={css.muted}>אין עובדים בצוות</p>
          )}
        </section>
        <div className={css.tables}>
          <section className={css.tasks} aria-labelledby="stat-tasks">
            <div className={css.green}>
              <h2 id="stat-tasks">סיכום משימות</h2>
              <Search hint="חפש לפי שם, כמות, הושלמו" value={findTask} set={setFindTask} />
            </div>
            <div className={css.wrap}>
              <Table
                size="small"
                pagination={false}
                dataSource={tasks}
                locale={none(findTask, 'אין עובדים להצגה')}
                columns={[
                  {
                    title: 'שם',
                    dataIndex: 'name',
                    sorter: (a, b) => a.name.localeCompare(b.name, 'he'),
                    render: (_, x) => (
                      <span className={css.name}>
                        {x.name}
                        {x.total > 0 && (
                          <Button
                            type="text"
                            size="small"
                            className={css.eye}
                            icon={<EyeOutlined aria-hidden="true" />}
                            aria-label={`המשימות של ${x.name}`}
                            onClick={() => setWho(x.key)}
                          />
                        )}
                      </span>
                    ),
                  },
                  { title: 'כמות', dataIndex: 'total', sorter: (a, b) => a.total - b.total },
                  { title: 'הושלמו', dataIndex: 'done', sorter: (a, b) => a.done - b.done },
                ]}
                summary={() =>
                  general.length > 0 &&
                  !findTask && (
                    <Table.Summary.Row>
                      <Table.Summary.Cell index={0}>משימות כלליות</Table.Summary.Cell>
                      <Table.Summary.Cell index={1}>{general.length}</Table.Summary.Cell>
                      <Table.Summary.Cell index={2}>{general.filter((t) => t.done).length}</Table.Summary.Cell>
                    </Table.Summary.Row>
                  )
                }
              />
            </div>
          </section>
          <section className={css.other} aria-labelledby="stat-other">
            <div className={css.green}>
              <h2 id="stat-other">מטלות וחופשות</h2>
              <Search hint="חפש לפי תאריך, סוג, עובד, פירוט" value={findOther} set={setFindOther} />
            </div>
            <div className={css.wrap}>
              <Table
                size="small"
                pagination={false}
                dataSource={log}
                locale={none(findOther, 'אין מטלות או חופשות בטווח הנבחר')}
                columns={[
                  {
                    title: 'תאריך',
                    dataIndex: 'date',
                    sorter: (a, b) => a.date.localeCompare(b.date),
                    render: (d: string) => <span className="num">{fmtShort(d)}</span>,
                  },
                  {
                    title: 'סוג',
                    dataIndex: 'type',
                    render: (_, x) => (
                      <span className={`${css.badge} ${x.chore ? css.chore : css.absence}`}>{x.type}</span>
                    ),
                  },
                  { title: 'עובד', dataIndex: 'name' },
                  {
                    title: 'פירוט',
                    dataIndex: 'what',
                    render: (_, x) => (
                      <span dir="auto">
                        {x.what}
                        {x.note && ` - ${x.note}`}
                      </span>
                    ),
                  },
                ]}
              />
            </div>
          </section>
        </div>
        {person && (
          <Modal
            open
            width={650}
            title={
              <div className={css.statusHead}>
                {person.name}
                <span>סטטוס משימות</span>
              </div>
            }
            onCancel={() => setWho(null)}
            footer={null}
          >
            <div className={css.groups}>
              {groups.map(({ a, s, own }) => (
                <section key={a.id} className={css.group} style={shiftVars(s.color)}>
                  <div className={css.groupHead}>
                    <strong>{s.title}</strong>
                    <span className="num">
                      יום {WEEKDAYS[weekdayOf(a.date)]} {fmtShort(a.date)} • {fmtTimes(s)}
                    </span>
                  </div>
                  <ul className="plain-list">
                    {own.map((t) => (
                      <li key={t.id} className={css.task}>
                        <span dir="auto">{t.text}</span>
                        <span className={t.done ? css.done : css.left}>{t.done ? 'הושלם' : 'לא הושלם'}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </Modal>
        )}
        {picked && (
          <Modal
            open
            centered
            width={420}
            styles={{
              content: { padding: 0, overflow: 'hidden' },
              header: { margin: 0, padding: 0 },
              body: { padding: '4px 20px 12px' },
            }}
            title={
              <div className={css.modalHead} style={shiftVars(picked.s.color)}>
                {picked.s.title}
              </div>
            }
            onCancel={() => setOpen(null)}
            footer={null}
          >
            {picked.list.length ? (
              <ul className={`plain-list ${css.dayRows}`}>
                {picked.list.map((x) => {
                  const need = picked.s.staffing;
                  return (
                    <li key={x.date}>
                      <Link
                        to="/protected/shifts"
                        title="לשיבוץ"
                        aria-label={`לשיבוץ: יום ${WEEKDAYS[weekdayOf(x.date)]}, ${fmt(x.date)}`}
                        onClick={() => ui.setDate(x.date)}
                      >
                        יום {WEEKDAYS[weekdayOf(x.date)]} - {fmtShort(x.date)}
                      </Link>
                      <span
                        className={`${css.count} num ${!need ? '' : x.have < need ? css.low : x.have > need ? css.over : css.exact}`}
                      >
                        <span className="sr-only">{need ? `שובצו ${x.have} מתוך ${need}` : `שובצו ${x.have}`}</span>
                        <span aria-hidden="true" dir="ltr">
                          {need ? `${x.have}/${need}` : x.have}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={css.muted}>אין משמרות בטווח</p>
            )}
          </Modal>
        )}
      </>
    );
  };
  const text =
    ui.range === 'day'
      ? fmt(ui.date)
      : ui.range === 'month'
        ? dayjs(ui.date).format('MM/YYYY')
        : `${fmtShort(days[0])} - ${fmtShort(days.at(-1)!)}`;
  return (
    <>
      <PageHeader title="סטטיסטיקות" subtitle={team?.name} tools />
      <div className={css.page}>
        <div className={css.bar}>
          <div className={css.range} data-tour="home-range-toggle">
            <Segmented<Range>
              aria-label="טווח"
              value={ui.range}
              onChange={(v) => ui.setRange(v)}
              options={[
                { value: 'day', label: 'יום' },
                { value: 'week', label: 'שבוע' },
                { value: 'month', label: 'חודש' },
              ]}
            />
          </div>
          <p className={css.summary}>
            <strong>{SUMMARY[ui.range]} -</strong>
            <span className="num">{text}</span>
          </p>
          <div className="nav-narrow">
            <RangeNav
              label={r.label}
              unit={r.unit}
              onPrevious={() => r.move(-1)}
              onNext={() => r.move(1)}
              onToday={goToday}
            />
          </div>
        </div>
        <Ready of={[teamState, roster, shiftsState, membersState, requests]}>{body}</Ready>
      </div>
    </>
  );
});
