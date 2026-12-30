import { driver, type Driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import { makeAutoObservable } from 'mobx';
import { api } from '../../services/api';
import { ui } from '../../stores/ui.store';
import type { Me, Role } from '../../types/types';
import { isLead, seesManagement } from '../../utils/permissions';
import { KEY_SHIFT } from '../../utils/roster';
import './tour.css';

export interface Step {
  at?: string;
  title: string;
  text: string;
  roles?: Role[];
  before?: () => void | Promise<void>;
  /** Said instead, when the thing itself is not on the page yet. */ empty?: string;
}
export interface Tour {
  id: string;
  title: string;
  done: string;
  path: string;
  match: RegExp;
  steps: (me: Me) => Step[];
}

const t = (name: string) => `[data-tour="${name}"]`;
export const wait = (ms: number) =>
  new Promise<void>((r) => {
    setTimeout(r, ms);
  });
const seen = (sel: string) =>
  [...document.querySelectorAll<HTMLElement>(sel)].find(
    (e) => e.offsetParent !== null || e.getClientRects().length > 0,
  );
/** The page may still be drawing: waits a moment for the element. */
const find = async (sel: string, ms = 1500) => {
  for (let i = 0; i < ms / 50; i += 1) {
    const e = seen(sel);
    if (e) return e;
    await wait(50);
  }
  return undefined;
};
export const clickOn = async (sel: string) => {
  (await find(sel))?.click();
  await wait(200);
};
const tools = () => {
  ui.open(null);
  ui.setTools(true);
};
const page = () => {
  ui.open(null);
  if (!matchMedia('(min-width: 1200px)').matches) ui.setTools(false);
};
const calendar = (range: 'day' | 'week' | 'month') => () => {
  page();
  ui.setHomeView('calendar');
  ui.setRange(range);
};
const showDialog = (trigger: string) => async () => {
  page();
  ui.setHomeView('calendar');
  ui.setRange('week');
  await wait(250);
  await clickOn(trigger);
};

export const TOURS: Tour[] = [
  {
    id: 'home',
    title: 'עמוד הבית',
    path: '/',
    match: /^\/(protected\/mainpage)?$/,
    done: 'עכשיו אתם מכירים את עמוד הבית: התצוגות, המשמרות, המשימות וההודעות.',
    steps: () => [
      { at: t('menu-toggle'), title: 'התפריט', text: 'הכפתור מרחיב ומצמצם את התפריט. הבחירה נשמרת.', before: page },
      { at: t('date-picker'), title: 'התאריך', text: 'התאריך הנבחר קובע את מה שמוצג בלוח.', before: tools },
      {
        at: t('shifts-selection'),
        title: 'סינון הפריטים בלוח',
        text: 'כאן מסננים אילו משמרות, מטלות וחופשים יוצגו. אפשר לבחור קטגוריה שלמה או פריטים מתוכה.',
        before: tools,
      },
      {
        at: t('user-stat-open-tasks'),
        roles: ['readonly'],
        title: 'משימות פתוחות',
        text: 'כמה משימות שלכם עדיין לא הושלמו. לחיצה פותחת את הרשימה, ושם מסמנים מה בוצע.',
        before: tools,
      },
      {
        at: t('user-stat-next-shift'),
        roles: ['readonly'],
        title: 'המשמרת הבאה',
        text: 'המשמרת הקרובה שלכם וכמה זמן נשאר. לחיצה פותחת את כרטיס המשמרת.',
        before: tools,
      },
      {
        at: t('user-stat-pending'),
        roles: ['readonly'],
        title: 'בקשות ממתינות',
        text: 'כמה מבקשות החופשה שלכם ממתינות לאישור.',
        before: tools,
      },
      {
        at: t('user-stat-next-vacation'),
        roles: ['readonly'],
        title: 'החופשה הבאה',
        text: 'התאריך של החופשה הקרובה שלכם.',
        before: tools,
      },
      {
        at: t('vacation-button'),
        title: 'ניהול חופשות',
        text: 'הגשת בקשת חופשה, אישור בקשות ומעקב אחרי בקשות קיימות.',
        before: tools,
      },
      {
        at: t('my-shifts-filter'),
        title: 'רק המשמרות שלי',
        text: 'המתג מציג רק משמרות שאתם משובצים בהן.',
        before: page,
      },
      {
        at: t('home-view-toggle'),
        title: 'מצבי תצוגה',
        text: 'קלנדר, לפי יום או לפי עובד. מנהלים יכולים לראות כאן גם כמה צוותים יחד.',
        before: calendar('week'),
      },
      { at: t('home-range-toggle'), title: 'טווח התצוגה', text: 'יום, שבוע או חודש.', before: calendar('week') },
      {
        at: t('tour-shift-event'),
        title: 'פתיחת משמרת',
        text: 'לחיצה על משמרת פותחת את הכרטיס שלה.',
        empty: 'כשיהיו משמרות משובצות הן יופיעו כאן. לחיצה על משמרת תפתח את הכרטיס שלה.',
        before: calendar('week'),
      },
      {
        at: t('task-modal'),
        title: 'משימות המשמרת',
        text: 'משימות כלליות של המשמרת ומשימות אישיות של כל משתתף.',
        empty: 'כשתהיה משמרת, הכרטיס שלה יציג את המשתתפים ואת המשימות.',
        before: showDialog(t('tour-shift-event')),
      },
      {
        at: `${t('tour-user-row')} ${t('tour-add-task')}`,
        roles: ['teamLead', 'departmentLead', 'departmentHead', 'seniorManager', 'admin'],
        title: 'הוספת משימה',
        before: () => clickOn(`${t('tour-user-row')} button[aria-expanded="false"]`),
        text: 'פותח שדה למשימה חדשה. כותבים, ו-Enter שומר ומחכה למשימה הבאה.',
        empty: 'כשמשובצים משתתפים, ליד כל אחד יש כפתור להוספת משימה.',
      },
      {
        at: t('all-tasks-trigger'),
        title: 'כל המשימות',
        text: 'הכפתור בראש היום פותח את כל המשימות של היום במקום אחד.',
        before: calendar('week'),
      },
      {
        at: t('notification-trigger'),
        title: 'הודעות היום',
        text: 'כאן קוראים הודעות לצוות. ראש הצוות יכול להוסיף ולערוך.',
        before: calendar('week'),
      },
      { at: t('day-view'), title: 'תצוגת יום', text: 'משמרות היום, ובצד המשימות וההודעות.', before: calendar('day') },
      {
        at: t('month-view'),
        title: 'תצוגת חודש',
        text: 'כרטיס לכל יום בחודש. לחיצה על המספר פותחת את היום.',
        before: calendar('month'),
      },
    ],
  },
  {
    id: 'assign',
    title: 'מסך השיבוצים',
    path: '/protected/shifts',
    match: /\/(shifts|chores|absence|shibutzByUsers)$/,
    done: 'עכשיו אתם מכירים את מסך השיבוצים: הלוח, תצוגת העובדים והשיבוץ.',
    steps: (me) => {
      const what = isLead(me) || me.role === 'readonlyLead' ? 'משמרת' : 'מטלה';
      return [
        {
          title: 'מסך השיבוצים',
          text: `כאן משבצים עובדים ל${what === 'משמרת' ? 'משמרות' : 'מטלות'}. כל שינוי נשמר מיד, בלי כפתור שמירה.`,
          before: async () => {
            page();
            if (location.pathname.endsWith('shibutzByUsers'))
              await clickOn(`${t('assign-view-toggle')} label:first-of-type`);
          },
        },
        {
          at: t('assign-view-toggle'),
          title: 'שתי דרכים להסתכל',
          text: 'לפי משמרות בלוח, או לפי עובדים בטבלה. זה אותו מידע, רק מסודר אחרת.',
        },
        {
          at: t('assign-type-buttons'),
          title: 'משמרות, מטלות וחופשים',
          text: 'הכפתורים האלה מחליפים את סוג המידע בלוח.',
        },
        {
          at: t('shifts-storage'),
          title: 'מה אפשר להוסיף',
          text: 'גוררים ליום בלוח, או לוחצים כאן ואז על היום.',
          before: tools,
        },
        {
          at: t('active-users'),
          title: 'מי זמין לשיבוץ',
          text: `גוררים עובד אל ה${what}, או לוחצים עליו ואז על "שיבוץ כאן" בכרטיס.`,
          before: tools,
        },
        { at: t('assign-board'), title: 'הלוח', text: 'שבועיים קדימה, יום בכל עמודה.', before: page },
        {
          at: t('assign-select'),
          title: 'שיבוץ מרובה',
          text: 'לחיצה על הריבוע בראש הכרטיס, או על כותרת של יום, בוחרת אותם. אחרי שבוחרים כמה, גוררים עובד לאחד מהם והוא משובץ בכולם.',
        },
        {
          at: t('assign-slot'),
          title: `כרטיס ${what}`,
          text: `הפס מראה כמה עובדים שובצו מתוך כמה שצריך. כוכב מסמן ${KEY_SHIFT}.`,
          empty: 'כשיהיו פריטים בלוח, כל כרטיס יראה מי משובץ ומי חסר.',
        },
        {
          at: t('user-card'),
          title: 'הסרת עובד',
          text: 'ה-✕ ליד השם מסיר את העובד. אפשר לבטל את ההסרה מההודעה שתופיע.',
          empty: 'אחרי שמשבצים עובד, ליד שמו יש ✕ להסרה.',
        },
      ];
    },
  },
  {
    id: 'excel',
    title: 'טבלת אקסל',
    path: '/protected/excel',
    match: /\/excel$/,
    done: 'עכשיו אתם מכירים את הטבלה: ההורדה, הגלילה והעריכה בתאים.',
    steps: () => [
      { at: t('date-picker'), title: 'התאריך', text: 'קובע את טווח התאריכים בעמודות.', before: tools },
      { at: t('excel-export'), title: 'הורדה לאקסל', text: 'מוריד את הטבלה לקובץ אקסל באותו מבנה.', before: page },
      {
        at: t('excel-table'),
        title: 'טבלת השיבוצים',
        text: 'עובדים בשורות, תאריכים בעמודות. לחיצה על תא פותחת בחירת משמרת. החצים מנווטים, Ctrl+C / V / X מעתיקים ומדביקים, Delete מנקה, ו-Ctrl+Z מבטל.',
      },
    ],
  },
  {
    id: 'config',
    title: 'הגדרות הצוות',
    path: '/protected/config',
    match: /\/config$/,
    done: 'עכשיו אתם יודעים להגדיר משמרות, מטלות וחופשים.',
    steps: () => [
      { at: t('select-team'), title: 'הצוות הפעיל', text: 'ההגדרות מוצגות עבור הצוות הנבחר.' },
      { at: t('config-main-tabs'), title: 'משמרות, מטלות, חופשים', text: 'שלוש לשוניות, אחת לכל סוג פעילות.' },
      {
        at: t('config-type-tabs'),
        title: 'סוגי משמרות',
        text: 'קבועות: חוזרות בימים קבועים, ורק אותן מסדרים. אופציונליות: מוסיפים אותן ליום לפי הצורך. מחלקתיות: משותפות לכמה צוותים.',
      },
      { at: t('config-new-btn'), title: 'הוספת פריט חדש', text: 'פותח טופס: שם, צבע, שעות, כוח אדם וימים.' },
      {
        at: t('config-shift-card'),
        title: 'כרטיס המשמרת',
        text: `כאן רואים את הפרטים ומשנים אותם. הכוכב מסמן ${KEY_SHIFT}.`,
        empty: 'אחרי שתוסיפו משמרת, הכרטיס שלה יופיע כאן.',
      },
      {
        at: t('config-card-header'),
        title: 'שינוי סדר',
        text: 'גוררים לפי הידית, או משתמשים בחצים. הסדר קובע מה מופיע קודם בלוח.',
      },
      {
        at: t('config-card-footer'),
        title: 'פעולות על הפריט',
        text: 'משימות קבועות לכל יום, ניקוד 0 עד 2 לחישוב העומס, עריכה וארכיון.',
      },
      { at: t('config-archive-btn'), title: 'ארכיון', text: 'פריט בארכיון לא נמחק, ואפשר להחזיר אותו בכל רגע.' },
    ],
  },
];

class TourStore {
  intro: { tour: Tour; first: boolean } | null = null;
  ended: Tour | null = null;
  running = false;
  constructor() {
    makeAutoObservable(this);
  }
  offer(tour: Tour, first = false) {
    this.intro = { tour, first };
  }
  closeIntro() {
    this.intro = null;
  }
  finish(tour: Tour | null) {
    this.ended = tour;
  }
  setRunning(on: boolean) {
    this.running = on;
  }
}
export const tourStore = new TourStore();
export const tourFor = (path: string, me: Me) =>
  TOURS.find((x) => x.match.test(path) && (x.id === 'home' || path.startsWith('/taskAssigner') || seesManagement(me)));
export const startTour = (tour: Tour, _me: Me) => tourStore.offer(tour);

let current: Driver | null = null;
/** Runs steps one after another. Each step prepares the page, waits for its element, and says something else when it is not there. */
export const runSteps = (steps: Step[]) =>
  new Promise<boolean>((resolve) => {
    current?.destroy();
    let index = -1;
    let busy = false;
    let completed = false;
    const d = driver({
      animate: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      allowClose: true,
      overlayColor: '#0b2226',
      overlayOpacity: 0.55,
      stagePadding: 6,
      stageRadius: 10,
      allowKeyboardControl: false,
      popoverClass: 'planner-tour',
      nextBtnText: 'הבא',
      prevBtnText: 'הקודם',
      doneBtnText: 'סיום',
      onDestroyed: () => {
        document.removeEventListener('keydown', onKey, true);
        tourStore.setRunning(false);
        current = null;
        resolve(completed);
      },
    });
    const go = async (to: number) => {
      if (busy) return;
      if (to >= steps.length) {
        completed = true;
        ui.open(null);
        d.destroy();
        return;
      }
      busy = true;
      const back = to < index;
      const s = steps[to];
      try {
        await s.before?.();
        await wait(60);
        const el = s.at ? await find(s.at) : undefined;
        busy = false;
        if (s.at && !el && !s.empty) {
          index = to;
          void go(back ? Math.max(0, to - 1) : to + 1);
          if (back && to === 0) void go(1);
          return;
        }
        index = to;
        el?.scrollIntoView({ block: 'center', inline: 'center' });
        const last = to === steps.length - 1;
        d.highlight({
          element: el,
          popover: {
            title: s.title,
            description: s.at && !el ? s.empty : s.text,
            showButtons: to ? ['previous', 'next', 'close'] : ['next', 'close'],
            nextBtnText: last ? 'סיום' : 'הבא',
            showProgress: true,
            progressText: `${to + 1} מתוך ${steps.length}`,
            onNextClick: () => {
              void go(to + 1);
            },
            onPrevClick: () => {
              void go(to - 1);
            },
            onCloseClick: () => d.destroy(),
            onPopoverRender: (p) => {
              p.closeButton.setAttribute('aria-label', 'סגירת הסיור');
              requestAnimationFrame(() => p.nextButton.focus());
            },
          },
        });
      } finally {
        busy = false;
      }
    };
    // Right to left: the left arrow goes forward.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        void go(index + 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        void go(Math.max(0, index - 1));
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        d.destroy();
      }
    };
    document.addEventListener('keydown', onKey, true);
    current = d;
    tourStore.setRunning(true);
    void go(0);
  });
export const markSeen = (id: string, me: Me) => {
  if (me.tours.includes(id)) return;
  me.tours.push(id);
  void api.put('/me/tours', { id }).catch(() => {
    /* it will be offered again */
  });
};
