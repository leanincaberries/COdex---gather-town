// The 2D map as a screen of its own, beside Team and 3D office. The map itself is part of the office (office-3d/plan.js),
// whose own button (#flat) stays out of sight; this only decides which of the three is showing.
import { ready } from './scene.js';
const at = id => document.getElementById(id), flat = () => at('flat').getAttribute('aria-pressed') === 'true';
const LOOKS = ['eyes', 'follow', 'overview']; let look = document.body.dataset.start === 'office' ? 'follow' : 'overview';   // the 3D view to go back to
let want = '';   // 'map' or '3d', until the office has loaded and shows it
function sync() {
  if (want && ready()) { const w = want; want = ''; if (w === 'map' ? !flat() : flat()) at(w === 'map' ? 'flat' : look).click(); }
  const office = document.body.dataset.view === 'office', map = want ? want === 'map' : flat();
  document.body.dataset.flat = office && map ? 'on' : ''; at('to-map').setAttribute('aria-pressed', String(office && map)); at('to-office').setAttribute('aria-pressed', String(office && !map));
  if (want) setTimeout(sync, 150);
}
const show = w => { want = document.body.dataset.view === 'office' ? w : ''; sync(); };
at('to-map').addEventListener('click', () => { at('to-office').click(); show('map'); });
at('to-office').addEventListener('click', () => show('3d'));
at('to-team').addEventListener('click', () => { want = ''; });
const seen = new MutationObserver(() => { look = LOOKS.find(k => at(k).getAttribute('aria-pressed') === 'true') ?? look; }); for (const k of LOOKS) seen.observe(at(k), { attributeFilter: ['aria-pressed'] });
new MutationObserver(sync).observe(document.body, { attributeFilter: ['data-view'] }); new MutationObserver(sync).observe(at('flat'), { attributeFilter: ['aria-pressed'] }); sync();
