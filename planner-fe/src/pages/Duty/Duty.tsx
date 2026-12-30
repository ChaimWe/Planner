import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  DownloadOutlined,
  PhoneOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import { Button, Radio, Select } from 'antd';
import { Pop } from '../../components/common/Pop';
import { observer } from 'mobx-react';
import { useEffect, useState } from 'react';
import { Empty } from '../../components/common/Empty';
import { PageHeader } from '../../components/common/PageHeader';
import { goToday } from '../../components/common/RangeNav';
import { Ready } from '../../components/common/Ready';
import { api, withQuery } from '../../services/api';
import { dutyTable } from '../../services/excel';
import { notify } from '../../services/notify';
import { notifyUndo } from '../../services/undo';
import { dataStore, useApi } from '../../stores/data.store';
import { ui } from '../../stores/ui.store';
import type { Duty as DutyData, PersonLite } from '../../types/types';
import { shiftVars } from '../../utils/color';
import {
  WEEKDAYS,
  addDays,
  daysFrom,
  dayjs,
  fmtShort,
  specialDate,
  today,
  weekStart,
  weekdayOf,
} from '../../utils/dates';
import css from './Duty.module.css';

type DutyShift = DutyData['shifts'][0];
interface Pick {
  username: string;
  name: string;
}
/** The colour of every kind of team, as in the original. */
const TYPES: Record<string, string> = {
  web: '#ffe699',
  'סוג 1': '#bfbfbf',
  'סוג 2': '#ccccff',
  'סוג 3': '#99ccff',
  'סוג 4': '#ccff99',
  'סוג 5': '#ff9999',
  'סוג 6': '#f8cbad',
  'סוג 7': '#ddebf7',
};
const isLeadChoice = (s: DutyShift) => s.system === 'contactLead' || s.system === 'nightLead';

const Editor = ({
  shift,
  date,
  duty,
  close,
}: {
  shift: DutyShift;
  date: string;
  duty: DutyData;
  close: () => void;
}) => {
  const now = duty.duties.find((d) => d.shift === shift.id && d.date === date);
  const before: Pick[] = (now?.people ?? []).flatMap((id) => {
    const p = duty.people.find((x) => x.id === id);
    return p ? [{ username: p.username, name: p.name }] : [];
  });
  const [people, setPeople] = useState(before);
  const [found, setFound] = useState<Pick[] | null>(null);
  const lead = isLeadChoice(shift);
  useEffect(() => {
    if (!lead)
      api.get<Pick[]>(withQuery('/duty/candidates', { shift: shift.id })).then(setFound, (e) => {
        notify.error(e);
        setFound([]);
      });
  }, [shift.id, lead]);
  const save = async (body: { people?: Pick[]; department?: string | null }, undo = true) => {
    try {
      await api.put('/duty', { shift: shift.id, date, people: [], department: null, ...body });
      if (undo)
        notifyUndo('השיבוץ נשמר', () => {
          void save(lead ? { department: now?.department ?? null } : { people: before }, false);
        });
      close();
    } catch (e) {
      notify.error(e);
    } finally {
      dataStore.invalidate('assignments');
    }
  };
  if (lead)
    return (
      <div className={css.pop}>
        <p>מחלקה אחראית</p>
        <Radio.Group
          optionType="button"
          aria-label="מחלקה אחראית"
          value={now?.department ?? null}
          onChange={(e) => save({ department: e.target.value })}
          options={[{ value: null, label: 'ללא' }, ...duty.departments.map((d) => ({ value: d.id, label: d.name }))]}
        />
        <div className={css.buttons}>
          <Button onClick={close}>בטל</Button>
        </div>
      </div>
    );
  const options = [...(found ?? []), ...people.filter((p) => !found?.some((x) => x.username === p.username))];
  return (
    <div className={css.pop}>
      <label htmlFor="duty-people">משתמשים</label>
      <Select
        id="duty-people"
        mode="multiple"
        autoFocus
        showSearch
        optionFilterProp="label"
        loading={!found}
        placeholder="חיפוש לפי שם"
        notFoundContent={found ? 'לא נמצא אף אחד' : 'טוען...'}
        value={people.map((p) => p.username)}
        onChange={(v: string[]) => setPeople(v.flatMap((u) => options.find((o) => o.username === u) ?? []))}
        options={options.map((o) => ({ value: o.username, label: o.name }))}
      />
      <div className={css.buttons}>
        <Button type="primary" onClick={() => save({ people })}>
          שמור
        </Button>
        <Button onClick={close}>בטל</Button>
      </div>
    </div>
  );
};
const Phones = ({ people }: { people: PersonLite[] }) => (
  <ul className="plain-list">
    {people.map((p) => (
      <li key={p.id}>
        {p.name}
        {p.phone ? (
          <>
            {' '}
            <a href={`tel:${p.phone}`} dir="ltr">
              <PhoneOutlined aria-hidden="true" /> {p.phone}
            </a>
          </>
        ) : (
          <span className={css.muted}> אין מספר טלפון</span>
        )}
      </li>
    ))}
  </ul>
);

