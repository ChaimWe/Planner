/* Measures what a script can: contrast on the real background, names, labels, headings, ids. Local copy, signed in, in the console:
   (await import('/tests/browser/a11y.js')).run(['/', '/protected/shifts'])   The result is in window.__a11y. It does not replace a person with a screen reader. */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// A canvas turns any way of writing a colour (color-mix, oklch) into red, green, blue.
const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', {
  willReadFrequently: true,
});
const seen = new Map();
const rgba = (s) => {
  if (!seen.has(s)) {
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = s;
    pen.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
    seen.set(s, [r, g, b, a / 255]);
  }
  return [...seen.get(s)];
};
const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
const lum = (c) => {
  const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const say = (el) =>
  (el.getAttribute('aria-label') || el.textContent || el.id || String(el.className) || el.tagName).trim().slice(0, 40);
const named = (el, d) =>
  Boolean(
    el.getAttribute('aria-label')?.trim() ||
    el
      .getAttribute('aria-labelledby')
      ?.split(' ')
      .some((i) => d.getElementById(i)?.textContent.trim()) ||
    el.textContent.trim() ||
    el.title ||
    el.querySelector('img[alt]:not([alt=""]), [aria-label]') ||
    el.labels?.length,
  );
export function check(win) {
  const d = win.document;
  const out = [];
  for (const a of d.getAnimations())
    try {
      a.finish();
    } catch {
      /* one that never ends */
    }
  const base = rgba(win.getComputedStyle(d.body).backgroundColor);
  const back = (el) => {
    const stack = [];
    for (let p = el; p; p = p.parentElement) {
      const s = win.getComputedStyle(p);
      if (s.backgroundImage !== 'none') return null;
      const c = rgba(s.backgroundColor);
      if (c[3]) stack.push(c);
      if (c[3] === 1) break;
    }
    return stack.reduceRight((under, c) => over(c, under), base[3] ? base : [255, 255, 255, 1]);
  };
  for (const el of d.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    const s = win.getComputedStyle(el);
    if (
      r.width < 2 ||
      r.height < 2 ||
      s.visibility === 'hidden' ||
      s.display === 'none' ||
      (el.closest('[aria-hidden=true]') && !el.matches('button, a[href], input'))
    )
      continue;
    const off = el.closest('[disabled], [aria-disabled=true], .ant-select-disabled, .ant-switch-disabled');
    if (!off && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) {
      const bg = back(el);
      let fade = 1;
      for (let p = el; p; p = p.parentElement) fade *= Number(win.getComputedStyle(p).opacity);
      if (bg) {
        const c = rgba(s.color);
        c[3] *= fade;
        const x = ratio(over(c, bg), bg);
        const big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && Number(s.fontWeight) >= 700);
        if (x < (big ? 3 : 4.5) - 0.02) out.push(`contrast ${x.toFixed(2)}: ${say(el)}`);
      }
    }
    if (
      el.matches('button, a[href], [role=button], [role=tab], [role=switch], [role=checkbox], [role=img]') &&
      !named(el, d)
    )
      out.push(`no name: ${el.outerHTML.slice(0, 90)}`);
    if (el.matches('input:not([type=hidden]), select, textarea') && !el.closest('[aria-hidden=true]') && !named(el, d))
      out.push(`no label: ${el.outerHTML.slice(0, 110)}`);
    if (el.matches('img:not([alt])')) out.push(`no alt: ${el.src}`);
    if (el.matches('[onclick], .clickable') && !el.matches('button, a')) out.push(`click without a role: ${say(el)}`);
    if (el.matches('[aria-hidden=true] :is(button, a[href], input):not([tabindex="-1"])'))
      out.push(`focus inside hidden: ${say(el)}`);
    if (el.matches(':is(button, a[href]) :is(button, a[href])')) out.push(`button inside a button: ${say(el)}`);
  }
  const ids = [...d.querySelectorAll('[id]')].map((e) => e.id);
  for (const i of new Set(ids.filter((x, n) => ids.indexOf(x) !== n))) out.push(`id used twice: ${i}`);
  const h = [...d.querySelectorAll('h1, h2, h3, h4')].map((e) => Number(e.tagName[1]));
  if (h.filter((x) => x === 1).length !== 1) out.push(`h1 count ${h.filter((x) => x === 1).length}`);
  h.forEach((x, i) => {
    if (i && x > h[i - 1] + 1) out.push(`heading jumps from h${h[i - 1]} to h${x}`);
  });
  if (d.documentElement.lang !== 'he' || d.documentElement.dir !== 'rtl') out.push('language or direction missing');
  if (!d.querySelector('main')) out.push('no main area');
  if (!d.title) out.push('no title');
  return [...new Set(out)];
}
/** The colours of the original do not reach AA. `strong` measures the high-contrast mode, which must. */
export async function run(paths, strong = true) {
  const before = localStorage.getItem('planner-contrast');
  localStorage.setItem('planner-contrast', strong ? 'high' : 'normal');
  const res = (window.__a11y = { done: false, pages: {} });
  const queue = [...paths];
  await Promise.all(
    [1, 2, 3, 4].map(async () => {
      for (let p = queue.shift(); p; p = queue.shift()) {
        const f = document.createElement('iframe');
        f.style.cssText =
          'position:fixed;top:0;left:0;height:900px;width:1440px;opacity:0;pointer-events:none;border:0';
        f.src = p;
        document.body.append(f);
        for (let i = 0; i < 60; i++) {
          await wait(250);
          const d = f.contentDocument;
          if (d?.querySelector('h1') && !d.querySelector('[aria-busy=true]')) break;
        }
        await wait(1200);
        res.pages[p] = {
          theme: f.contentDocument.documentElement.dataset.theme ?? '',
          found: check(f.contentWindow).slice(0, 25),
        };
        f.remove();
      }
    }),
  );
  if (before === null) localStorage.removeItem('planner-contrast');
  else localStorage.setItem('planner-contrast', before);
  res.done = true;
  return res;
}
