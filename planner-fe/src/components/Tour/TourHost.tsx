import { Modal } from 'antd';
import { observer } from 'mobx-react';
import { BsArrowLeft, BsCheckLg, BsStars } from 'react-icons/bs';
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useMembers, useShifts, useTeams } from '../../hooks/useTeams';
import { api } from '../../services/api';
import { notify } from '../../services/notify';
import { dataStore } from '../../stores/data.store';
import { session } from '../../stores/session.store';
import type { Shift } from '../../types/types';
import { today, weekdayOf } from '../../utils/dates';
import { isAvailable } from '../../utils/roster';
import { TOURS, markSeen, runSteps, tourFor, tourStore, wait, type Tour } from './tours';

const FIRST: Tour = {
  id: 'first-steps',
  title: 'הצעדים הראשונים',
  path: '/protected/config',
  match: /^$/,
  done: 'יצרתם את המשמרת הראשונה, שיבצתם עובד, וראיתם את השיבוץ בטבלה ובעמוד הבית.',
  steps: () => [],
};

/** Offers a tour on the first visit to a page, runs it, and suggests the next one. */
export const TourHost = observer(() => {
  const me = session.me!;
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { team } = useTeams();
  const lead = me.role === 'teamLead' && team;
  const shifts = useShifts(lead ? [team.id] : undefined);
  const members = useMembers(lead ? [team.id] : undefined);
  // A new team: nobody has written a shift of its own yet.
  const fresh =
    Boolean(lead && shifts.data && !shifts.data.some((s) => s.kind === 'shift' && !s.locked)) &&
    !me.tours.includes('first-steps');

  useEffect(() => {
    if (tourStore.running || tourStore.intro || (lead && !shifts.data)) return;
    const timer = setTimeout(() => {
      if (tourStore.running || tourStore.intro || tourStore.ended) return;
      if (fresh) {
        tourStore.offer(FIRST, true);
        return;
      }
      const tour = tourFor(pathname, me);
      if (tour && !me.tours.includes(tour.id)) tourStore.offer(tour, true);
    }, 900);
    return () => clearTimeout(timer);
  }, [pathname, fresh, shifts.data, lead, me]);

  /** Four pages in a row. The person's own first shift is really created, and a person is really put on it. */
  const firstSteps = async () => {
    if (!team) return false;
    navigate('/protected/config');
    await wait(700);
    if (
      !(await runSteps([
        {
          at: '[data-tour="config-main-tabs"]',
          title: 'הגדרות הצוות',
          text: 'כאן מגדירים את המשמרות של הצוות. ניצור יחד את הראשונה.',
        },
        {
          at: '[data-tour="config-new-btn"]',
          title: 'יצירת משמרת ראשונה',
          text: `ב"הבא" ניצור עבורכם משמרת לדוגמה: "משמרת ראשונה", היום, 08:00 עד 16:00, עובד אחד. אפשר לערוך אותה אחר כך או להעביר לארכיון.`,
        },
      ]))
    )
      return false;
    let shift: Shift;
    try {
      shift = await api.post<Shift>('/shifts', {
        title: 'משמרת ראשונה',
        kind: 'shift',
        color: '#05a7a7',
        startTime: '08:00',
        endTime: '16:00',
        weekdays: [weekdayOf(today())],
        staffing: 1,
        teams: [team.id],
      });
      dataStore.invalidate('shifts');
    } catch (e) {
      notify.error(e);
      return false;
    }
    await wait(500);
    if (
      !(await runSteps([
        {
          at: '[data-tour="config-shift-card"]',
          title: 'המשמרת נוצרה',
          text: 'היא מופיעה ברשימה של הצוות. נעבור למסך השיבוצים כדי לשבץ אליה עובד.',
        },
      ]))
    )
      return false;
    navigate('/protected/shifts');
    await wait(700);
    const list = (members.data ?? []).filter((m) => isAvailable(m, today()));
    const person = list.find((m) => m.role === 'readonly' && !m.onCall) ?? list.find((m) => !m.onCall) ?? list[0];
    if (
      !(await runSteps([
        {
          at: '[data-tour="assign-board"]',
          title: 'מסך השיבוצים',
          text: person
            ? `המשמרת שיצרנו מופיעה בלוח. ב"סיום" נשבץ אליה את ${person.person.name}.`
            : 'המשמרת שיצרנו מופיעה בלוח. אחרי שתוסיפו עובדים לצוות, תוכלו לשבץ אותם כאן.',
        },
      ]))
    )
      return false;
    if (person) {
      try {
        await api.post('/assignments/changes', {
          changes: [{ op: 'add', shift: shift.id, date: today(), person: person.person.id }],
        });
        dataStore.invalidate('assignments');
        await wait(500);
      } catch (e) {
        notify.error(e);
      }
    }
    if (
      !(await runSteps([
        { at: '[data-tour="assign-slot"]', title: 'שובץ', text: 'כך נראה כרטיס עם עובד. הפס מראה שהמשמרת מאוישת.' },
      ]))
    )
      return false;
    navigate('/protected/excel');
    await wait(700);
    if (
      !(await runSteps([
        { at: '[data-tour="excel-table"]', title: 'הטבלה', text: 'אותו שיבוץ, בתצוגת טבלה שאפשר להוריד לאקסל.' },
      ]))
    )
      return false;
    navigate('/');
    await wait(700);
    return runSteps([{ at: '[data-tour="main-content"]', title: 'עמוד הבית', text: 'וזה מה שכל הצוות רואה.' }]);
  };
  const start = async (tour: Tour) => {
    tourStore.closeIntro();
    await wait(300);
    const done =
      tour.id === 'first-steps'
        ? await firstSteps()
        : await runSteps(tour.steps(me).filter((s) => !s.roles || s.roles.includes(me.role)));
    markSeen(tour.id, me);
    if (done) tourStore.finish(tour);
  };
  const { intro, ended } = tourStore;
  const next =
    ended && TOURS.find((x) => x.id !== ended.id && !me.tours.includes(x.id) && tourFor(x.path, me)?.id === x.id);
  return (
    <>
      {intro && (
        <Modal
          open
          centered
          closable={false}
          width={420}
          className="planner-tour-box"
          onCancel={() => {
            markSeen(intro.tour.id, me);
            tourStore.closeIntro();
          }}
          footer={null}
          title={
            <>
              <span className="badge">
                <BsStars aria-hidden="true" />
              </span>
              {intro.tour.id === 'first-steps' ? 'ברוכים הבאים לצוות החדש' : 'לפני שמתחילים'}
            </>
          }
        >
          <p>
            {intro.tour.id === 'first-steps'
              ? 'בארבעה מסכים קצרים ניצור משמרת ראשונה, נשבץ אליה עובד, ונראה איך זה נראה לכולם.'
              : `סיור קצר: ${intro.tour.title}. אפשר לנווט בין שלבי הסיור בעזרת חצי המקלדת.`}
          </p>
          <p className="keys">
            <span>
              הקודם <kbd>→</kbd>
            </span>
            <span>
              הבא <kbd>←</kbd>
            </span>
          </p>
          <p className="actions">
            <button type="button" className="go" autoFocus onClick={() => start(intro.tour)}>
              התחל סיור
            </button>
            <button
              type="button"
              onClick={() => {
                markSeen(intro.tour.id, me);
                tourStore.closeIntro();
              }}
            >
              לא עכשיו
            </button>
          </p>
          <p className="hint">אפשר להתחיל אותו שוב בכל רגע מ"סיור מודרך" בתפריט.</p>
        </Modal>
      )}
      {ended && (
        <Modal
          open
          centered
          closable={false}
          width={420}
          className="planner-tour-box"
          onCancel={() => tourStore.finish(null)}
          footer={null}
          title={
            <>
              <span className="badge">
                <BsStars className="star a" aria-hidden="true" />
                <BsStars className="star b" aria-hidden="true" />
                <BsCheckLg aria-hidden="true" />
              </span>
              הסיור הושלם!
            </>
          }
        >
          <p>{ended.done}</p>
          {next && (
            <p className="next">
              הסיור הבא: <strong>{next.title}</strong>
            </p>
          )}
          <p className="actions">
            {next && (
              <button
                type="button"
                className="go"
                autoFocus
                onClick={() => {
                  tourStore.finish(null);
                  navigate(next.path);
                  setTimeout(() => void start(next), 700);
                }}
              >
                קדימה <BsArrowLeft aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className={next ? undefined : 'go'}
              autoFocus={!next}
              onClick={() => tourStore.finish(null)}
            >
              סיום
            </button>
          </p>
        </Modal>
      )}
    </>
  );
});
