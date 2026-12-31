import { fmt, fmtShort } from '../utils/dates';

// The details differ for every code, and are only put into a sentence.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type P = Record<string, any>;
/** What a person reads for each error code of the server. The server never sends a sentence, only a code. */
const TEXT: Record<string, string | ((p: P) => string)> = {
  OFFLINE: 'אין חיבור לשרת. בדקו את הרשת ונסו שוב.',
  FORBIDDEN: 'אין לכם הרשאה לפעולה הזו.',
  NOT_FOUND: 'הפריט לא נמצא. ייתכן שהוא נמחק.',
  NOT_SIGNED_IN: 'צריך להתחבר כדי להמשיך.',
  SESSION_ENDED: 'החיבור הסתיים. צריך להתחבר שוב.',
  BAD_ORIGIN: 'הבקשה נדחתה. רעננו את הדף ונסו שוב.',
  TOO_MANY_REQUESTS: (p) => `יותר מדי פעולות בזמן קצר. נסו שוב בעוד ${p.seconds ?? 60} שניות.`,
  INVALID_INPUT: 'חלק מהפרטים לא תקינים. בדקו את השדות ונסו שוב.',
  ALREADY_EXISTS: 'כבר קיים פריט כזה.',
  SERVER_ERROR: 'משהו השתבש אצלנו. נסו שוב בעוד רגע.',
  BLOCKED_WORD: 'יש בטקסט מילה פוגענית. שנו את הניסוח ונסו שוב.',
  SHIFT_ARCHIVED: 'המשמרת נמצאת בארכיון. שחזרו אותה כדי לשבץ.',
  SHIFT_LOCKED: 'זו משמרת קבועה של המערכת. אפשר לשנות בה רק צבע.',
  SHIFT_NOT_ON_DAY: (p) => `המשמרת ${p.shift ?? ''} לא פעילה בתאריך ${p.date ? fmt(p.date) : 'הזה'}.`,
  NOT_IN_TEAM: 'העובד לא פעיל בצוות של המשמרת.',
  ONCALL_INACTIVE: (p) => `${p.name || 'המשתמש'} לא פעיל בתאריך ${p.date ? fmtShort(p.date) : 'הזה'} ולא ניתן לשבץ.`,
  NOT_ON_SHIFT: 'העובד לא משובץ למשמרת הזו.',
  NO_VACATION_SHIFT: 'לצוות אין סוגי חופשה. הוסיפו אותם בהגדרות הצוות.',
  DATE_PASSED: 'התאריך כבר עבר. בחרו תאריך מהיום והלאה.',
  END_BEFORE_START: 'תאריך הסיום קודם לתאריך ההתחלה.',
  RANGE_TOO_LONG: 'אפשר לבקש עד 60 ימים בבקשה אחת.',
  HOURS_REQUIRED: 'בחרו שעת התחלה ושעת סיום.',
  IN_OTHER_TEAM: (p) => `העובד כבר קבוע בצוות ${p.team ?? 'אחר'}.`,
  DATE_TAKEN: (p) => `העובד כבר פעיל בצוות אחר בתאריכים: ${(p.dates ?? []).map(fmtShort).join(', ')}.`,
  ONLY_LEAD: 'זה ראש הצוות היחיד. מנו קודם ראש צוות נוסף.',
  IN_ARCHIVE: 'המשתמש נמצא בארכיון. שחזרו אותו משם.',
  ALREADY_IN_TEAM: 'המשתמש כבר נמצא בצוות.',
  USERNAME_LOCKED: 'אי אפשר לשנות שם משתמש למי שיש לו עוד הרשאות.',
  USERNAME_TAKEN: 'שם המשתמש כבר תפוס.',
  ONLY_ADMIN: 'זה האדמין היחיד במערכת. מנו קודם אדמין נוסף.',
  HAS_ROLE: 'למשתמש כבר יש את ההרשאה הזו.',
  TEAM_NAME_TAKEN: 'שם הצוות כבר קיים.',
  LOCK_NEEDS_DATE: 'בחרו מאיזה תאריך לנעול.',
  TEAM_IN_DEPARTMENT: (p) => `הצוות ${p.team ?? ''} כבר שייך למחלקה אחרת.`,
  REQUEST_EXISTS: 'כבר שלחתם בקשה. אפשר לעקוב אחריה כאן.',
  ALREADY_REGISTERED: 'כבר יש לכם משתמש במערכת.',
  SHARED_ROLE: 'ההרשאה משותפת לכמה צוותים. כדי להסיר אותה מהצוות הזה, העבירו אותה לארכיון.',
};
export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly params: P = {},
  ) {
    super(code);
  }
}
export const codeText = (code = 'SERVER_ERROR', params: P = {}) => {
  const t = TEXT[code] ?? TEXT.SERVER_ERROR;
  return typeof t === 'function' ? t(params) : t;
};
export const errorText = (e: unknown) => (e instanceof ApiError ? codeText(e.code, e.params) : codeText());
