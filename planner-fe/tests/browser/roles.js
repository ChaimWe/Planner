/* Opens every page as every made-up role and tells where each one ended. Local copy only. In the console, on /privacy:
   (await import('/tests/browser/roles.js')).run(['worker1', 'viewer'])   The result is in window.__roles. */
const PATHS = [
  '/',
  '/duty',
  '/my-data',
  '/protected/mainpage',
  '/protected/shifts',
  '/protected/chores',
  '/protected/absence',
  '/protected/shibutzByUsers',
  '/taskAssigner/chores',
  '/protected/excel',
  '/protected/config',
  '/protected/users',
  '/protected/statistics',
  '/protected/tables',
  '/protected/duty',
  '/protected/notes',
  '/protected/admin/day',
  '/private/adminPage',
  '/private/adminStatistics',
  '/no-such-page',
];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (url, body) =>
  fetch(`/api${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Planner': '1' },
    body: JSON.stringify(body),
  });
const open = async (path) => {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;top:0;left:0;height:900px;width:1440px;opacity:0;pointer-events:none;border:0';
  f.src = path;
  document.body.append(f);
  for (let i = 0; i < 48; i++) {
    await wait(250);
    const d = f.contentDocument;
    if (d?.querySelector('h1') && !d.querySelector('[aria-busy=true], [role=status] .ant-spin')) break;
  }
  await wait(500);
  const d = f.contentDocument;
  const out = [
    f.contentWindow.location.pathname,
    d.querySelector('h1')?.textContent ?? 'NO HEADING',
    [...d.querySelectorAll('[role=alert], .ant-alert-error')].map((x) => x.textContent.slice(0, 60)).join('; '),
  ]
    .filter(Boolean)
    .join(' | ');
  f.remove();
  return out;
};
export async function run(names) {
  const res = (window.__roles = { done: false });
  // "demo:viewer" signs in as demo and then chooses that role.
  for (const who of names) {
    const [username, role] = who.split(':');
    await post('/auth/logout', {});
    const s = await post('/auth/local', { username });
    await fetch('/api/me/consent', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Planner': '1' },
      body: JSON.stringify({ version: '2026-12-30' }),
    });
    if (role)
      await fetch('/api/me/role', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-Planner': '1' },
        body: JSON.stringify({ role }),
      });
    const me = await (await fetch('/api/me')).json();
    const all = (res[who] = { status: s.status, role: me.role, pages: {} });
    const queue = [...PATHS];
    await Promise.all(
      [1, 2, 3, 4].map(async () => {
        for (let p = queue.shift(); p; p = queue.shift()) all.pages[p] = await open(p);
      }),
    );
  }
  res.done = true;
  return res;
}
