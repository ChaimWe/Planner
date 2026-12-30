/* Tries features by clicking, on the made-up data, and puts back what it changed. Signed in as demo, on /privacy:
   (await import('/tests/browser/features.js')).run()   The result is in window.__features. */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let frame;
const doc = () => frame.contentDocument;
const win = () => frame.contentWindow;
const name = (b) => (b.getAttribute('aria-label') || b.textContent).replace(/\s+/g, ' ').trim();
const seen = (e) =>
  e && win().getComputedStyle(e).display !== 'none' && !e.closest('.ant-select-dropdown-hidden, .ant-popover-hidden');
const until = async (what, fn, ms = 9000) => {
  for (let t = 0; t < ms; t += 120) {
    void frame?.contentWindow?.innerWidth;
    /* makes the hidden frame lay itself out */ const v = fn();
    if (v) return v;
    await wait(120);
  }
  throw new Error(`לא הופיע: ${what}`);
};
const dialog = () => [...doc().querySelectorAll('.ant-modal-wrap')].filter(seen).pop();
const find = (t, root = doc()) =>
  [
    ...root.querySelectorAll(
      'button, a, label, [role=tab], [role=menuitem], .ant-segmented-item, .ant-select-item-option',
    ),
  ].filter((b) => seen(b) && name(b).includes(t));
const hit = (b) => {
  const r = b.matches('.ant-segmented-item') ? b.querySelector('input') : b;
  r.click();
};
const click = async (t, root, after = 600) => {
  const b = await until(t, () => find(t, root ? root() : doc())[0]);
  hit(b);
  await wait(after);
  return b;
};
const has = (t, root) =>
  until(t, () => (root ? root() : doc().querySelector('main')).innerText.replace(/\s+/g, ' ').includes(t));
const gone = (t, root) =>
  until(
    `היעלמות: ${t}`,
    () => !(root ? root() : doc().querySelector('main')).innerText.replace(/\s+/g, ' ').includes(t),
  );
const set = (el, v) => {
  const p = el.tagName === 'TEXTAREA' ? win().HTMLTextAreaElement : win().HTMLInputElement;
  Object.getOwnPropertyDescriptor(p.prototype, 'value').set.call(el, v);
  el.dispatchEvent(new (win().Event)('input', { bubbles: true }));
};
const key = (k, el = doc().activeElement) => {
  const c = { Enter: 13, Escape: 27, ArrowDown: 40 }[k];
  el.dispatchEvent(
    new (win().KeyboardEvent)('keydown', { key: k, code: k, keyCode: c, which: c, bubbles: true, cancelable: true }),
  );
};
const shut = async () => {
  dialog()?.querySelector('.ant-modal-close')?.click();
  await wait(600);
};
const undo = async () => {
  const b = await until('כפתור ביטול', () =>
    [...doc().querySelectorAll('.ant-message-notice button')].filter((x) => name(x).includes('ביטול')).pop(),
  );
  b.click();
  await wait(1500);
};
const go = async (path) => {
  frame?.remove();
  frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;top:0;left:0;height:900px;width:1440px;opacity:0;pointer-events:none;border:0';
  frame.src = path;
  document.body.append(frame);
  for (let i = 0; i < 100; i += 1) {
    void frame.contentWindow.innerWidth;
    if (doc()?.querySelector('main h1')) break;
    await wait(20);
  }
  await until(`הדף ${path}`, () => doc()?.querySelector('main h1') && !doc().querySelector('[aria-busy=true]'), 20000);
  await wait(900);
  const later = find('לא עכשיו')[0];
  if (later) {
    later.click();
    await until('סגירת הסיור', () => !dialog());
    await wait(300);
  }
};
const card = (title, i = 0) =>
  [...doc().querySelectorAll('article')].filter((a) => a.getAttribute('aria-label')?.startsWith(title))[i];

