/* Checks every page at eight widths. In the site, signed in, run in the console:
   (await import('/tests/browser/sizes.js')).run(['/', '/protected/shifts'])   The result is in window.__sizes. */
export const WIDTHS = [2560, 1920, 1440, 1280, 1024, 768, 390, 320];
const HEIGHT = { 390: 844, 320: 640, 768: 1024 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const name = (el) =>
  (el.getAttribute('aria-label') || el.textContent || el.id || el.className || el.tagName)
    .toString()
    .trim()
    .slice(0, 40);
const scrolls = (el, win) => {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const s = win.getComputedStyle(p);
    if (/(auto|scroll|hidden|clip)/.test(s.overflowX) && p !== win.document.body && p !== win.document.documentElement)
      return true;
  }
  return false;
};
export function check(win, width) {
  const d = win.document;
  const out = [];
  d.getAnimations().forEach((x) => {
    try {
      x.finish();
    } catch {
      /* one that never ends */
    }
  });
  const down = d.documentElement.scrollHeight - d.documentElement.clientHeight;
  if (width >= 1280 && down > 1) out.push('page scrolls down by ' + down);
  const over = d.documentElement.scrollWidth - d.documentElement.clientWidth;
  if (over > 1) out.push('page scrolls sideways by ' + over);
  // The name of a shift on the hours board is whole, also when it stands on its side.
  for (const b of d.querySelectorAll('button[data-room]')) {
    const n = b.querySelector('strong')?.getBoundingClientRect();
    const r = b.getBoundingClientRect();
    if (n && (n.top < r.top - 2 || n.bottom > r.bottom + 2 || n.left < r.left - 2 || n.right > r.right + 2))
      out.push('shift name is cut: ' + name(b));
    if (!/^up/.test(b.dataset.fit) && b.scrollWidth > b.clientWidth + 2) out.push('shift hours are cut: ' + name(b));
  }
  for (const el of d.querySelectorAll('#root *')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const s = win.getComputedStyle(el);
    if (s.visibility === 'hidden') continue;
    if ((r.right > width + 1 || r.left < -1) && !scrolls(el, win) && (over > 1 || s.position !== 'absolute'))
      out.push('outside the screen: ' + name(el));
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (
      text &&
      el.scrollWidth > el.clientWidth + 2 &&
      /(hidden|clip)/.test(s.overflowX) &&
      s.display !== 'inline' &&
      r.width > 1
    )
      out.push('cut text: ' + name(el));
    // On a computer the site keeps the small letters of the original (9.8px and up). On a tablet and a phone nothing is under 12px.
    if (text && parseFloat(s.fontSize) < (width >= 1200 ? 9.5 : 12))
      out.push('small text ' + s.fontSize + ': ' + name(el));
    if (
      el.matches('button, a[href], [role=button], input:not([type=checkbox]):not([type=radio]), select') &&
      s.display !== 'inline' &&
      !el.matches('.ant-switch') &&
      !(el.tagName === 'INPUT' && el.closest('.ant-select, .ant-input-affix-wrapper, .ant-picker, .ant-input-number'))
    ) {
      const min = width <= 1024 ? 44 : 24;
      if (r.height < min - 0.6 || r.width < Math.min(min, 24))
        out.push('small target ' + Math.round(r.width) + 'x' + Math.round(r.height) + ': ' + name(el));
    }
  }
  return [...new Set(out)];
}
// Names are fitted after a drawing, and a hidden frame draws seldom. The check waits for three drawings (4 seconds at most),
// and something cut is reported only if it is still cut 4 seconds later.
const drawn = (win) =>
  Promise.race([
    wait(4000),
    (async () => {
      for (let i = 0; i < 3; i++) await new Promise((r) => win.requestAnimationFrame(r));
    })(),
  ]);
export async function run(paths, at = 4) {
  const res = (window.__sizes = { done: false, pages: {} });
  const queue = [...paths];
  const worker = async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      const f = document.createElement('iframe');
      f.style.cssText = 'position:fixed;top:0;left:0;height:900px;opacity:0;pointer-events:none;border:0;width:1440px';
      f.src = p;
      document.body.append(f);
      for (let i = 0; i < 60; i++) {
        await wait(250);
        const d = f.contentDocument;
        if (d && d.querySelector('h1') && !d.querySelector('[aria-busy=true]')) break;
      }
      await wait(600);
      res.pages[p] = { title: f.contentDocument.title, found: {} };
      for (const w of WIDTHS) {
        f.style.width = w + 'px';
        f.style.height = (HEIGHT[w] || 900) + 'px';
        await wait(450);
        await drawn(f.contentWindow);
        let bad = check(f.contentWindow, w);
        if (bad.some((x) => /cut/.test(x))) {
          await wait(4000);
          bad = check(f.contentWindow, w);
        }
        if (bad.length)
          res.pages[p].found[w] = [
            ...bad.filter((x) => !x.startsWith('small target')),
            ...bad.filter((x) => x.startsWith('small target')).slice(0, 12),
          ];
      }
      f.remove();
    }
  };
  await Promise.all(Array.from({ length: at }, worker));
  res.done = true;
  return res;
}
/** One line for a problem, with the widths where it happens. */
export const summary = () => {
  const o = {};
  for (const [p, { found }] of Object.entries(window.__sizes.pages))
    for (const [w, l] of Object.entries(found)) for (const t of l) (o[p + ' ' + t] ??= []).push(w);
  return {
    done: window.__sizes.done,
    pages: Object.keys(window.__sizes.pages).length,
    problems: Object.entries(o).map(([k, v]) => k + ' @' + v.join(',')),
  };
};
