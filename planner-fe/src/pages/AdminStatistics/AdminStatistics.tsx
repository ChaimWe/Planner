import { TeamOutlined } from '@ant-design/icons';
import { Button, Checkbox, Tooltip, Tree } from 'antd';
import { observer } from 'mobx-react';
import { useState } from 'react';
import { PageHeader } from '../../components/common/PageHeader';
import { Ready } from '../../components/common/Ready';
import { useApi } from '../../stores/data.store';
import { PROFESSIONS, type Overview } from '../../types/types';
import { WEEKDAYS_SHORT, addDays, dayjs, daysFrom, iso, today, weekStart, weekdayOf } from '../../utils/dates';
import css from './AdminStatistics.module.css';
import { Box, Graph, Ring, Stepper, dot, top, type Series } from './Boxes';

type Person = Overview['members'][0];
const LEVELS = [
  { name: 'רמה 8-15', has: (n: number) => n >= 8 },
  { name: 'רמה 3-7', has: (n: number) => n >= 3 && n < 8 },
  { name: 'רמה 2', has: (n: number) => n === 2 },
  { name: 'רמה 1', has: (n: number) => n === 1 },
  { name: 'לא מזוהה', has: (n: number) => !n },
];
const levelOf = (p: Person) => Number(p.level?.match(/\d+/)?.[0] ?? 0);
const byLevel = (list: Person[]) =>
  LEVELS.map((l) => ({ name: l.name, n: list.filter((p) => l.has(levelOf(p))).length }));

const LEVEL_COLORS = ['#73c271', '#ff6498', '#64c1ff', '#8a94a3', '#ff3f3f'];
const JOB_COLORS = [
  '#ffeb6a',
  '#ffa268',
  '#c7e58a',
  '#e7d7b0',
  '#f58858',
  '#b991e0',
  '#8ad9cf',
  '#98ff98',
  '#feb5cd',
  '#79c3e3',
  '#fdd650',
];
const jobColor = (p: string) => JOB_COLORS[PROFESSIONS.indexOf(p)] ?? JOB_COLORS.at(-1)!;

