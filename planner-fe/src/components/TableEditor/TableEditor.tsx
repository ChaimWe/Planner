import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Checkbox, Input, Modal, Select, Steps } from 'antd';
import { observer } from 'mobx-react';
import { useState } from 'react';
import { useShifts, useTeams } from '../../hooks/useTeams';
import { api } from '../../services/api';
import { errorText } from '../../services/errors';
import { notify } from '../../services/notify';
import { dataStore } from '../../stores/data.store';
import type { Shift, TableView, Team } from '../../types/types';
import { byOrder } from '../../utils/roster';
import { ShiftChip } from '../common/ShiftChip';
import css from './TableEditor.module.css';

export const teamNames = (s: Shift, teams: Team[]) =>
  s.teams
    .map((id) => teams.find((t) => t.id === id)?.name)
    .filter(Boolean)
    .join(', ');
type Groups = { name: string; shifts: string[] }[];
/** Step one: what is in the table. Step two (grid only): groups and order. */
export const TableEditor = observer(
  ({ view, table, close }: { view: 'screen' | 'grid'; table?: TableView; close: (saved?: TableView) => void }) => {
    const { teams } = useTeams();
    const [step, setStep] = useState(0);
    const [name, setName] = useState(table?.name ?? '');
    const [own, setOwn] = useState<string[]>(table?.teams ?? []);
    const [picked, setPicked] = useState<string[]>(table?.groups.flatMap((g) => g.shifts) ?? []);
    const [groups, setGroups] = useState<Groups>(table?.groups ?? []);
    const [errors, setErrors] = useState<{ name?: string; teams?: string; shifts?: string; groups?: string }>({});
    const [busy, setBusy] = useState(false);
    const shifts = useShifts(own.length ? own : undefined);
    const list = (shifts.data ?? [])
      .filter((s) => s.kind === 'shift' && s.teams.some((t) => own.includes(t)))
      .sort(byOrder);
    const byId = new Map(list.map((s) => [s.id, s]));
    const used = picked.filter((id) => byId.has(id) || shifts.loading);
    const grid = view === 'grid';
    const it = grid ? 'הטבלה' : 'הלוח';
    const next = () => {
      const e = {
        name: name.trim() ? '' : `חסר שם ${grid ? 'לטבלה' : 'ללוח'}`,
        teams: own.length ? '' : 'צריך לבחור לפחות צוות אחד',
        shifts: grid && own.length && !used.length ? 'צריך לבחור לפחות משמרת אחת' : '',
      };
      setErrors(e);
      if (e.name) document.getElementById('table-name')?.focus();
      if (e.name || e.teams || e.shifts) return;
      if (!grid) {
        void save(used.length ? [{ name: name.trim(), shifts: used }] : []);
        return;
      }
      setGroups((g) => {
        const kept = g
          .map((x) => ({ ...x, shifts: x.shifts.filter((s) => used.includes(s)) }))
          .filter((x) => x.shifts.length || x.name);
        return kept.length ? kept : [{ name: '', shifts: used }];
      });
      setStep(1);
    };
    const free = used.filter((id) => !groups.some((g) => g.shifts.includes(id)));
    const save = async (g: Groups) => {
      setBusy(true);
      try {
        const body = { name: name.trim(), view, teams: own, groups: g };
        const saved = table
          ? await api.put<TableView>(`/tables/${table.id}`, body)
          : await api.post<TableView>('/tables', body);
        dataStore.invalidate('tables');
        notify.success(grid ? (table ? 'הטבלה עודכנה' : 'הטבלה נוצרה') : table ? 'הלוח עודכן' : 'הלוח נוצר');
        close(saved);
      } catch (e) {
        notify.error(errorText(e));
        setBusy(false);
      }
    };
    const finish = () => {
      const g = groups.filter((x) => x.shifts.length);
      if (free.length) {
        setErrors({ groups: `נשארו ${free.length} משמרות בלי קבוצה` });
        return;
      }
      if (g.some((x) => !x.name.trim())) {
        setErrors({ groups: 'צריך לתת שם לכל קבוצה' });
        document.getElementById(`group-${groups.findIndex((x) => x.shifts.length && !x.name.trim())}`)?.focus();
        return;
      }
      void save(g.map((x) => ({ ...x, name: x.name.trim() })));
    };
    const swap = (gi: number, from: number, to: number) =>
      setGroups((all) =>
        all.map((g, i) => {
          if (i !== gi) return g;
          const s = [...g.shifts];
          [s[from], s[to]] = [s[to], s[from]];
          return { ...g, shifts: s };
        }),
      );
    const setGroup = (gi: number, p: Partial<Groups[0]>) => {
      setErrors({});
      setGroups((all) => all.map((g, i) => (i === gi ? { ...g, ...p } : g)));
    };
    const label = (id: string) => {
      const s = byId.get(id)!;
      return s ? `${s.title} / ${teamNames(s, teams)}` : '';
    };
    return (
      <Modal
        open
        width={620}
        title={table ? `עדכון ${table.name}` : grid ? 'יצירת טבלה' : 'לוח משולב חדש'}
        maskClosable={false}
        onCancel={() => close()}
        footer={
          step === 0
            ? [
                <Button key="c" onClick={() => close()}>
                  ביטול
                </Button>,
                <Button key="n" type="primary" loading={busy} onClick={next}>
                  {grid ? 'לסידור המשמרות' : table ? `שמירת ${it}` : `יצירת ${it}`}
                </Button>,
              ]
            : [
                <Button key="b" onClick={() => setStep(0)}>
                  חזרה
                </Button>,
                <Button key="s" type="primary" loading={busy} onClick={finish}>
                  {table ? `שמירת ${it}` : `יצירת ${it}`}
                </Button>,
              ]
        }
      >
        {grid && <Steps size="small" current={step} items={[{ title: 'צוותים ומשמרות' }, { title: 'קיבוץ וסדר' }]} />}
        {step === 0 ? (
          <div className={css.form}>
            <div className={css.field}>
              <label htmlFor="table-name">שם {it}</label>
              <Input
                id="table-name"
                value={name}
                maxLength={40}
                status={errors.name ? 'error' : undefined}
                onChange={(e) => {
                  setName(e.target.value);
                  setErrors({ ...errors, name: '' });
                }}
              />
              {errors.name && <span className={css.error}>{errors.name}</span>}
            </div>
            <div className={css.field}>
              <label htmlFor="table-teams">צוותים</label>
              <Select
                id="table-teams"
                mode="multiple"
                optionFilterProp="label"
                placeholder="בחירת צוותים"
                value={own}
                status={errors.teams ? 'error' : undefined}
                onChange={(v) => {
                  setOwn(v);
                  setErrors({ ...errors, teams: '' });
                }}
                options={teams.map((t) => ({ value: t.id, label: t.name }))}
              />
              {errors.teams && <span className={css.error}>{errors.teams}</span>}
            </div>
            {own.length > 0 && (
              <div className={css.field}>
                <span>משמרות{!grid && ' (בלי סימון: כל המשמרות של הצוותים, גם כאלה שיתווספו)'}</span>
                <div className={css.pool}>
                  {own.map((id) => {
                    const mine = list.filter((s) => s.teams.find((t) => own.includes(t)) === id);
                    const team = teams.find((t) => t.id === id);
                    const every = mine.length > 0 && mine.every((s) => picked.includes(s.id));
                    return (
                      <section key={id}>
                        <h3>
                          <Checkbox
                            disabled={!mine.length}
                            checked={every}
                            indeterminate={!every && mine.some((s) => picked.includes(s.id))}
                            onChange={() =>
                              setPicked((p) =>
                                every
                                  ? p.filter((x) => !mine.some((s) => s.id === x))
                                  : [...new Set([...p, ...mine.map((s) => s.id)])],
                              )
                            }
                          >
                            {team?.name}
                          </Checkbox>
                        </h3>
                        {mine.length ? (
                          <div className={css.checks}>
                            {mine.map((s) => (
                              <Checkbox
                                key={s.id}
                                checked={picked.includes(s.id)}
                                onChange={() => {
                                  setErrors({ ...errors, shifts: '' });
                                  setPicked((p) => (p.includes(s.id) ? p.filter((x) => x !== s.id) : [...p, s.id]));
                                }}
                              >
                                <ShiftChip shift={s} />
                              </Checkbox>
                            ))}
                          </div>
                        ) : (
                          <p className={css.muted}>{shifts.loading ? 'טוען...' : 'אין לצוות הזה משמרות.'}</p>
                        )}
                      </section>
                    );
                  })}
                </div>
                {errors.shifts && <span className={css.error}>{errors.shifts}</span>}
              </div>
            )}
          </div>
        ) : (
          <div className={css.form}>
            <p className={css.muted}>קיבוץ משמרות וסדר הופעה בטבלה. כל משמרת צריכה להיות בקבוצה אחת.</p>
            {groups.map((g, gi) => (
              <section key={gi} className={css.group} aria-label={`קבוצה ${gi + 1}`}>
                <div className={css.groupHead}>
                  <div className={css.field}>
                    <label htmlFor={`group-${gi}`}>שם הקבוצה</label>
                    <Input
                      id={`group-${gi}`}
                      value={g.name}
                      maxLength={40}
                      onChange={(e) => setGroup(gi, { name: e.target.value })}
                    />
                  </div>
                  <Button
                    icon={<ArrowUpOutlined aria-hidden="true" />}
                    disabled={!gi}
                    aria-label={`הזזת קבוצה ${gi + 1} למעלה`}
                    onClick={() =>
                      setGroups((a) => {
                        const b = [...a];
                        [b[gi - 1], b[gi]] = [b[gi], b[gi - 1]];
                        return b;
                      })
                    }
                  />
                  <Button
                    icon={<DeleteOutlined aria-hidden="true" />}
                    aria-label={`מחיקת קבוצה ${gi + 1}`}
                    onClick={() => setGroups((a) => a.filter((_, i) => i !== gi))}
                  />
                </div>
                {g.shifts.map((id, i) => (
                  <div key={id} className={css.item}>
                    <span>{label(id)}</span>
                    <Button
                      type="text"
                      icon={<ArrowUpOutlined aria-hidden="true" />}
                      disabled={!i}
                      aria-label={`הזזת ${label(id)} למעלה`}
                      onClick={() => swap(gi, i, i - 1)}
                    />
                    <Button
                      type="text"
                      icon={<ArrowDownOutlined aria-hidden="true" />}
                      disabled={i === g.shifts.length - 1}
                      aria-label={`הזזת ${label(id)} למטה`}
                      onClick={() => swap(gi, i, i + 1)}
                    />
                    <Button
                      type="text"
                      icon={<DeleteOutlined aria-hidden="true" />}
                      aria-label={`הוצאת ${label(id)} מהקבוצה`}
                      onClick={() => setGroup(gi, { shifts: g.shifts.filter((x) => x !== id) })}
                    />
                  </div>
                ))}
                {free.length > 0 && (
                  <Select
                    mode="multiple"
                    optionFilterProp="label"
                    placeholder={`הוספת משמרות (${free.length} בלי קבוצה)`}
                    aria-label={`הוספת משמרות לקבוצה ${gi + 1}`}
                    value={[]}
                    onSelect={(v: string) => setGroup(gi, { shifts: [...g.shifts, v] })}
                    options={free.map((id) => ({ value: id, label: label(id) }))}
                  />
                )}
              </section>
            ))}
            <div>
              <Button
                icon={<PlusOutlined aria-hidden="true" />}
                onClick={() => setGroups((a) => [...a, { name: '', shifts: [] }])}
              >
                הוספת קבוצה
              </Button>
            </div>
            {errors.groups && (
              <p role="alert" className={css.error}>
                {errors.groups}
              </p>
            )}
          </div>
        )}
      </Modal>
    );
  },
);
export const deleteTable = async (t: TableView) => {
  try {
    await api.del(`/tables/${t.id}`);
    return true;
  } catch (e) {
    notify.error(e);
    return false;
  } finally {
    dataStore.invalidate('tables');
  }
};
/** Deleting a table touches only the table; undo writes it again. */
export const restoreTable = ({ name, view, teams, groups }: TableView) =>
  api
    .post<TableView>('/tables', { name, view, teams, groups })
    .then(() => dataStore.invalidate('tables'), notify.error);
