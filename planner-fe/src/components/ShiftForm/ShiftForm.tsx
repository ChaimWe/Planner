import { CalendarFilled, CalendarOutlined, EditOutlined } from '@ant-design/icons';
import { Button, Checkbox, Input, InputNumber, Modal, Select, TimePicker, Tooltip } from 'antd';
import { observer } from 'mobx-react';
import { useEffect, useRef, useState } from 'react';
import { useTeams } from '../../hooks/useTeams';
import { api } from '../../services/api';
import { ApiError, errorText } from '../../services/errors';
import { notify } from '../../services/notify';
import { dataStore } from '../../stores/data.store';
import type { Kind, Scope, Shift, SystemCode } from '../../types/types';
import { shiftVars } from '../../utils/color';
import { WEEKDAYS, WEEKDAYS_SHORT, dayjs } from '../../utils/dates';
import { KEY_SHIFT, KIND_ONE } from '../../utils/roster';
import { ColorField } from './ColorField';
import css from './ShiftForm.module.css';
import { pickOnEnter } from '../../utils/forms';

export interface NewShift {
  kind: Kind;
  scope: Scope;
  optional?: boolean;
  teams: string[];
  section?: string;
}
export const DUTY_TYPES: { value: SystemCode; label: string }[] = [
  { value: 'dutyMorning', label: 'תורן בוקר' },
  { value: 'dutyEvening', label: 'תורן ערב' },
  { value: 'dutyNight', label: 'תורן לילה' },
  { value: 'dutyGeneral', label: 'תורן כללי' },
  { value: 'dutyField', label: 'תורן שטח' },
  { value: 'contactLead', label: 'מחלקה אחראית: איש קשר' },
  { value: 'nightLead', label: 'מחלקה אחראית: לילה' },
];
const count = ({ count: n, maxLength }: { count: number; maxLength?: number }) => `${maxLength} / ${n}`;
/** One form for a new shift, chore or absence, and for changing one: a card with the colour of the shift. `inline` puts it in the grid in place of the card, otherwise it opens in a window. */
export const ShiftForm = observer(
  ({
    shift,
    preset,
    close,
    inline = false,
    order,
  }: {
    shift?: Shift;
    preset?: NewShift;
    close: () => void;
    inline?: boolean;
    order?: number;
  }) => {
    const { teams } = useTeams();
    const kind = shift?.kind ?? preset!.kind;
    const scope = shift?.scope ?? preset!.scope;
    const locked = Boolean(shift?.locked);
    const optional = shift?.optional ?? Boolean(preset?.optional);
    const [f, setF] = useState(() => ({
      title: shift?.title ?? '',
      notes: shift?.notes ?? '',
      color: shift?.color ?? '#26bfbf',
      startTime: shift?.startTime ?? '08:00',
      endTime: shift?.endTime ?? '16:00',
      fullDay: shift?.fullDay ?? kind === 'absence',
      weekdays: shift?.weekdays ?? [0, 1, 2, 3, 4],
      operational: shift?.operational ?? false,
      staffing: shift?.staffing ?? (kind === 'shift' ? 1 : 0),
      teams: shift?.teams ?? preset!.teams,
      system: shift?.system ?? (null as SystemCode | null),
    }));
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const set = (patch: Partial<typeof f>) => {
      setF((x) => ({ ...x, ...patch }));
      setErrors((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !(k in patch))));
    };
    const card = useRef<HTMLElement>(null);
    useEffect(() => {
      if (!inline) return;
      card.current?.scrollIntoView({ block: 'nearest' });
      document.getElementById('shift-title')?.focus({ preventScroll: true });
    }, [inline]);
    const needsDays = kind === 'shift' && !optional && scope !== 'section';
    const what = KIND_ONE[kind];
    const check = () => {
      const e: Record<string, string> = {};
      if (!f.title.trim()) e.title = 'חובה לכתוב שם';
      if (needsDays && !f.weekdays.length) e.weekdays = 'בחרו לפחות יום אחד';
      if (scope === 'department' && !f.teams.length) e.teams = 'בחרו לפחות צוות אחד';
      setErrors(e);
      if (Object.keys(e).length) document.getElementById(`shift-${Object.keys(e)[0]}`)?.focus();
      return !Object.keys(e).length;
    };
    const save = async () => {
      if (!check()) return;
      setBusy(true);
      try {
        const { system, teams: own, ...rest } = f;
        const body = { ...rest, title: f.title.trim(), notes: f.notes.trim(), weekdays: needsDays ? f.weekdays : [] };
        if (shift)
          await api.patch(
            `/shifts/${shift.id}`,
            locked
              ? { color: f.color, operational: f.operational }
              : scope === 'department'
                ? { ...body, teams: own }
                : body,
          );
        else
          await api.post('/shifts', {
            ...body,
            kind,
            scope,
            optional,
            teams: scope === 'section' ? [] : own,
            ...(scope === 'section' ? { section: preset!.section, system } : {}),
          });
        dataStore.invalidate('shifts');
        notify.success(shift ? 'השינויים נשמרו' : `${f.title.trim()} נוספה`);
        close();
      } catch (e) {
        if (e instanceof ApiError && e.code === 'ALREADY_EXISTS') setErrors({ title: 'כבר יש פריט בשם הזה' });
        else setErrors({ all: errorText(e) });
        setBusy(false);
      }
    };
    const time = (key: 'startTime' | 'endTime', label: string) => (
      <TimePicker
        id={`shift-${key}`}
        aria-label={label}
        className={css.timeInput}
        format="HH:mm"
        minuteStep={5}
        needConfirm={false}
        allowClear={false}
        disabled={f.fullDay || locked}
        value={dayjs(`2026-01-01 ${f.fullDay ? (key === 'startTime' ? '00:00' : '23:59') : f[key]}`)}
        onChange={(d) => d && set({ [key]: d.format('HH:mm') })}
      />
    );
    const type = scope === 'section' ? 'אזור' : scope === 'department' ? 'מחלקתית' : optional ? 'אופציונלית' : 'קבועה';
    const heading = shift
      ? `עריכת ${what}`
      : kind === 'absence'
        ? 'סוג חופשה חדש'
        : `${what} ${optional ? 'אופציונלית ' : ''}חדשה`;
    const form = (
      <form
        ref={card as React.Ref<HTMLFormElement>}
        data-tour={inline && !shift ? 'config-new-shift-form' : undefined}
        aria-label={shift ? `עריכת ${shift.title}` : heading}
        className={`${css.card} ${css.edit}`}
        style={shiftVars(f.color)}
        onKeyDown={(e) => {
          pickOnEnter(e);
          if (inline && e.key === 'Escape' && !(e.target as HTMLElement).closest('.ant-picker, .ant-select')) close();
        }}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <header className={css.editHead}>
          <EditOutlined aria-hidden="true" />
          <div>
            <h2>{heading}</h2>
            <span>{f.title.trim() || 'ללא שם'}</span>
          </div>
          {order && (
            <strong className="num" aria-label={`מקום ${order}`}>
              #{order}
            </strong>
          )}
        </header>
        <div className={css.editBody} data-tour="config-shift-edit-body">
          {kind === 'shift' && (
            <p className={css.type}>
              <span>סוג המשמרת:</span>
              <strong>{type}</strong>
            </p>
          )}
          {locked && (
            <p className={css.muted}>
              זה פריט קבוע של המערכת. אפשר לשנות בו רק צבע{kind === 'shift' && ` ואם זו ${KEY_SHIFT}`}.
            </p>
          )}
          <div className={css.field}>
            <div className={css.line}>
              <ColorField
                kind={kind}
                locked={locked}
                value={f.color}
                label="בחירת צבע"
                onChange={(color) => set({ color })}
              />
              <Input
                id="shift-title"
                aria-label="שם"
                placeholder={`שם ${what}`}
                value={f.title}
                maxLength={25}
                showCount={{ formatter: count }}
                disabled={locked}
                status={errors.title ? 'error' : undefined}
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? 'shift-title-error' : undefined}
                onChange={(e) => set({ title: e.target.value })}
              />
            </div>
            {errors.title && (
              <span id="shift-title-error" className={css.error}>
                {errors.title}
              </span>
            )}
          </div>
          {scope === 'section' && !shift && (
            <div className={css.field}>
              <label htmlFor="shift-system">סוג התורנות</label>
              <Select
                id="shift-system"
                allowClear
                placeholder="ללא סוג מיוחד"
                value={f.system}
                onChange={(system) => set({ system: system ?? null })}
                options={DUTY_TYPES}
              />
            </div>
          )}
          <div className={css.times}>
            <div className={css.field}>
              <span className={css.small}>שעות</span>
              <div className={css.line}>
                {time('startTime', 'שעת התחלה')}
                {time('endTime', 'שעת סיום')}
                <Tooltip title="יום מלא">
                  <button
                    type="button"
                    className={css.fullDay}
                    disabled={locked}
                    aria-pressed={f.fullDay}
                    aria-label="יום מלא"
                    onClick={() => set({ fullDay: !f.fullDay })}
                  >
                    {f.fullDay ? <CalendarFilled aria-hidden="true" /> : <CalendarOutlined aria-hidden="true" />}
                  </button>
                </Tooltip>
              </div>
            </div>
            {kind === 'shift' && (
              <div className={`${css.field} ${css.staff}`}>
                <label className={css.small} htmlFor="shift-staffing">
                  כוח אדם מינימלי
                </label>
                <InputNumber
                  id="shift-staffing"
                  min={0}
                  max={30}
                  precision={0}
                  disabled={locked}
                  value={f.staffing}
                  onChange={(v) => set({ staffing: v ?? 0 })}
                />
              </div>
            )}
          </div>
          {!f.fullDay && f.endTime <= f.startTime && (
            <p className={css.muted}>המשמרת תסתיים ביום שאחרי, ב-{f.endTime}.</p>
          )}
          {needsDays && (
            <div className={css.field}>
              <div className={css.dayPick} role="group" aria-label="באילו ימים">
                {WEEKDAYS.map((d, i) => (
                  <button
                    key={d}
                    id={i ? undefined : 'shift-weekdays'}
                    type="button"
                    disabled={locked}
                    aria-label={`יום ${d}`}
                    aria-pressed={f.weekdays.includes(i)}
                    onClick={() => {
                      set({
                        weekdays: f.weekdays.includes(i)
                          ? f.weekdays.filter((x) => x !== i)
                          : [...f.weekdays, i].sort(),
                      });
                      setErrors((x) => ({ ...x, weekdays: '' }));
                    }}
                  >
                    {WEEKDAYS_SHORT[i]}
                  </button>
                ))}
              </div>
              {errors.weekdays && <span className={css.error}>{errors.weekdays}</span>}
            </div>
          )}
          {scope === 'department' && (
            <div className={css.field}>
              <label className={css.small} htmlFor="shift-teams">
                צוותים משתתפים
              </label>
              <Select
                id="shift-teams"
                mode="multiple"
                optionFilterProp="label"
                value={f.teams}
                status={errors.teams ? 'error' : undefined}
                onChange={(v) => set({ teams: v })}
                options={teams.map((t) => ({ value: t.id, label: t.name }))}
              />
              {errors.teams && <span className={css.error}>{errors.teams}</span>}
            </div>
          )}
          <Input
            id="shift-notes"
            aria-label="הערות (לא חובה)"
            placeholder="הערות"
            value={f.notes}
            maxLength={30}
            showCount={{ formatter: count }}
            disabled={locked}
            onChange={(e) => set({ notes: e.target.value })}
          />
          {kind === 'shift' && (
            <Checkbox checked={f.operational} onChange={(e) => set({ operational: e.target.checked })}>
              {KEY_SHIFT} (מופיעה ראשונה, עם כוכב)
            </Checkbox>
          )}
          {errors.all && (
            <p role="alert" className={css.error}>
              {errors.all}
            </p>
          )}
        </div>
        <footer className={css.editFoot}>
          <button type="submit" className={css.save} disabled={busy} data-tour="config-shift-save">
            {shift ? 'שמירת השינויים' : `הוספת ${what}`}
          </button>
          <Button onClick={close}>ביטול</Button>
        </footer>
      </form>
    );
    return inline ? (
      form
    ) : (
      <Modal
        open
        title={<span className="sr-only">{shift ? `עריכת ${shift.title}` : heading}</span>}
        width={440}
        onCancel={close}
        maskClosable={false}
        footer={null}
        className="bare"
      >
        {form}
      </Modal>
    );
  },
);