/** The whole organisation in numbers. No names: only counts. */
export const AdminStatistics = observer(() => {
  const [date, setDate] = useState(today());
  const month = date.slice(0, 7);
  const state = useApi<Overview>(`/admin/overview?month=${month}`, 'assignments', 'members', 'departments', 'teams');
  const [picked, setPicked] = useState<string[] | null>(null);
  const [kinds, setKinds] = useState<string[]>(['live', 'plain']);
  const go = (n: number) => {
    const d = dayjs(`${month}-01`).add(n, 'month');
    setDate(d.format('YYYY-MM') === today().slice(0, 7) ? today() : iso(d));
  };
  const body = () => {
    const { departments, members, assignments } = state.data!;
    const allTeams = [
      ...new Set([...departments.flatMap((d) => d.teams.map((t) => t.id)), ...members.map((m) => m.team)]),
    ];
    const inDep = new Set(departments.flatMap((d) => d.teams.map((t) => t.id)));
    const loose = allTeams.filter((t) => !inDep.has(t));
    const teams = new Set(picked ?? allTeams);
    const own = members.filter((m) => teams.has(m.team));
    const staff = own.filter((m) => !m.onCall);
    const used = assignments.filter((a) => a.teams.some((t) => teams.has(t)));
    // A person counts for a chosen team only, also on a shift that several teams share.
    const inTeams = new Set(own.map((m) => m.person));
    const count = (d: string, ok: (a: Overview['assignments'][0]) => boolean) =>
      new Set(used.filter((a) => a.date === d && ok(a)).flatMap((a) => a.people.filter((p) => inTeams.has(p)))).size;
    const days = daysFrom(`${month}-01`, dayjs(`${month}-01`).daysInMonth());
    const live = (a: Overview['assignments'][0]) => a.kind === 'shift' && a.operational;
    const plain = (a: Overview['assignments'][0]) => a.kind === 'shift' && !a.operational;
    const perDay = days.map((d) => ({ label: String(dayjs(d).date()), live: count(d, live), plain: count(d, plain) }));
    const jobsOf = (list: Person[]): Series[] =>
      PROFESSIONS.filter((p) => list.some((m) => m.profession === p)).map((p) => ({
        key: p,
        name: p,
        color: jobColor(p),
      }));
    const call = own.filter((m) => m.onCall);
    const summoned = call.filter((m) => m.activeDates.length);
    const callDays = days.map((d) => {
      const ready = call.filter((m) => m.activeDates.includes(d));
      const on = new Set(used.filter((a) => a.date === d && a.kind === 'shift').flatMap((a) => a.people));
      return {
        label: String(dayjs(d).date()),
        on: ready.filter((m) => on.has(m.person)).length,
        off: ready.filter((m) => !on.has(m.person)).length,
      };
    });
    const from = weekStart(date);
    const professionOf = new Map(own.map((m) => [m.person, m.profession]));
    const week = daysFrom(from, 7).map((d) => {
      const people = [
        ...new Set(
          used
            .filter(
              (a) => a.date === d && ((kinds.includes('live') && live(a)) || (kinds.includes('plain') && plain(a))),
            )
            .flatMap((a) => a.people),
        ),
      ].flatMap((p) => professionOf.get(p) ?? []);
      return {
        label: `${WEEKDAYS_SHORT[weekdayOf(d)]} ${dayjs(d).format('D/M')}`,
        ...Object.fromEntries(PROFESSIONS.map((p) => [p, people.filter((x) => x === p).length])),
      };
    });
    const mark = month === today().slice(0, 7) ? String(dayjs(today()).date()) : undefined;
    const ends = own.flatMap((m) => m.endDate?.slice(0, 7) ?? []);
    const months = [...new Set(ends)].sort();
    const byYear = months.length > 14;
    const buckets = byYear ? [...new Set(ends.map((e) => e.slice(0, 4)))].sort() : months;
    const leaving = buckets.map((b) => ({
      label: byYear ? b : dayjs(`${b}-01`).format('MM/YYYY'),
      n: ends.filter((e) => e.startsWith(b)).length,
    }));
    const sexes = [
      { label: 'עובדות', n: own.filter((m) => m.gender === 'female').length },
      { label: 'עובדים', n: own.filter((m) => m.gender === 'male').length },
      { label: 'לא ידוע', n: own.filter((m) => !m.gender).length },
    ].filter((x, i) => i < 2 || x.n);
    const inMonth = date.slice(0, 7) === month;
    const depTeams = (id: string) => departments.find((d) => d.id === id)!.teams.map((t) => t.id);
    const has = (id: string) => {
      const t = depTeams(id);
      return t.some((x) => teams.has(x));
    };
    const flip = (id: string) => {
      const t = depTeams(id);
      setPicked(has(id) ? [...teams].filter((x) => !t.includes(x)) : [...new Set([...teams, ...t])]);
    };
    const check = (keys: string[]) => {
      const next = [...new Set(keys.flatMap((x) => (x === 'loose' ? loose : x.startsWith('d-') ? [] : [x])))];
      setPicked(next.length === allTeams.length ? null : next);
    };
    const checked = [
      ...[...teams].filter((t) => inDep.has(t)),
      ...(loose.length && loose.every((t) => teams.has(t)) ? ['loose'] : []),
    ];
    return (
      <>
        <h2 className={css.head}>מחלקות</h2>
        <div className={css.filter}>
          <div className={css.side}>
            <h2>פילטור נתונים לפי מחלקה</h2>
            <Button onClick={() => setPicked(null)}>בחר הכל</Button>
            <Button onClick={() => setPicked([])}>הסר הכל</Button>
            <p>ניתן לבחור פילטור עד לרמת הצוותים</p>
            <Tree
              aria-label="מחלקות וצוותים"
              checkable
              selectable={false}
              checkedKeys={checked}
              onCheck={(k) => check(k as string[])}
              treeData={[
                ...departments.map((d) => ({
                  key: `d-${d.id}`,
                  title: d.subject ? `${d.name} - ${d.subject}` : d.name,
                  children: d.teams.map((t) => ({ key: t.id, title: t.name })),
                })),
                ...(loose.length ? [{ key: 'loose', title: 'צוותים בלי מחלקה' }] : []),
              ]}
            />
          </div>
          <div className={css.pool} style={top(0)} tabIndex={0} role="group" aria-label="מחלקות">
            {departments.map((d) => {
              const list = members.filter((m) => !m.onCall && d.teams.some((t) => t.id === m.team));
              const levels = byLevel(list);
              return (
                <button
                  key={d.id}
                  type="button"
                  className={css.department}
                  aria-pressed={has(d.id)}
                  onClick={() => flip(d.id)}
                >
                  <strong>{d.name}</strong>
                  <span>{d.subject}</span>
                  <Tooltip
                    color="gray"
                    title={
                      <div className={css.levels}>
                        {levels.map((l, i) => (
                          <div key={l.name} className={css.level}>
                            {l.n} {l.name}
                            <i style={dot(LEVEL_COLORS[i])}>
                              <TeamOutlined aria-hidden="true" />
                            </i>
                          </div>
                        ))}
                      </div>
                    }
                  >
                    <span className={css.chip}>
                      <i>
                        <TeamOutlined aria-hidden="true" />
                      </i>
                      <span className="num">{new Set(list.map((m) => m.person)).size}</span> עובדים
                    </span>
                  </Tooltip>
                  <span className="sr-only">
                    {levels
                      .filter((l) => l.n)
                      .map((l) => `${l.name}: ${l.n}`)
                      .join(', ')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <h2 className="sr-only">נוכחות</h2>
        <div className={css.line}>
          <Ring
            title="נוכחות יומית"
            n={9}
            width="27.5%"
            size={css.low}
            empty="אין מידע"
            controls={
              <Stepper
                value={date}
                set={setDate}
                label="יום"
                unit={['היום הקודם', 'היום הבא']}
                step={(n) => setDate(addDays(date, n))}
              />
            }
            parts={[
              { name: 'שוטף', value: inMonth ? count(date, live) : 0, color: 'var(--part-1)' },
              { name: 'אופליין', value: count(date, plain), color: 'var(--part-2)' },
              { name: 'חופשה', value: count(date, (a) => a.kind === 'absence'), color: 'var(--part-3)' },
              { name: 'מטלות', value: count(date, (a) => a.kind === 'chore'), color: 'var(--part-4)' },
            ]}
          />
          <Graph
            title="מספר עובדים במשמרת"
            n={3}
            width="70%"
            size={css.low}
            kind="line"
            legend
            mark={mark}
            rows={perDay}
            series={[
              { key: 'live', name: 'שוטף', color: 'var(--live)' },
              { key: 'plain', name: 'אופליין', color: 'var(--plain)' },
            ]}
          />
        </div>
        <div className={css.line}>
          <Graph
            title="פילוח משמרות לפי מקצוע"
            n={5}
            width="25%"
            size={css.mid}
            first="יום"
            kind="bar"
            rows={[...week].reverse()}
            series={jobsOf(own)}
            controls={
              <Stepper
                value={date}
                set={setDate}
                picker="week"
                label="שבוע"
                unit={['שבוע קודם', 'שבוע הבא']}
                step={(n) => setDate(addDays(date, 7 * n))}
              />
            }
            under={
              <div className={css.checks} role="group" aria-label="סוג המשמרות">
                {[
                  ['live', 'משמרות פעילות'],
                  ['plain', 'משמרות רגילות'],
                ].map(([k, name]) => (
                  <label key={k}>
                    {name}
                    <Checkbox
                      checked={kinds.includes(k)}
                      onChange={(e) => setKinds(e.target.checked ? [...kinds, k] : kinds.filter((x) => x !== k))}
                    />
                  </label>
                ))}
              </div>
            }
          />
          <section
            className={`${css.box} ${css.mid} ${css.auto}`}
            style={{ ...top(8), width: '72%' }}
            aria-label="עובדים לפי מקצוע"
          >
            <h3 className="sr-only">עובדים לפי מקצוע</h3>
            <div className={css.jobs}>
              {PROFESSIONS.map((p) => ({ p, n: staff.filter((m) => m.profession === p).length }))
                .filter((x) => x.n)
                .sort((a, b) => b.n - a.n)
                .map(({ p, n }) => (
                  <div key={p} className={css.job}>
                    <div>
                      {p}
                      <div className="num">{n}</div>
                    </div>
                    <i style={dot(jobColor(p))} />
                  </div>
                ))}
              {!staff.length && <p>אין עובדים בבחירה הזו.</p>}
            </div>
          </section>
        </div>
        <h2 className={css.head}>onCall</h2>
        <div className={css.line}>
          <Graph
            title="מספר onCall משובצים"
            n={9}
            width="70%"
            size={css.low}
            kind="line"
            legend
            mark={mark}
            rows={callDays}
            series={[
              { key: 'on', name: 'שובץ למשמרת', color: 'var(--on)' },
              { key: 'off', name: 'לא שובץ למשמרת', color: 'var(--off)' },
            ]}
            empty="אף איש onCall לא היה פעיל החודש."
          />
          <Ring
            title={'סה"כ onCall'}
            n={3}
            width="27.5%"
            size={css.low}
            empty="אין מידע"
            parts={[
              ...departments.map((d, i) => ({
                name: d.name,
                value: summoned.filter((m) => d.teams.some((t) => t.id === m.team)).length,
                color: JOB_COLORS[i % JOB_COLORS.length],
              })),
              ...(loose.length
                ? [
                    {
                      name: 'בלי מחלקה',
                      value: summoned.filter((m) => loose.includes(m.team)).length,
                      color: 'var(--line-strong)',
                    },
                  ]
                : []),
            ]}
          />
        </div>
        <h2 className={css.head}>דמוגרפיה</h2>
        <div className={css.line}>
          <Graph
            title="מין"
            n={1}
            width="15%"
            size={css.tall}
            first="קבוצה"
            kind="bar"
            rows={sexes}
            colors={['var(--female)', 'var(--male)', 'var(--line-strong)']}
            series={[{ key: 'n', name: 'מספר', color: 'var(--male)' }]}
          />
          <Box title="פילוח רמות" n={5} width="15%" size={css.tall}>
            <ul className={`plain-list ${css.count}`}>
              {[...byLevel(own).reverse().slice(1), byLevel(own).at(-1)!].map((l) => (
                <li key={l.name}>
                  {l.name}
                  <strong className="num">{l.n}</strong>
                </li>
              ))}
              <li>
                סה"כ<strong className="num">{own.length}</strong>
              </li>
            </ul>
          </Box>
          <Graph
            title="גרף סיום"
            n={4}
            width="65%"
            size={css.tall}
            first={byYear ? 'שנה' : 'חודש'}
            kind="line"
            rows={leaving}
            series={[{ key: 'n', name: 'מסיימים', color: 'var(--live)' }]}
            empty="אין תאריכי סיום רשומים."
          />
        </div>
      </>
    );
  };
  return (
    <>
      <PageHeader title="סטטיסטיקות כלליות" subtitle="מספרים בלבד, בלי שמות" />
      <div className={css.page}>
        <Stepper
          className={css.month}
          value={`${month}-01`}
          set={(d) => setDate(d.slice(0, 7) === today().slice(0, 7) ? today() : `${d.slice(0, 7)}-01`)}
          picker="month"
          label="בחירת חודש"
          unit={['חודש קודם', 'חודש הבא']}
          step={go}
        />
        <Ready of={[state]}>{body}</Ready>
      </div>
    </>
  );
});
