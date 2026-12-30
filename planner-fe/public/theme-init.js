/* Runs before the first paint, so the page never flashes in the wrong theme. The choice belongs to the device, not to an account. */
(function () {
  var saved = null;
  try { saved = localStorage.getItem('planner-theme'); } catch (e) { /* storage may be blocked */ }
  var dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="color-scheme"]').content = dark ? 'dark' : 'light';
  var strong = null;
  try { strong = localStorage.getItem('planner-contrast'); } catch (e) { /* storage may be blocked */ }
  document.documentElement.dataset.contrast = (strong ? strong === 'high' : matchMedia('(prefers-contrast: more)').matches) ? 'high' : 'normal';
})();