/** The duties of the main section: one week, the shared duties on top and every team's night duty below. */
export const Duty = observer(() => {
  const from = weekStart(ui.date);
  const days = daysFrom(from, 7);
  const state = useApi<DutyData>(
    withQuery('/duty', { from, to: days[6] }),
    'assignments',
    'shifts',
    'departments',
    'teams',
  );
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const file = async () => {
    setBusy(true);
    try {
      await dutyTable(state.data!, days);
      notify.success('הקובץ ירד למחשב');
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(false);
    }
  };
  const body = () => {
    const duty = state.data!;
    const who = (ids: string[]) => ids.flatMap((id) => duty.people.find((p) => p.id === id) ?? []);
    if (!duty.shifts.length && !duty.departments.length)
      return (
        <Empty
          icon={<SafetyCertificateOutlined aria-hidden="true" />}
          title="אין עדיין תורנויות"
          text="אדמין מגדיר תורנויות ומחלקות בדף ניהול המערכת."
        />
      );
    return (
      <div className={css.scroll} tabIndex={0} role="region" aria-label="טבלת תורנים">
        <table className={css.table}>
          <thead>
            <tr>
              <th scope="col">
                <div className={css.range} role="group" aria-label="מעבר בין תאריכים">
                  <Button
                    type="text"
                    icon={<ArrowRightOutlined aria-hidden="true" />}
                    aria-label="שבוע קודם"
                    onClick={() => ui.setDate(addDays(ui.date, -7))}
                  />
                  <button type="button" className="num" title="חזרה להיום" aria-live="polite" onClick={goToday}>
                    {fmtShort(from)} - {fmtShort(days[6])}
                  </button>
                  <Button
                    type="text"
                    icon={<ArrowLeftOutlined aria-hidden="true" />}
                    aria-label="שבוע הבא"
                    onClick={() => ui.setDate(addDays(ui.date, 7))}
                  />
                </div>
              </th>
              {days.map((d) => (
                <th
                  key={d}
                  scope="col"
                  aria-current={d === today() ? 'date' : undefined}
                  title={specialDate(d) || undefined}
                >
                  <div className={css.day}>
                    <span className="num">{dayjs(d).format('D/M/YY')}</span>
                    <strong>{WEEKDAYS[weekdayOf(d)]}</strong>
                  </div>
                  {specialDate(d) && <span className="sr-only">{specialDate(d)}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {duty.shifts.map((s) => (
              <tr key={s.id}>
                <th scope="row" className={css.shift} style={shiftVars(s.color)}>
                  {s.title}/ <small className="num">{s.fullDay ? 'יום מלא' : `${s.startTime} - ${s.endTime}`}</small>
                </th>
                {days.map((d) => {
                  const x = duty.duties.find((y) => y.shift === s.id && y.date === d);
                  const key = `${s.id}|${d}`;
                  const list = who(x?.people ?? []);
                  const dep = duty.departments.find((y) => y.id === x?.department);
                  const text = dep?.name ?? list.map((p) => p.name).join(', ');
                  const names = dep ? (
                    dep.name
                  ) : list.length ? (
                    list.map((p) => <span key={p.id}>{p.name}</span>)
                  ) : (
                    <span className="sr-only">לא משובץ</span>
                  );
                  return (
                    <td
                      key={d}
                      className={
                        dep
                          ? css.colored
                          : s.system === 'dutyMorning' || s.system === 'dutyEvening'
                            ? css.lead
                            : undefined
                      }
                      style={dep && shiftVars(dep.color)}
                    >
                      {s.mayEdit ? (
                        <Pop
                          open={open === key}
                          onOpenChange={(v) => setOpen(v ? key : null)}
                          placement="right"
                          color="var(--popup, #2b2f3e)"
                          styles={{ body: { borderRadius: 20 } }}
                          content={
                            open === key ? <Editor shift={s} date={d} duty={duty} close={() => setOpen(null)} /> : null
                          }
                        >
                          <button
                            type="button"
                            className={css.cell}
                            aria-label={`${s.title}, ${fmtShort(d)}: ${text || 'לא משובץ'}. עריכה`}
                          >
                            {names}
                          </button>
                        </Pop>
                      ) : list.length ? (
                        <Pop content={<Phones people={list} />}>
                          <button type="button" className={css.cell}>
                            {names}
                          </button>
                        </Pop>
                      ) : (
                        <span className={css.cell}>{names}</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          {[
            ...duty.departments,
            ...(duty.others.length ? [{ id: 'others', name: 'תורנות לילה', teams: duty.others }] : []),
          ].map((dep) => (
            <tbody key={dep.id}>
              <tr>
                <th colSpan={8} scope="colgroup" className={css.department}>
                  {dep.name}
                </th>
              </tr>
              {dep.teams.map((t) => (
                <tr key={t.id}>
                  <th scope="row">
                    <div
                      className={css.team}
                      style={TYPES[t.type] ? ({ '--type': TYPES[t.type] } as React.CSSProperties) : undefined}
                    >
                      <span>{t.name}</span>
                      <span>{t.type}</span>
                    </div>
                  </th>
                  {days.map((d) => {
                    const list = who(t.night.find((n) => n.date === d)?.people ?? []);
                    return (
                      <td key={d}>
                        {list.length ? (
                          <Pop title={`${t.name}, ${fmtShort(d)}`} content={<Phones people={list} />}>
                            <button type="button" className={css.cell}>
                              {list.map((p) => (
                                <span key={p.id}>{p.name}</span>
                              ))}
                            </button>
                          </Pop>
                        ) : (
                          <span className={css.cell}>
                            <span className="sr-only">לא משובץ</span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    );
  };
  return (
    <>
      <PageHeader title="טבלת תורנים" />
      <div className={css.page}>
        <div className={css.toolbar}>
          <Button
            type="primary"
            icon={<DownloadOutlined aria-hidden="true" />}
            loading={busy}
            disabled={!state.data}
            onClick={file}
          >
            הורדה לאקסל
          </Button>
        </div>
        <Ready of={[state]}>{body}</Ready>
      </div>
    </>
  );
});
