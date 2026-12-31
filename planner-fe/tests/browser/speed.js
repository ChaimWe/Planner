/* Counts how many parts and elements of the page are drawn again for one small action. A click on one card should not draw the whole board.
   It counts and does not time, so a slow computer and a fast one give the same answer. Changes nothing in the data.
   In the site (npm start), signed in as a team lead, run in the console:
   await (await import('/tests/browser/speed.js')).run()   The result is in window.__speed. */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (find) => {
  for (let i = 0; i < 100; i += 1) {
    const found = find();
    if (found) return found;
    await wait(100);
  }
  throw new Error('not found: ' + find);
};
const $ = (s) => document.querySelector(s);
const go = async (path, ready) => {
  history.pushState(null, '', path);
  dispatchEvent(new PopStateEvent('popstate', { state: null }));
  await until(() => $(ready));
  // The part outside the screen, and what is read ahead.
  await wait(1500);
};
const press = (key) =>
  document.activeElement.dispatchEvent(
    new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true }),
  );

/** React reports every change of the page to this hook; the development server always puts it there. */
const count = async (action) => {
  const hook = window.__REACT_DEVTOOLS_GLOBAL_HOOK__;
  if (!hook) throw new Error('Run it on the development server (npm start), not on a built site.');
  const before = hook.onCommitFiberRoot;
  let drawn = 0;
  const walk = (first) => {
    for (let f = first; f; f = f.sibling) {
      // A part or an element that was made again has new props, also when nothing in them changed.
      if (!f.alternate || f.alternate.memoizedProps !== f.memoizedProps) drawn += 1;
      // The same child as before: nothing under it was drawn.
      if (!f.alternate || f.alternate.child !== f.child) walk(f.child);
    }
  };
  hook.onCommitFiberRoot = (...args) => {
    walk(args[1].current.child);
    return before?.apply(hook, args);
  };
  try {
    action();
    await wait(500);
  } finally {
    hook.onCommitFiberRoot = before;
  }
  return drawn;
};

/** What each action may draw at most: about one and a half times what it draws today, with the made-up data. */
const ACTIONS = [
  {
    name: 'board: pick a card',
    path: '/protected/shifts',
    ready: '[data-tour=assign-select]',
    act: () => $('[data-tour=assign-select]').click(),
    after: () => $('[data-tour=assign-select]').click(),
    most: 80,
  },
  {
    name: 'workers table: arrow',
    path: '/protected/shibutzByUsers',
    ready: '[data-cell="1|1"]',
    before: () => $('[data-cell="1|1"]').focus(),
    act: () => press('ArrowDown'),
    most: 620,
  },
  {
    name: 'spreadsheet: arrow down',
    path: '/protected/excel',
    ready: '[data-at="1|1"]',
    before: () => $('[data-at="1|1"]').focus(),
    act: () => press('ArrowDown'),
    most: 670,
  },
  {
    name: 'spreadsheet: arrow sideways',
    path: '/protected/excel',
    ready: '[data-at="1|1"]',
    before: () => $('[data-at="1|1"]').focus(),
    act: () => press('ArrowLeft'),
    most: 580,
  },
];
export async function run() {
  const start = location.pathname;
  const out = [];
  for (const a of ACTIONS) {
    await go(a.path, a.ready);
    a.before?.();
    await wait(400);
    const drawn = await count(a.act);
    a.after?.();
    out.push({ action: a.name, drawn, most: a.most, ok: drawn > 0 && drawn <= a.most });
  }
  history.pushState(null, '', start);
  dispatchEvent(new PopStateEvent('popstate', { state: null }));
  window.__speed = out;
  return out;
}