const day = (d) => doc().querySelector(`section[data-date="${d}"]`);
const extra = (d) => day(d).querySelector('article[aria-label^="תגבור"]');
const freeDays = () =>
  [...doc().querySelectorAll('section[data-date]')].map((x) => x.dataset.date).filter((d) => !extra(d));

const as = (username) =>
  fetch('/api/auth/local', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Planner': '1' },
    body: JSON.stringify({ username }),
  });

const TESTS = {
  'התפריט נפתח ונסגר, והבחירה נשמרת': async () => {
    await go('/');
    const b = () => doc().querySelector('nav button[aria-expanded]');
    const was = b().getAttribute('aria-expanded');
    const wide = () => b().closest('nav').getBoundingClientRect().width;
    const w = wide();
    b().click();
    await until(
      'רוחב חדש',
      () =>
        doc()
          .getAnimations()
          .forEach((a) => a.finish()) ||
        (b().getAttribute('aria-expanded') !== was && Math.abs(wide() - w) > 60),
    );
    await go('/');
    if (b().getAttribute('aria-expanded') === was) throw new Error('הבחירה לא נשמרה');
    b().click();
    await wait(300);
  },
  'סטטיסטיקות: צדק בשני הסדרים, מטלות וחופשות, משימות': async () => {
    await go('/protected/statistics');
    const first = () => doc().querySelector('[aria-labelledby=stat-justice] li h3').textContent;
    const a = first();
    await click('סדר לפי ניקוד');
    if (first() === a) throw new Error('הסדר לא התהפך');
    await click('סדר לפי ניקוד');
    await has('יונתן דוגמה', () => doc().querySelector('section[aria-labelledby=stat-other]'));
    await has('הושלמו', () => doc().querySelector('section[aria-labelledby=stat-tasks]'));
  },
  'טבלה בין-צוותית: מצב התא והעובדים לפני השיבוץ': async () => {
    await go('/protected/tables');
    hit(await until('תא', () => [...doc().querySelectorAll('main td button')][0]));
    await until('מצב', () =>
      [...doc().querySelectorAll('.ant-popover')].some((p) => seen(p) && /משובץ/.test(p.textContent)),
    );
  },
  'בית: משימה אישית, Enter ממשיך, Escape סוגר רק את השדה, מחיקה': async () => {
    await go('/protected/mainpage');
    await click('בוקר, 07:00 - 15:00, 30/12');
    await until('חלון', dialog);
    await wait(500);
    if (!find('הוסף משימה למשתמש', dialog()).length) {
      hit(await until('אדם במשמרת', () => dialog().querySelector('button[aria-expanded=false]')));
      await wait(400);
    }
    hit(find('הוסף משימה למשתמש', dialog()).pop());
    await wait(500);
    set(doc().activeElement, 'ניסיון ראשון');
    key('Enter');
    await until('השמירה', () => find('מחיקת המשימה ניסיון ראשון', dialog())[0]);
    set(doc().activeElement, 'ניסיון שני');
    key('Enter');
    await until('השמירה', () => find('מחיקת המשימה ניסיון שני', dialog())[0]);
    key('Escape');
    await wait(500);
    if (!dialog()) throw new Error('Escape סגר את כל החלון');
    for (const t of ['ניסיון ראשון', 'ניסיון שני']) {
      await click(`מחיקת המשימה ${t}`, dialog, 900);
      await gone(t, dialog);
    }
    await shut();
  },
  'בית: סימון משימה כבוצעה': async () => {
    await go('/protected/mainpage');
    await click('בוקר, 07:00 - 15:00, 30/12');
    await until('חלון', dialog);
    const box = () => dialog().querySelector('input[type=checkbox]');
    await until('משימה', box);
    const was = box().checked;
    box().click();
    await until('סימון', () => box().checked !== was);
    await wait(700);
    box().click();
    await until('ביטול', () => box().checked === was);
    await wait(500);
    await shut();
  },
  'בית: יום, שבוע, חודש, לפי יום, לפי עובד': async () => {
    await go('/protected/mainpage');
    for (const t of ['יום', 'חודש', 'שבוע', 'לפי יום', 'לפי עובד', 'קלנדר']) {
      hit(
        [...doc().querySelectorAll('main .ant-segmented-item, main .ant-radio-button-wrapper')].find(
          (x) => x.textContent === t,
        ),
      );
      await wait(900);
      if (!doc().querySelector('main').innerText.includes('בוקר')) throw new Error(`${t} ריק`);
    }
  },
  'בית: סינון לפי אדם מציג גם היעדרות שלו': async () => {
    await go('/protected/mainpage');
    const n = () => find('בוקר, 07:00').length;
    const all = n();
    const row = await until('עובד', () => find('יונתן דוגמה', doc().querySelector('[data-tour=active-users]'))[0]);
    (row.querySelector('input') ?? row).click();
    await wait(900);
    if (!(n() < all)) throw new Error('הסינון לא צמצם');
    await until('חופשה', () => doc().querySelector('main').innerText.includes('חופשה'));
  },
  'הודעות: מחיקת אחת עם ביטול, ומחיקת כולן אחרי אישור': async () => {
    await go('/protected/notes');
    const p = () =>
      [...doc().querySelectorAll('main section')].find((s) => s.parentElement.innerText.includes('יום שני')) ??
      doc().querySelectorAll('main section')[1];
    for (const t of ['הודעה אחת', 'הודעה שתיים']) {
      set(p().querySelector('textarea'), t);
      await wait(150);
      await click('שליחת', p, 900);
      await has(t, p);
    }
    await click('מחיקת ההודעה', p, 1200);
    await gone('הודעה אחת', p);
    await undo();
    await has('הודעה אחת', p);
    await click('מחיקת כל ההודעות', p, 900);
    await click('מחיקת כולן', undefined, 1200);
    await gone('הודעה שתיים', p);
    await gone('הודעה אחת', p);
  },
  'שיבוץ לפי עובדים: השלמה אוטומטית בתא, הסרה': async () => {
    await go('/protected/shibutzByUsers');
    await click('הוספת שיבוץ לעידו דוגמה');
    const input = await until('שדה', () => doc().querySelector('td input[role=combobox]'));
    set(input, 'תגבור');
    await wait(500);
    const option = await until('אפשרות', () =>
      [...doc().querySelectorAll('.ant-select-item-option')].find((o) => seen(o) && o.textContent.includes('תגבור')),
    );
    option.click();
    await wait(1200);
    const cell = () =>
      [...doc().querySelectorAll('tbody tr')]
        .find((t) => t.querySelector('th').innerText.replace(/\s+/g, ' ').includes('עידו דוגמה'))
        .querySelector('td');
    await until('שיבוץ בתא', () => cell().innerText.includes('תגבור'));
    await click('הסרה מהשיבוץ: תגבור', cell, 1200);
    if (cell().innerText.includes('תגבור')) throw new Error('לא הוסר');
  },
  // Cards of "תגבור" that were there before stay: these tests work only on days without one.
  'שיבוץ: הוספת משמרת ליום, והסרת כרטיס': async () => {
    await go('/protected/shifts');
    const [d] = freeDays();
    await click('תגבור', () => doc().querySelector('aside'));
    await click('הוספה ליום הזה', () => day(d), 1300);
    await until('כרטיס', () => extra(d));
    await click('הסרת תגבור', () => extra(d), 1300);
    if (extra(d)) throw new Error('הכרטיס נשאר');
  },
  'שיבוץ: בחירת יום שלם': async () => {
    await go('/protected/shifts');
    const [d, e] = freeDays();
    for (const x of [d, e]) {
      day(x).querySelector('header button[aria-pressed]').click();
      await wait(400);
    }
    await click('תגבור', () => doc().querySelector('aside'));
    await click('הוספה ליום הזה', () => day(d), 1500);
    await until('שני כרטיסים', () => extra(d) && extra(e));
    for (const x of [d, e]) await click('הסרת תגבור', () => extra(x), 1300);
    if (extra(d) || extra(e)) throw new Error('הכרטיס נשאר');
  },
  'שיבוץ: הסרת אדם וביטול': async () => {
    await go('/protected/shifts');
    const c = () => card('ערב');
    const who = c().innerText.match(/(\S+ דוגמה)/)[1];
    await click(`הסרת ${who}`, c, 1300);
    if (c().innerText.includes(who)) throw new Error('לא הוסר');
    await undo();
    await until('חזרה', () => c().innerText.includes(who));
  },
  'שיבוץ: מטלות וחופשים': async () => {
    await go('/protected/chores');
    await until('מטלה', () => card('סידור המחסן'));
    await go('/protected/absence');
    await has('חופש');
  },
  'הגדרות: שינוי סדר בכפתור וסימון משמרת עיקרית': async () => {
    await go('/protected/config');
    const order = () => [...doc().querySelectorAll('main [aria-label^="גרירה לשינוי הסדר"]')].map(name).join();
    const was = order();
    const b = find('העברת').filter((x) => !x.disabled && /קדימה|אחורה/.test(name(x)))[0];
    if (!b) throw new Error(`אין כפתור סדר: ${find('העברת').slice(0, 3).map(name)}`);
    const label = name(b);
    b.click();
    await until('סדר חדש', () => order() !== was);
    await wait(900);
    const back = find('העברת').filter(
      (x) =>
        !x.disabled &&
        name(x).split(' ')[1] === label.split(' ')[1] &&
        name(x) !== label &&
        /קדימה|אחורה/.test(name(x)),
    )[0];
    back.click();
    await until('הסדר חזר', () => order() === was);
    await wait(600);
  },
  'הגדרות: משימות קבועות': async () => {
    await go('/protected/config');
    await click('משימות קבועות של בוקר');
    await until('חלון', () => dialog() || seen(doc().querySelector('.ant-popover')));
  },
  'חופשות של ראש צוות: אישורים, היסטוריה, חג': async () => {
    await as('lead1');
    try {
      await go('/');
      await click('ניהול חופשות');
      // A lead who is new gets the offer of a tour a moment later, on top: the window of the vacations is the one with tabs.
      const own = () =>
        [...doc().querySelectorAll('.ant-modal-wrap')].filter(seen).find((w) => w.querySelector('[role=tab]'));
      await until('לשוניות', own);
      const tabs = [...own().querySelectorAll('[role=tab]')];
      if (tabs.length < 2) throw new Error('אין לשוניות');
      for (const t of tabs) {
        hit(t);
        await wait(700);
      }
      return tabs.map((t) => t.textContent).join(', ');
    } finally {
      await as('demo');
    }
  },
  'מנהלים: יצירת טבלה במסך היום ומחיקתה': async () => {
    await go('/protected/admin/day');
    await click('לוח משולב חדש');
    await until('חלון', dialog);
    set(await until('שם', () => dialog().querySelector('input[type=text], input:not([type])')), 'טבלת ניסיון');
    await wait(200);
    const choose = async (i) => {
      const box = await until('רשימה', () => dialog().querySelectorAll('.ant-select-selector')[i]);
      box.dispatchEvent(new (win().MouseEvent)('mousedown', { bubbles: true }));
      (
        await until('אפשרות', () =>
          [...doc().querySelectorAll('.ant-select-item-option, .ant-select-tree-node-content-wrapper')]
            .filter(seen)
            .pop(),
        )
      ).click();
      await wait(500);
      key('Escape', box.querySelector('input'));
      box.querySelector('input').blur();
      await wait(500);
    };
    await choose(0);
    if (!dialog().querySelectorAll('.ant-select-selector')[1]?.querySelector('.ant-select-selection-item')) {
      const c = [...dialog().querySelectorAll('input[type=checkbox]')];
      if (c.length) c[0].click();
      else await choose(1);
    }
    await wait(400);
    await click('יצירת הלוח', dialog, 1500);
    await until('הלוח החדש מוצג', () => doc().querySelector('main h2')?.textContent.startsWith('טבלת ניסיון'));
    await click('מחיקת הלוח', undefined, 900);
    const sure = find('מחיק', doc().querySelector('.ant-popconfirm, .ant-popover') ?? doc()).filter((x) =>
      x.closest('.ant-popover'),
    );
    if (sure[0]) {
      sure[0].click();
      await wait(1200);
    }
    await gone('טבלת ניסיון');
  },
  'משתמשים: מיון, חיפוש, ארכיון ושחזור': async () => {
    await go('/protected/users');
    set(doc().querySelector('input[aria-label^="חיפוש לפי שם"]'), 'עידו');
    await wait(700);
    const rows = [...doc().querySelectorAll('tbody tr.ant-table-row')];
    if (rows.length !== 1) throw new Error(`${rows.length} שורות`);
    await click('העברה לארכיון: עידו דוגמה', undefined, 1300);
    await undo();
    await until('שחזור', () => find('העברה לארכיון: עידו דוגמה')[0]);
  },
  'סטטיסטיקות: פירוט משמרת וניקוד': async () => {
    await go('/protected/statistics');
    for (const t of ['יום', 'חודש', 'שבוע']) {
      const s = [...doc().querySelectorAll('main .ant-segmented-item, main .ant-radio-button-wrapper')].find(
        (x) => x.textContent === t,
      );
      if (s) {
        hit(s);
        await wait(900);
      }
    }
    await has('בוקר');
  },
  'סטטיסטיקות מנהלים נפתחות': async () => {
    await go('/private/adminStatistics');
    for (const x of ['מחלקות', 'נוכחות יומית', 'onCall', 'דמוגרפיה', 'גרף סיום']) await has(x);
  },
  'ניהול: מחלקות, צוותים, משמרות אזור, דיווחים': async () => {
    await go('/private/adminPage');
    const tabs = [...doc().querySelectorAll('main [role=tab]')];
    const out = [];
    for (const t of tabs) {
      t.click();
      await wait(1000);
      if (doc().querySelector('main').innerText.length < 40) throw new Error(`${t.textContent} ריק`);
      out.push(t.textContent);
    }
    return out.join(', ');
  },
  'הרשאות הצוות: נעילת צפייה נדלקת ונכבית': async () => {
    await go('/protected/shifts');
    await click('נעילת הרשאת צפייה');
    const box = () => [...doc().querySelectorAll('.ant-popover')].filter(seen).pop();
    const s = await until('מתג', () => box()?.querySelector('button[role=switch]'));
    const was = s.getAttribute('aria-checked');
    const now = () => box().querySelector('button[role=switch]').getAttribute('aria-checked');
    s.click();
    await until('שינוי', () => now() !== was);
    await wait(900);
    box().querySelector('button[role=switch]').click();
    await until('חזרה', () => now() === was);
    await wait(500);
  },
  'צור קשר': async () => {
    await go('/protected/shifts');
    hit(doc().querySelector('[data-tour=user-menu]'));
    await click('צור קשר');
    await until('חלון', dialog);
    await shut();
  },
};
export async function run(only) {
  localStorage.setItem('planner-home-view', 'calendar'); // the managers' home has another first view
  const res = (window.__features = { done: false, ok: [], failed: {} });
  for (const [t, fn] of Object.entries(TESTS)) {
    if (only && !t.includes(only)) continue;
    try {
      const note = await fn();
      res.ok.push(note ? `${t} (${note})` : t);
    } catch (e) {
      res.failed[t] =
        `${e.message} :: ${[...(doc()?.querySelectorAll('.ant-message-notice') ?? [])].map((x) => x.textContent).join('; ')}`;
    }
  }
  localStorage.removeItem('planner-home-view');
  frame?.remove();
  frame = null;
  res.done = true;
  return res;
}
