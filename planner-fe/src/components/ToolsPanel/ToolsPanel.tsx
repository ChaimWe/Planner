import { EyeInvisibleOutlined, EyeOutlined } from '@ant-design/icons';
import { Checkbox, DatePicker, Switch, TreeSelect } from 'antd';
import { observer } from 'mobx-react';
import { useState } from 'react';
import { BsBoxArrowUpRight } from 'react-icons/bs';
import { useShifts, useTeams } from '../../hooks/useTeams';
import { api } from '../../services/api';
import { notify } from '../../services/notify';
import { dataStore, useApi } from '../../stores/data.store';
import { session } from '../../stores/session.store';
import { ui } from '../../stores/ui.store';
import type { Kind, Team, Vacation } from '../../types/types';
import { shiftVars } from '../../utils/color';
import { DATE_FORMAT, dayjs, fmtTimes, iso, today } from '../../utils/dates';
import { canAssign, canDecideVacation, canEdit, isOverTeams } from '../../utils/permissions';
import { KEY_SHIFTS, byOrder } from '../../utils/roster';
import { MiniCalendar } from '../common/MiniCalendar';
import { Pop } from '../common/Pop';
import { TeamPicker } from '../common/TeamPicker';
import { PeopleList } from '../PeopleList/PeopleList';
import { ShiftFilter } from '../ShiftFilter/ShiftFilter';
import { ShiftsStorage } from '../ShiftsStorage/ShiftsStorage';
import { WorkerStats } from '../WorkerStats/WorkerStats';
import css from './ToolsPanel.module.css';

const NONE =
  /^\/(duty|protected\/(duty|tables|users|config|adminPage|notes)|private\/|training|electron|privacy|cookies|accessibility)/;
export const hasTools = (path: string) => !NONE.test(path);

const TeamSwitches = observer(({ team, users }: { team: Team; users: boolean }) => {
  const [busy, setBusy] = useState(false);
  const save = async (patch: Partial<Team>) => {
    setBusy(true);
    try {
      await api.patch(`/teams/${team.id}`, patch);
      notify.success('ההגדרה נשמרה');
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(false);
      dataStore.invalidate('teams');
    }
  };
  const { active, from } = team.viewLock;
  return (
    <>
      <label className={css.switch} title="כל אחד בצוות יוכל לשבץ מטלות">
        <span>הרשאת שיבוץ מטלות לצוות</span>
        <Switch
          size="small"
          checkedChildren="ON"
          unCheckedChildren="OFF"
          checked={team.allowTaskAssign}
          disabled={busy}
          onChange={(v) => save({ allowTaskAssign: v })}
        />
      </label>
      {users && (
        <label className={css.switch} title="המאזן השבועי יופיע ליד כל שם">
          <span>הצגת המאזן לחברי הצוות</span>
          <Switch
            size="small"
            checkedChildren="ON"
            unCheckedChildren="OFF"
            checked={team.showBalance}
            disabled={busy}
            onChange={(v) => save({ showBalance: v })}
          />
        </label>
      )}
      <Pop
        placement="top"
        content={
          <div className={css.lockCard}>
            <h2>הגדרת חסימה</h2>
            <p>חברי הצוות לא יראו את הלוח מהתאריך שנבחר.</p>
            <span>
              <Switch
                aria-label="נעילת הרשאת צפייה"
                checkedChildren="ON"
                unCheckedChildren="OFF"
                checked={active}
                disabled={busy}
                onChange={(v) => save({ viewLock: { active: v, from: from ?? today() } })}
              />
            </span>
            <label className={css.field}>
              <span>לנעול החל מ-</span>
              <DatePicker
                value={dayjs(from ?? today())}
                allowClear={false}
                format={DATE_FORMAT}
                disabled={busy}
                onChange={(d) => d && save({ viewLock: { active, from: iso(d) } })}
              />
            </label>
          </div>
        }
      >
        <button type="button" className={css.lock} data-tour="display-permission">
          <span>נעילת הרשאת צפייה</span>
          {active ? <EyeInvisibleOutlined aria-label="נעול" /> : <EyeOutlined aria-label="פתוח" />}
        </button>
      </Pop>
    </>
  );
});

