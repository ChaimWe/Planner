/* Two windows of the same browser: a change in one is seen in the other, and signing out clears both. Local copy only. On /privacy:
   (await import('/tests/browser/twoTabs.js')).run()   Read the console, then see that this window is at the sign-in page. */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const call = async (method, url, body) => {
  const r = await fetch(`/api${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Planner': '1' },
    body: body && JSON.stringify(body),
  });
  return { status: r.status, data: await r.json().catch(() => null) };
};
const until = async (test, ms = 15000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    try {
      if (await test()) return Date.now() - t;
    } catch {
      /* the page is still loading */
    }
    await wait(100);
  }
  return false;
};
const tab = (path) => {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;top:0;left:0;height:900px;width:1440px;opacity:0;pointer-events:none;border:0';
  f.src = path;
  document.body.append(f);
  return f;
};
const button = (d, text) =>
  [...d.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent).trim().includes(text));
export async function run() {
  const out = {};
  // Only an admin may delete a kind of shift: what the last run left in the archive goes first.
  await call('POST', '/auth/logout', {});
  await call('POST', '/auth/local', { username: 'demo' });
  await call('PUT', '/me/role', { role: 'admin' });
  for (const s of (await call('GET', '/shifts?archived=true')).data)
    if (s.archivedAt && /^חי \d+$/.test(s.title)) await call('DELETE', `/shifts/${s.id}`);
  await call('POST', '/auth/logout', {});
  await call('POST', '/auth/local', { username: 'lead1' });
  const me = (await call('GET', '/me')).data;
  const team = me.roles && (await call('GET', '/teams')).data[0];
  const [a, b] = [tab('/protected/shifts'), tab('/protected/config')];
  out.opened = [
    await until(() => a.contentDocument.querySelector('article')),
    await until(() => b.contentDocument.querySelector('article')),
  ];
  const title = `חי ${Date.now() % 1000}`;
  const made = await call('POST', '/shifts', {
    title,
    kind: 'shift',
    color: '#23d4d4',
    startTime: '10:00',
    endTime: '12:00',
    teams: [team.id],
    weekdays: [0, 1, 2, 3, 4, 5, 6],
  });
  out.created = made.status;
  out.seenOnBoardMs = await until(() => a.contentDocument.body.textContent.includes(title));
  out.seenInSettingsMs = await until(() => b.contentDocument.body.textContent.includes(title));
  await call('PUT', `/shifts/${made.data.id}/archived`, { archived: true });
  out.goneFromBoardMs = await until(() => !a.contentDocument.body.textContent.includes(title));
  // Signing out sends every window to the sign-in page, this one too: so the result is written to the console first.
  console.log('two windows', JSON.stringify(out));
  [...a.contentDocument.querySelectorAll('nav button')].pop().click();
  await until(() => button(a.contentDocument, 'התנתקות'));
  button(a.contentDocument, 'התנתקות').click();
}
