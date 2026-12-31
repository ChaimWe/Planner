import { AppstoreAddOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { observer } from 'mobx-react';
import { useEffect, useRef } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useBoardSlider } from '../../components/common/BoardSlider';
import { Empty } from '../../components/common/Empty';
import { PageHeader } from '../../components/common/PageHeader';
import { Ready } from '../../components/common/Ready';
import { Skeleton } from '../../components/common/Skeleton';
import { DayHead } from '../../components/DayHead/DayHead';
import { WorkerTable } from '../../components/WorkerTable/WorkerTable';
import { useBoard } from '../../hooks/useBoard';
import { useAction, useSame } from '../../hooks/useSame';
import { session } from '../../stores/session.store';
import { boardAhead } from '../../services/ahead';
import { withQuery } from '../../services/api';
import { useApi } from '../../stores/data.store';
import { ui } from '../../stores/ui.store';
import type { Assignment, Kind, Note } from '../../types/types';
import { daysFrom } from '../../utils/dates';
import { canAssign, seesManagement } from '../../utils/permissions';
import { KIND_NAMES } from '../../utils/roster';
import css from './Assign.module.css';
import { BoardBar } from './BoardBar';
import { BoardDay } from './BoardDay';

const NOTHING: Assignment[] = [];
const KIND_OF: Record<string, Kind> = { shifts: 'shift', chores: 'chore', absence: 'absence' };
/** The assignment board: two weeks, a column for every day, a card for every shift. */
export const Assign = observer(() => {
  const board = useBoard();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const box = useRef<HTMLDivElement>(null);
  const last = pathname.split('/').at(-1)!;
  const byUser = last === 'shibutzByUsers';
  const kind = KIND_OF[last] ?? 'shift';
  const me = session.me!;
  const { team, from, to } = board;
  const kinds = useSame(
    (['shift', 'chore', 'absence'] as Kind[]).filter((k) => seesManagement(me) || canAssign(me, k, team)),
  );
  const editable = canAssign(me, kind, team);
  const base = pathname.startsWith('/taskAssigner') ? '/taskAssigner' : '/protected';
  const go = useAction((users: boolean, k: Kind = kind) => {
    ui.setAssignView(users ? 'users' : 'shift');
    navigate(
      users ? `${base}/shibutzByUsers` : `${base}/${{ shift: 'shifts', chore: 'chores', absence: 'absence' }[k]}`,
    );
  });
  const ready = Boolean(board.roster.data && board.shiftsState.data && board.membersState.data);
  const { date } = ui;
  const teamId = team?.id;
  // The board opens on the chosen day, not on the Sunday it starts from.
  useEffect(() => {
    if (!ready || byUser) return;
    const el = box.current?.querySelector<HTMLElement>(`[data-date="${date}"]`);
    if (!el || !box.current) return;
    const a = el.getBoundingClientRect();
    const b = box.current.getBoundingClientRect();
    if (a.left < b.left - 4 || a.right > b.right + 4)
      box.current.scrollLeft = el.offsetLeft + el.offsetWidth - box.current.clientWidth - box.current.offsetLeft + 4;
  }, [ready, date, kind, byUser, team?.id]);

  useEffect(() => (ready && teamId ? boardAhead(teamId, date, byUser) : undefined), [ready, teamId, date, byUser]);
  const slider = useBoardSlider(box);
  const notes = useApi<Note[]>(byUser && team ? withQuery('/notes', { from, to, teams: [team.id] }) : null, 'notes');
  const count: Record<string, number> = {};
  for (const n of notes.data ?? []) count[n.date] = (count[n.date] ?? 0) + 1;
  if (board.teamState.data && !kinds.length) return <Navigate to="/notAuth" replace />;
  if (team && !byUser && !kinds.includes(kind)) return <Navigate to={`${base}/chores`} replace />;
  const chosen = ui.selected.length;
  return (
    <>
      <PageHeader title={byUser ? 'שיבוץ לפי עובדים' : `שיבוץ ${KIND_NAMES[kind]}`} subtitle={team?.name} tools />
      <BoardBar
        byUser={byUser}
        kind={kind}
        kinds={kinds}
        from={from}
        to={to}
        go={go}
        at={slider.at}
        slide={slider.slide}
      />
      {ui.people.length > 0 && (
        <p role="status">
          מוצגים רק השיבוצים של{' '}
          {ui.people
            .map((id) => board.people.find((p) => p.id === id)?.name)
            .filter(Boolean)
            .join(', ')}
          .{' '}
          <Button type="link" onClick={() => ui.setPeople([])}>
            הצגת כולם
          </Button>
        </p>
      )}
      {ui.selecting && !byUser && (
        <div className={css.picking} role="status">
          <span>{chosen ? `נבחרו ${chosen}. גררו עובד לאחד מהם, והוא ישובץ בכולם.` : 'סמנו כרטיסים או ימים.'}</span>
          <Button size="small" onClick={() => ui.setSelecting(false)}>
            סיום הבחירה
          </Button>
        </div>
      )}
      <Ready
        of={[board.teamState, board.roster, board.shiftsState, board.membersState]}
        skeleton={<Skeleton rows={1} height={560} />}
      >
        {() =>
          byUser ? (
            <WorkerTable
              days={daysFrom(from, 14)}
              members={board.members.filter(
                (m) =>
                  m.active &&
                  (!ui.people.length || ui.people.includes(m.person.id)) &&
                  (!m.onCall || m.activeDates.some((d) => d >= from && d <= to)),
              )}
              roster={board.roster.data!}
              team={team!}
              kinds={kinds}
              choices={board.active.filter((s) => canAssign(me, s.kind, team))}
              box={box}
              onScroll={slider.onScroll}
              dayHead={(d) => <DayHead date={d} team={team!.id} count={count[d] ?? 0} look="table" />}
            />
          ) : !board.active.some((s) => s.kind === kind) && !board.assignments.length ? (
            <Empty
              icon={<AppstoreAddOutlined aria-hidden="true" />}
              title={`עדיין אין ${KIND_NAMES[kind]} בצוות`}
              text="אחרי שמגדירים אותן, הן מופיעות כאן ואפשר לשבץ."
              action={
                <Button type="primary" onClick={() => navigate('/protected/config')}>
                  להגדרות הצוות
                </Button>
              }
            />
          ) : (
            <div
              className={css.board}
              ref={box}
              onScroll={slider.onScroll}
              data-tour="assign-board"
              tabIndex={0}
              role="region"
              aria-label="לוח השיבוץ"
            >
              {daysFrom(from, 14).map((d, i) => (
                <BoardDay
                  later={i >= 7}
                  key={d}
                  date={d}
                  kind={kind}
                  assignments={board.byDate.get(d) ?? NOTHING}
                  members={board.members}
                  known={board.known}
                  team={team!.id}
                  editable={editable}
                  drop={board.drop}
                />
              ))}
            </div>
          )
        }
      </Ready>
    </>
  );
});