/** Which teams the managers' day screen adds up. */
const TeamsPicker = observer(() => {
  const { teams } = useTeams();
  const sections = [...new Set(teams.map((t) => t.section))];
  return (
    <section>
      <label htmlFor="teams-picker">צוותים במסך</label>
      <TreeSelect
        id="teams-picker"
        treeCheckable
        showSearch
        treeNodeFilterProp="title"
        allowClear
        maxTagCount={2}
        placeholder="כל הצוותים"
        value={ui.teamIds}
        showCheckedStrategy={TreeSelect.SHOW_CHILD}
        onChange={(v: string[]) => ui.setTeams(v)}
        className="fill"
        treeData={sections.map((s) => ({
          title: s,
          value: `section-${s}`,
          children: teams.filter((t) => t.section === s).map((t) => ({ title: t.name, value: t.id })),
        }))}
      />
      <div className={css.checks}>
        <Checkbox checked={ui.onlyOperational} onChange={(e) => ui.setOnlyOperational(e.target.checked)}>
          רק {KEY_SHIFTS}
        </Checkbox>
      </div>
    </section>
  );
});

const TEAM_LISTS: [Kind, string, string][] = [
  ['shift', 'משמרות הצוות', 'אין משמרות'],
  ['chore', 'מטלות הצוות', 'אין מטלות'],
  ['absence', 'חופשי הצוות', 'אין חופשים'],
];
/** Beside the table of workers: what the team has, with colour and hours. */
const TeamShifts = observer(({ choresOnly }: { choresOnly: boolean }) => {
  const { team } = useTeams();
  const shifts = useShifts(team ? [team.id] : undefined);
  return (
    <div className={css.lists}>
      {TEAM_LISTS.filter(([k]) => !choresOnly || k === 'chore').map(([k, title, none]) => {
        const list = (shifts.data ?? []).filter((s) => s.kind === k).sort(byOrder);
        return (
          <section key={k} className={css.list}>
            <h2>{title}</h2>
            {list.length ? (
              <ul className="plain-list" tabIndex={0} aria-label={title}>
                {list.map((s) => (
                  <li key={s.id} className={css.shift} style={shiftVars(s.color)} title={s.notes || undefined}>
                    <strong>{s.title}</strong>
                    <span className="num">{fmtTimes(s)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={css.none}>{none}</p>
            )}
          </section>
        );
      })}
    </div>
  );
});

/** For a manager it also says how many requests wait. */
const VacationButton = observer(({ team }: { team?: Team }) => {
  const decides = Boolean(team && canDecideVacation(session.me!));
  const list = useApi<Vacation[]>(decides ? '/vacations' : null, 'vacations');
  const waiting = (list.data ?? []).filter((v) => v.status === 'pending' && v.person !== session.me!.id).length;
  return (
    <button
      type="button"
      className={css.vacation}
      onClick={() => ui.open({ name: 'vacations' })}
      data-tour="vacation-button"
    >
      ניהול חופשות
      {waiting > 0 && (
        <span className={css.count} title={`${waiting} בקשות ממתינות`}>
          {waiting}
          <span className="sr-only"> בקשות ממתינות</span>
        </span>
      )}
      <BsBoxArrowUpRight aria-hidden="true" />
    </button>
  );
});

export const ToolsPanel = observer(({ path }: { path: string }) => {
  const me = session.me!;
  const { team } = useTeams();
  const board = path.match(/\/(shifts|chores|absence|shibutzByUsers)$/)?.[1];
  const dayScreen = /^\/(protected\/mainpage)?$/.test(path) && isOverTeams(me) && ui.homeView === 'teams';
  const sign = <p className={css.signature}>צוות פיתוח</p>;
  if (dayScreen)
    return (
      <div className={css.stack}>
        <MiniCalendar />
        <TeamsPicker />
        <VacationButton team={team} />
        {sign}
      </div>
    );
  const users = board === 'shibutzByUsers';
  // Whoever may not put anyone on this board gets nothing here to pick up.
  const kind = board === 'chores' ? 'chore' : board === 'absence' ? 'absence' : 'shift';
  const assigns = board !== undefined && canAssign(me, kind, team);
  // A worker's home page has the sidebar of the original: no list of people, and the four cards under the filter.
  const worker = path === '/' && me.role === 'readonly';
  return (
    <div className={css.stack}>
      <TeamPicker />
      <MiniCalendar />
      {assigns && !users && <ShiftsStorage kind={kind} />}
      {!board && !path.includes('excel') && !path.includes('statistics') && <ShiftFilter />}
      {worker && <WorkerStats />}
      {!users && !worker && (
        <div className={css.grow}>
          <PeopleList mode={path.includes('excel') || (board && !assigns) ? 'list' : board ? 'assign' : 'filter'} />
        </div>
      )}
      {users && <TeamShifts choresOnly={path.startsWith('/taskAssigner')} />}
      {board
        ? canEdit(me) && team && <TeamSwitches key={team.id} team={team} users={users} />
        : /^\/(protected\/mainpage)?$/.test(path) && <VacationButton team={team} />}
      {sign}
    </div>
  );
});
