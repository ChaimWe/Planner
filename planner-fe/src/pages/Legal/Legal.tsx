import { observer } from 'mobx-react';
import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LegalLinks } from '../../components/Shell/Shell';
import { dataStore, useApi } from '../../stores/data.store';
import { session } from '../../stores/session.store';
import type { Contact } from '../../types/types';
import css from './Legal.module.css';

/** These pages are open before signing in, so the details are read from the sign-in address then. */
const contact = (): Contact | undefined =>
  (session.me ?? session.visitor)?.config.contact ?? dataStore.entry('/auth/options', []).data?.contact;
const Missing = ({ what }: { what: string }) => <strong>[{what} - טרם הוגדר]</strong>;
const Mail = ({ to, what }: { to?: string; what: string }) =>
  to ? (
    <a href={to.includes('@') ? `mailto:${to}` : to}>
      <bdi>{to}</bdi>
    </a>
  ) : (
    <Missing what={what} />
  );
const Operator = observer(() => <>{contact()?.operator || <Missing what="שם וכתובת הארגון המפעיל" />}</>);
/** Open to everyone, signed in or not. */
const Page = observer(({ title, children }: { title: string; children: ReactNode }) => {
  const known = Boolean(session.me ?? session.visitor);
  useApi(known ? null : '/auth/options');
  useEffect(() => {
    document.title = `${title} - Planner`;
  }, [title]);
  return (
    <div className={css.public}>
      <main className={css.text}>
        <p>
          <Link to="/">חזרה ל-Planner</Link>
        </p>
        <h1>{title}</h1>
        <p className={css.muted}>גרסה מ-31/12/2026</p>
        {children}
      </main>
      <LegalLinks />
    </div>
  );
});

