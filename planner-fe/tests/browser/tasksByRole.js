/* Adds and deletes a personal task by clicking, once in every role that may. Local copy, made-up data. On /privacy:
   (await import('/tests/browser/tasksByRole.js')).run()   The result is in window.__tasks. */
const TASKS = 'בית: משימה אישית';
const send = (method, url, body) =>
  fetch(`/api${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Planner': '1' },
    body: JSON.stringify(body),
  });
export async function run(roles = ['teamLead', 'departmentLead', 'departmentHead', 'seniorManager', 'admin']) {
  const res = (window.__tasks = { done: false });
  const features = await import('/tests/browser/features.js');
  await send('POST', '/auth/local', { username: 'demo' });
  for (const role of roles) {
    await send('PUT', '/me/role', { role });
    localStorage.setItem('planner-home-view', 'calendar');
    const r = await features.run(TASKS);
    res[role] = r.ok.length === 1 ? 'ok' : r.failed;
  }
  res.done = true;
  return res;
}
