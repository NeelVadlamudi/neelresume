{
const $ = id => document.getElementById(id);
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- the board, and the three ways to break it ---------- */
const day = (s, year = true) => new Date(s.slice(0, 10) + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', ...(year && { year: 'numeric' }) });
const CALM = $('status').textContent, picks = [...document.querySelectorAll('[data-break]')];
let good = null, steps = 0;

function board(d) {
  const ls = d.lines.map(l => ({ ...l, v: l.late / l.compared })).sort((a, b) => b.v - a.v), top = ls[0];
  good = d;
  $('lines').replaceChildren(...ls.map(l => {
    const r = make('li'); r.dataset.name = l.name; r.style.setProperty('--w', l.v / top.v * 100 + '%');
    r.append(make('span', '', l.name), make('i'), make('b', '', Check.pct(l.v))); return r;
  }));
  $('reading').textContent = `${Check.n(d.compared)} runs, ${day(d.from, d.from.slice(0, 4) !== d.to.slice(0, 4))} to ${day(d.to)}.`;
}

// Shows the refused values as hatched bars with the number struck out. The good bars never change.
function mark(bad) {
  const top = Math.max(...good.lines.map(l => l.late / l.compared));
  for (const row of $('lines').children) {
    const was = good.lines.find(l => l.name === row.dataset.name), now = bad && bad.lines.find(l => l.name === was.name);
    row.classList.remove('hit'); row.style.removeProperty('--bad'); row.querySelector('s')?.remove();
    if (!bad || (now && now.late === was.late)) continue;
    const v = now ? now.late / now.compared : 0, s = make('s', '', now ? Check.pct(v) : 'missing');
    row.classList.add('hit'); row.style.setProperty('--bad', Math.min(100, v / top * 100) + '%');
    row.lastChild.prepend(s);
  }
}
function lights(at, seen) {
  [...$('checks').children].forEach((li, i) => {
    li.className = i === at && seen >= i ? 'stop' : seen >= i && i < at ? '' : 'skipd';
    li.lastChild.textContent = i === at && seen >= i ? 'Stopped it' : seen >= i && i < at ? 'Passed' : seen >= at ? 'Not needed' : 'Checking';
  });
}
function tamper(kind) {
  clearTimeout(steps);
  picks.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.break === kind)));
  if (!kind) { mark(null); lights(9, 9); $('status').textContent = CALM; return; }
  const bad = Check.breaks[kind](good), r = Check.run(bad);
  mark(bad);
  const end = () => {
    lights(r.at, 9);
    $('status').textContent = (kind === 'swap' ? 'Only the last check caught it, because every total still adds up. ' : '') + r.why + ' The board keeps the good numbers.';
  };
  if (still) return end();
  let i = -1;
  const tick = () => { if (i >= r.at) return end(); lights(r.at, i); i++; steps = setTimeout(tick, 260); };
  tick();
}
picks.forEach(b => b.addEventListener('click', () => good && tamper(b.getAttribute('aria-pressed') === 'true' ? null : b.dataset.break)));

const NAMES = { 'Green-B': 'Green Line B', 'Green-C': 'Green Line C', 'Green-D': 'Green Line D', 'Green-E': 'Green Line E', Mattapan: 'Mattapan Line' };
function fromLive(j) {
  const tile = j.tiles.find(t => t.id === 'late_trip_share'), win = j.meta.service_date_window;
  return { read_on: j.meta.pulled_at_utc, from: win.first, to: win.last, late: tile.late_trips, compared: tile.trips_compared,
    lines: j.lines.filter(l => l.trips_compared).map(l => ({ name: NAMES[l.route_id] || l.route_id + ' Line', late: l.late_trips, compared: l.trips_compared, share: l.late_trip_share })) };
}
fetch('data/lantern.json').then(r => r.json()).then(d => {
  board(d);
  // The live reading replaces the saved one only if it passes the same checks, and never under a visitor's hands.
  const live = () => fetch('https://neelvadlamudi.github.io/lantern/data/board_data.json').then(r => r.json()).then(j => {
    const now = fromLive(j);
    if (now.from && now.to && Check.run(now).ok && !picks.some(b => b.getAttribute('aria-pressed') === 'true')) board(now);
  }).catch(() => {}); // unreachable: the saved reading stays
  addEventListener('load', () => setTimeout(live, 600), { once: true });
  if (document.readyState === 'complete') setTimeout(live, 600);
}).catch(() => {});