export const Privacy = observer(() => (
  <Page title="מדיניות פרטיות">
    <p>
      Planner הוא כלי פנימי לשיבוץ משמרות, מטלות וחופשות. מפעיל המערכת: <Operator />.
    </p>
    <h2>מה נשמר ולמה</h2>
    <div className={css.scroll}>
      <table>
        <thead>
          <tr>
            <th scope="col">מידע</th>
            <th scope="col">למה</th>
            <th scope="col">מי רואה</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">שם ושם משתמש</th>
            <td>כניסה והצגה בלוח</td>
            <td>חברי הצוות והמנהלים</td>
          </tr>
          <tr>
            <th scope="row">מספר אישי וטלפון</th>
            <td>איתור מי שבמשמרת</td>
            <td>ראשי צוותים ומנהלים</td>
          </tr>
          <tr>
            <th scope="row">מגדר, רמה ותאריך סיום</th>
            <td>סטטיסטיקה כללית, במספרים בלבד</td>
            <td>אדמין, בלי שמות</td>
          </tr>
          <tr>
            <th scope="row">שיבוצים, משימות וימי חופשה</th>
            <td>ניהול הלוח</td>
            <td>חברי הצוות והמנהלים</td>
          </tr>
          <tr>
            <th scope="row">בקשות חופשה והתיאור שלהן</th>
            <td>אישור החופשה</td>
            <td>אתם והמנהלים</td>
          </tr>
          <tr>
            <th scope="row">הודעות שכתבתם</th>
            <td>תקשורת בצוות</td>
            <td>חברי הצוות והמנהלים</td>
          </tr>
        </tbody>
      </table>
    </div>
    <h2>מאיפה המידע מגיע</h2>
    <p>
      מכם, מראש הצוות שהוסיף אתכם, וממערכת כוח האדם של הארגון. הכניסה נעשית מול שירות הזיהוי של הארגון, ולכן לא נשמרת
      כאן סיסמה.
    </p>
    <h2>למי המידע מועבר</h2>
    <p>המידע לא נמכר ולא מועבר לגורמי פרסום. אין באתר כלי מעקב, פרסומות או תוכן שנטען מאתרים אחרים.</p>
    <h2>כמה זמן</h2>
    <p>
      המידע נשמר כל עוד אתם חלק מצוות במערכת. מי שהועבר לארכיון נשמר עד שהוא נמחק. החיבור נמחק כשיוצאים, או כשלא משתמשים
      באתר.
    </p>
    <h2>הזכויות שלכם</h2>
    <ul>
      <li>לתקן פרט שגוי, דרך ראש הצוות.</li>
      <li>
        לבקש לראות את המידע או למחוק אותו, ולשאול כל שאלה: <Mail to={contact()?.support} what="כתובת לפניות" />.
      </li>
    </ul>
    <p>אחרי מחיקה, המידע עוד יכול להופיע בגיבויים עד שהם מתחלפים. נשמרים 14 הגיבויים האחרונים, גיבוי אחד בכל לילה.</p>
  </Page>
));
export const Cookies = observer(() => (
  <Page title="מדיניות עוגיות">
    <p>האתר משתמש רק במה שהכרחי כדי לעבוד. אין עוגיות של פרסום, מדידה או מעקב, ולכן אין חלון הסכמה לעוגיות.</p>
    <div className={css.scroll}>
      <table>
        <thead>
          <tr>
            <th scope="col">שם</th>
            <th scope="col">סוג</th>
            <th scope="col">למה</th>
            <th scope="col">עד מתי</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">
              <bdi>planner.sid</bdi>
            </th>
            <td>עוגייה</td>
            <td>שומרת שאתם מחוברים</td>
            <td>עד יציאה, או עד שהחיבור פג</td>
          </tr>
          <tr>
            <th scope="row">
              <bdi>planner-theme</bdi>
            </th>
            <td>אחסון בדפדפן</td>
            <td>מצב בהיר או כהה</td>
            <td>נשאר גם אחרי יציאה</td>
          </tr>
          <tr>
            <th scope="row">
              <bdi>planner-contrast</bdi>
            </th>
            <td>אחסון בדפדפן</td>
            <td>ניגודיות רגילה או גבוהה</td>
            <td>נשאר גם אחרי יציאה</td>
          </tr>
          <tr>
            <th scope="row">
              <bdi>planner-home-view, planner-assign-view, planner-menu, planner-tools</bdi>
            </th>
            <td>אחסון בדפדפן</td>
            <td>התצוגה האחרונה שבחרתם, ואם התפריטים בצד פתוחים</td>
            <td>נמחק ביציאה</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p>שירות הזיהוי של הארגון שומר חיבור משלו. יציאה מ-Planner לא מנתקת אתכם ממנו. במחשב משותף, צאו גם ממנו.</p>
  </Page>
));
export const Accessibility = observer(() => (
  <Page title="הצהרת נגישות">
    <p>אנחנו רוצים שכל אחד בצוות יוכל לעבוד עם Planner בעצמו. האתר נבנה לפי תקן WCAG ברמה AA.</p>
    <h2>מה יש באתר</h2>
    <ul>
      <li>אפשר לעבוד עם המקלדת בלבד, כולל שיבוץ: בוחרים עובד, ואז לוחצים "שיבוץ כאן" במשמרת.</li>
      <li>צבע הוא אף פעם לא הסימן היחיד: לכל מצב יש גם טקסט.</li>
      <li>מצב כהה, והגדלה של הדפדפן עד 200%.</li>
      <li>תנועה מצטמצמת למי שביקש זאת במערכת ההפעלה.</li>
      <li>לכל גרף יש הצגה כטבלה.</li>
    </ul>
    <h2>מה עוד לא מושלם</h2>
    <ul>
      <li>האתר עוד לא נבדק בידי בודק נגישות חיצוני.</li>
      <li>סרטוני ההדרכה, אם הועלו, עשויים להיות בלי כתוביות.</li>
    </ul>
    <h2>נתקלתם בבעיה?</h2>
    <p>
      רכז הנגישות: <Mail to={contact()?.accessibility} what="שם ודרך פנייה לרכז הנגישות" />. ספרו באיזה דף הייתם ומה
      ניסיתם לעשות.
    </p>
  </Page>
));
