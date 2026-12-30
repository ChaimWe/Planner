import { Button, Checkbox } from 'antd';
import { observer } from 'mobx-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LegalLinks } from '../../components/Shell/Shell';
import { api } from '../../services/api';
import { errorText } from '../../services/errors';
import { notify } from '../../services/notify';
import { dataStore, useApi } from '../../stores/data.store';
import { session } from '../../stores/session.store';
import type { Contact } from '../../types/types';
import css from './Legal.module.css';

export const MIN_AGE = 18;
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
        <p className={css.muted}>גרסה מ-30/12/2026</p>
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
            <td>אתם ומי שמאשר</td>
          </tr>
          <tr>
            <th scope="row">הודעות שכתבתם</th>
            <td>תקשורת בצוות</td>
            <td>חברי הצוות והמנהלים</td>
          </tr>
          <tr>
            <th scope="row">מועד אישור התנאים</th>
            <td>תיעוד ההסכמה</td>
            <td>המערכת בלבד</td>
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
      <li>
        לקבל עותק של המידע, או למחוק אותו, בדף <Link to="/my-data">המידע שלי</Link>.
      </li>
      <li>לתקן פרט שגוי, דרך ראש הצוות.</li>
      <li>
        לשאול כל שאלה: <Mail to={contact()?.support} what="כתובת לפניות" />.
      </li>
    </ul>
    <p>אחרי מחיקה, המידע עוד יכול להופיע בגיבויים עד שהם מתחלפים. נשמרים 14 הגיבויים האחרונים, גיבוי אחד בכל לילה.</p>
  </Page>
));
export const Terms = observer(() => (
  <Page title="תנאי שימוש">
    <p>
      השימוש ב-Planner מיועד לעובדי הארגון ולמי שהארגון נתן לו גישה. מפעיל המערכת: <Operator />.
    </p>
    <h2>גיל</h2>
    <p>השימוש מותר מגיל {MIN_AGE} ומעלה.</p>
    <h2>שימוש הוגן</h2>
    <ul>
      <li>הכניסה היא אישית. אין להשתמש במשתמש של אדם אחר.</li>
      <li>הטקסטים שאתם כותבים נראים לחברי הצוות. אין לכתוב דברים פוגעניים, ואין לכתוב מידע רפואי או אישי של אחרים.</li>
      <li>אפשר לדווח על טקסט פוגעני בכפתור הדיווח שלידו. אדמין יכול למחוק אותו.</li>
    </ul>
    <h2>אחריות</h2>
    <p>הלוח הוא כלי עזר לתכנון. שינוי של הרגע האחרון כדאי לוודא גם מול ראש הצוות.</p>
    <h2>תשלום</h2>
    <p>השימוש ללא תשלום.</p>
    <h2>שינויים</h2>
    <p>אם התנאים ישתנו, נציג אותם שוב ונבקש אישור מחדש.</p>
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

/** Before the first use, and again when the texts change. */
export const Consent = observer(() => {
  const me = session.me!;
  const [age, setAge] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    document.title = 'לפני שמתחילים - Planner';
  }, []);
  const agree = async () => {
    if (!age) {
      setError('כדי להמשיך, סמנו שקראתם ושאתם מסכימים.');
      document.getElementById('agree')?.focus();
      return;
    }
    setBusy(true);
    try {
      await api.put('/me/consent', { version: me.config.termsVersion });
      await session.load();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <main className={css.center}>
      <div className={css.box}>
        <h1>{me.consent ? 'התנאים עודכנו' : `שלום ${me.name}, לפני שמתחילים`}</h1>
        <p>Planner שומר את השם שלכם, פרטי הקשר, השיבוצים והבקשות, כדי לנהל את לוח הצוות. אין באתר פרסום או מעקב.</p>
        <Checkbox
          id="agree"
          className={css.check}
          checked={age}
          aria-describedby="agree-error"
          onChange={(e) => {
            setAge(e.target.checked);
            setError('');
          }}
        >
          אני בגיל {MIN_AGE} ומעלה, קראתי את <Link to="/privacy">מדיניות הפרטיות</Link> ואני מסכים או מסכימה ל
          <Link to="/terms">תנאי השימוש</Link>
        </Checkbox>
        {error && (
          <p id="agree-error" role="alert" className={css.error}>
            {error}
          </p>
        )}
        <div className={css.actions}>
          <Button type="primary" loading={busy} onClick={agree}>
            המשך ל-Planner
          </Button>
          <Button type="text" onClick={() => session.signOut().catch(notify.error)}>
            יציאה
          </Button>
        </div>
      </div>
      <LegalLinks />
    </main>
  );
});