/* ---------- projects: one case study at a time ---------- */
const tales = [...document.querySelectorAll('.story')], covers = [...document.querySelectorAll('.cover')];
function open(id, go) {
  const s = $(id); if (!s || !s.classList.contains('story')) return false;
  tales.forEach(t => { t.hidden = t !== s; });
  covers.forEach(c => { if (c.hash === '#' + id) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current'); });
  if (go) { s.scrollIntoView({ block: 'start' }); s.querySelector('h3').focus({ preventScroll: true }); }
  return true;
}
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#s-"]'); if (a && open(a.hash.slice(1), true)) { e.preventDefault(); history.replaceState(null, '', a.hash); } });
if (!open(location.hash.slice(1), true)) open(tales[0].id);
addEventListener('hashchange', () => open(location.hash.slice(1), true));

/* ---------- the note search ---------- */
const NOTES = [
  ['Baby born at 2:10 am. Placenta came out whole. ', 'Uterus still soft', ' after massage. Medicine given to help it tighten.', 'the womb stayed soft.', 'It has to tighten after birth to slow the bleeding.'],
  ['Baby born at 2:35 pm with some help. Uterus is firm. Steady bleeding seen. ', 'Deep tear found', ' and stitched the same hour.', 'a tear.', 'The womb is fine, but the bleeding won’t stop until the tear is stitched.'],
  ['Baby born at 9:50 pm. Still bleeding one hour later. Scan shows a ', 'piece of placenta left inside', '. Removed the same night.', 'tissue left inside.', 'The womb can’t close fully until the piece is out.']];
const np = [...document.querySelectorAll('#notes .picks button')];
np.forEach((b, i) => b.addEventListener('click', () => {
  np.forEach(x => x.setAttribute('aria-pressed', String(x === b))); const [a, m, z, c, w] = NOTES[i], n = $('note');
  n.classList.remove('go'); n.replaceChildren(a, make('mark', '', m), z); void n.offsetWidth; n.classList.add('go');
  $('cause').replaceChildren(make('b', '', `Possible cause: ${c} `), w);
}));

// Paper can't be tapped, so printing opens everything.
addEventListener('beforeprint', () => { document.querySelectorAll('details').forEach(d => { d.open = true; }); tales.forEach(t => { t.dataset.was = t.hidden ? 1 : ''; t.hidden = false; }); });
addEventListener('afterprint', () => tales.forEach(t => { t.hidden = !!t.dataset.was; }));

/* ---------- skills board ---------- */
const PLACES = ['Brigham', 'South Carolina', 'HDFC Bank', 'UMBC', 'Projects'];
const SKILLS = [
  ['Python', { 0: 'Studies of births and bleeding after birth.', 2: 'Checks on 500,000+ money records a day.', 3: 'Repeated a published AI study to see if it held.', 4: 'Every project on this page.' }],
  ['SQL', { 0: 'Pulls the medical records each study needs.', 2: 'Compared 8 bank systems with each other.', 4: 'The calculations behind the Boston train board.' }],
  ['Spark, Databricks', { 1: 'Cut one research job from 14 hours to 8.', 4: 'Campus shuttle: 3.75M+ rows of simulated rides.' }],
  ['dbt, DuckDB', { 4: 'The train board: 685 checks, every morning.' }],
  ['Medical text (NLP)', { 0: 'A search across 40,000+ clinical notes for possible causes of bleeding.' }],
  ['PyTorch', { 3: 'Retested an AI model that does advanced math.' }],
  ['Machine learning', { 4: 'The hospital bed forecast, and the study of tired pitchers.' }],
  ['AI agents (LLM)', { 4: 'An assistant that looks up CDC data before it answers.' }],
  ['R', { 0: 'Study analyses, alongside Python.' }],
  ['Azure, Kubernetes', { 1: 'One shared online workspace for a five-agency team, up 99.7% of the time.' }],
  ['Power BI, Excel', { 0: 'Charts and live demos for physicians.', 2: 'Reports for 50+ branches.', 3: 'The equipment checkout tracker for the recreation center.' }],
  ['Testing and rollout', { 2: 'Tested new software with users and two outside companies, then approved the launch.', 4: 'The checks that stop a bad train board.' }]];
window.SKILL_DATA = { PLACES, SKILLS };
const grid = $('board'); let on = null;
grid.append(make('div', 'h'), ...PLACES.map(p => make('div', 'h', p)));
function pick(b, s, p, text) {
  if (on) on.setAttribute('aria-pressed', 'false');
  on = b; b.setAttribute('aria-pressed', 'true');
  $('proof').replaceChildren(make('b', '', `${s}, ${p === 4 ? 'my projects' : PLACES[p]}. `), text);
}
for (const [s, uses] of SKILLS) {
  grid.append(make('div', 's', s));
  PLACES.forEach((p, i) => {
    const c = make('div', 'c');
    if (uses[i]) { const b = make('button'); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', `${s}, ${p}`); b.addEventListener('click', () => pick(b, s, i, uses[i])); c.append(b); if (s.startsWith('Medical')) pick(b, s, i, uses[i]); }
    grid.append(c);
  });
}
}
