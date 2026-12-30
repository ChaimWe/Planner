import { Checkbox, Input } from 'antd';
import { observer } from 'mobx-react';
import { useState } from 'react';
import { useMembers, useRoster, useTeams } from '../../hooks/useTeams';
import { ui } from '../../stores/ui.store';
import type { Member } from '../../types/types';
import { addDays, weekStart } from '../../utils/dates';
import { byImportance, isAvailable } from '../../utils/roster';
import { Avatar } from '../common/Avatar';
import { Ready } from '../common/Ready';
import { Skeleton } from '../common/Skeleton';
import { Pickable } from '../RosterDnd/RosterDnd';
import css from './PeopleList.module.css';

/** The team's people. In the calendar they filter the view; on the board they are picked up and put on shifts. */
export const PeopleList = observer(({ mode }: { mode: 'filter' | 'assign' | 'list' }) => {
  const { team } = useTeams();
  const ids = team ? [team.id] : undefined;
  const members = useMembers(ids);
  const roster = useRoster(ui.date, ui.date, ids);
  const [search, setSearch] = useState('');
  const today = (m: Member) => {
    const own = (roster.data?.assignments ?? [])
      .filter((a) => a.people.includes(m.person.id))
      .flatMap((a) => roster.data!.shifts.filter((s) => s.id === a.shift))
      .sort(byImportance);
    const away = own.find((s) => s.kind === 'absence');
    if (away) return { text: away.title, away: true };
    if (!isAvailable(m, ui.date)) return { text: 'לא פעיל היום', away: false };
    if (!own.length) return { text: 'ללא שיבוצים', away: false };
    return { text: own.length > 2 ? `${own.length} שיבוצים` : own.map((s) => s.title).join(', '), away: false };
  };
  // On-call people are listed only near the days they are summoned for.
  const from = weekStart(ui.date);
  const to = addDays(from, 34);
  const shown = (members.data ?? []).filter(
    (m) => m.active && (!m.onCall || m.activeDates.some((d) => d >= from && d <= to)),
  );
  const row = (m: Member) => {
    const info = today(m);
    const crown = m.role === 'teamLead' && (
      <span className={css.crown} aria-label="ראש צוות" role="img">
        👑
      </span>
    );
    const box = (
      <Checkbox
        aria-label={`הצגת השיבוצים של ${m.person.name} בלבד`}
        checked={ui.people.includes(m.person.id)}
        onChange={() => ui.togglePerson(m.person.id)}
      />
    );
    if (mode === 'assign')
      return (
        <li key={m.id} className={`${css.card} ${isAvailable(m, ui.date) ? '' : css.off}`}>
          {box}
          <Pickable
            type="person"
            id={m.person.id}
            label={`${m.person.name}, ${info.text}. לחיצה בוחרת, ואז בוחרים משמרת בלוח`}
          >
            <Avatar id={m.person.id} name={m.person.name} />
            <span className={css.name}>{m.person.name}</span>
            {crown}
            <span className={`${css.side} ${info.away ? css.away : ''}`} title={info.text}>
              {info.text}
            </span>
          </Pickable>
        </li>
      );
    return (
      <li key={m.id}>
        <label className={css.row} title={info.text}>
          {mode === 'filter' && box}
          <Avatar id={m.person.id} name={m.person.name} />
          <span className={css.name}>{m.person.name}</span>
          {crown}
        </label>
      </li>
    );
  };
  return (
    <Ready of={[members]} skeleton={<Skeleton rows={4} height={30} />}>
      {() => {
        const list = shown.filter((m) => m.person.name.includes(search.trim()));
        const permanent = list.filter((m) => !m.onCall);
        const onCall = list.filter((m) => m.onCall);
        return (
          <div className={css.all} data-tour="active-users">
            <section className={`${css.group} ${css.fill}`}>
              <h2>חברי צוות ({permanent.length})</h2>
              {members.data!.length > 10 && (
                <Input
                  size="small"
                  className={css.search}
                  allowClear
                  aria-label="חיפוש חבר צוות"
                  placeholder="חיפוש לפי שם"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              )}
              {ui.people.length > 0 && (
                <button type="button" className={css.reset} onClick={() => ui.setPeople([])}>
                  הצגת כולם (נבחרו {ui.people.length})
                </button>
              )}
              <div className={css.box}>
                {permanent.length ? (
                  <ul className="plain-list">{permanent.map(row)}</ul>
                ) : (
                  <p className={css.empty}>{search ? 'אין שם כזה בצוות' : 'אין עובדים בקבוצה'}</p>
                )}
              </div>
            </section>
            <section className={css.group}>
              <h2>onCall פעילים ({onCall.length})</h2>
              <div className={css.box}>
                {onCall.length ? (
                  <ul className="plain-list">{onCall.map(row)}</ul>
                ) : (
                  <p className={css.empty}>אין onCall פעילים</p>
                )}
              </div>
            </section>
          </div>
        );
      }}
    </Ready>
  );
});
