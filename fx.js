// Page effects. Everything here is an extra: with this file missing, all text and links still work.
{
const all = (s, r = document) => [...r.querySelectorAll(s)], one = (s, r = document) => r.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const once = (els, act, o = { threshold: 0.25 }) => { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); act(e.target); } }), o); els.forEach(e => io.observe(e)); };

/* charts draw themselves the first time they are seen */
document.documentElement.classList.add('fx');
once(all('.viz,.lines,.rows,.plate,.flow,.bars'), e => e.classList.add('seen'), { threshold: 0.12 });
once(all('.pipe'), e => e.classList.add('seen'), { threshold: 0, rootMargin: '0px 0px -40px' });

/* numbers count up */
once(all('[data-to]'), el => {
  const to = +el.dataset.to, dec = +(el.dataset.dec || 0), end = el.dataset.end || '', show = v => { el.textContent = (el.dataset.pre || '') + v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + end; };
  if (calm) return; const t0 = performance.now();
  (function tick(t) { const p = Math.max(0, Math.min(1, (t - t0) / 1300)), k = 1 - (1 - p) ** 4; show(to * k); if (p < 1) requestAnimationFrame(tick); })(t0); setTimeout(() => show(to), 1500); // the true number always lands, even where animation is frozen
}, { threshold: 0.6 });

/* light follows the pointer across the iron */
if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', e => { const p = e.target.closest?.('.plate,.viz,.stat'); if (!p) return; const r = p.getBoundingClientRect(); p.style.setProperty('--mx', e.clientX - r.left + 'px'); p.style.setProperty('--my', e.clientY - r.top + 'px'); }, { passive: true });

/* where you are */
const links = all('.bar nav a'), seam = one('.seam');
addEventListener('scroll', () => { const h = document.documentElement; seam.style.transform = `scaleX(${h.scrollTop / Math.max(1, h.scrollHeight - innerHeight)})`; }, { passive: true });
const spy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => { const here = a.hash === '#' + (e.target.dataset.nav || e.target.id); if (here) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }); }), { rootMargin: '-45% 0px -50% 0px' });
all('main > section').forEach(s => spy.observe(s));

/* November, replayed */
{
  const days = all('#days li'), stages = all('#flow li'), say = one('#nov'), btn = one('#replay'), rest = say.textContent; let t = 0;
  const clear = () => stages.forEach(s => s.classList.remove('hot', 'hit'));
  const day = k => {
    clear(); const d = days[k];
    if (!d) { say.textContent = rest; btn.disabled = false; stages[3].classList.add('hit'); return; }
    let i = 0; const good = k === 0, stop = good ? 4 : 3;
    const go = () => {
      stages.forEach((s, j) => s.classList.toggle('hot', j === i));
      if (i === stop) { d.className = good ? 'ok' : 'bad'; if (!good) { stages[3].classList.remove('hot'); stages[3].classList.add('hit'); } say.textContent = good ? 'November 12. Every check passes, and the board updates.' : `November ${12 + k}. My checks stop it. Visitors still see November 12.`; t = setTimeout(day, k < 3 ? 900 : 380, k + 1); }
      else { i++; t = setTimeout(go, k < 3 ? 230 : 70); }
    };
    go();
  };
  btn.addEventListener('click', () => { clearTimeout(t); if (calm) { say.textContent = 'November 12 passed. From the 13th to the 23rd, my checks stopped every update. Visitors kept seeing November 12.'; return; } btn.disabled = true; days.forEach(d => { d.className = ''; }); day(0); });
}

/* skill map: skills on both sides, places in the middle, wires between them */
{
  const box = one('#map'), svg = one('svg', box), proof = one('#proof'), { PLACES, SKILLS } = window.SKILL_DATA, NS = 'http://www.w3.org/2000/svg';
  const mk = (cls, text, x, k, n) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; b.style.gridColumn = x; b.style.gridRow = `${k}/span ${n}`; b.setAttribute('aria-pressed', 'false'); box.append(b); return b; };
  const skills = SKILLS.map(([s, uses], i) => ({ s, uses, el: mk('sk ' + (i < 6 ? 'l' : 'r'), s, i < 6 ? 1 : 3, (i % 6) * 5 + 1, 5) }));
  const places = PLACES.map((p, i) => ({ p, el: mk('pl', p, 2, i * 6 + 1, 6) })), wires = [];
  for (const k of skills) for (const p of Object.keys(k.uses)) { const w = document.createElementNS(NS, 'path'); svg.append(w); wires.push({ k, p: +p, w }); }
  const lay = () => { const r = box.getBoundingClientRect(); if (!r.width) return; svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
    for (const { k, p, w } of wires) { const a = k.el.getBoundingClientRect(), b = places[p].el.getBoundingClientRect(), left = a.left < b.left, x0 = (left ? a.right : a.left) - r.left, x1 = (left ? b.left : b.right) - r.left, y0 = a.top + a.height / 2 - r.top, y1 = b.top + b.height / 2 - r.top, m = (x0 + x1) / 2; w.setAttribute('d', `M${x0} ${y0}C${m} ${y0} ${m} ${y1} ${x1} ${y1}`); } };
  new ResizeObserver(lay).observe(box); document.fonts.ready.then(lay);
  const name = p => (p === 4 ? 'My projects' : PLACES[p]);
  const show = (test, lines) => { for (const { k, p, w } of wires) { const y = test(k, p); w.classList.toggle('on', y); if (y) w.parentNode.append(w); } for (const k of skills) { const y = wires.some(w => w.k === k && test(k, w.p)); k.el.classList.toggle('lit', y); } places.forEach((q, i) => q.el.classList.toggle('lit', wires.some(w => w.p === i && test(w.k, i)))); proof.replaceChildren(...lines.map(([b, t]) => { const l = document.createElement('span'), h = document.createElement('b'); h.textContent = b + ' '; l.append(h, t); return l; })); };
  const press = el => all('button', box).forEach(b => b.setAttribute('aria-pressed', String(b === el)));
  const skill = k => { press(k.el); show(q => q === k, Object.entries(k.uses).map(([p, t]) => [name(+p) + '.', t])); };
  const place = i => { press(places[i].el); const ks = skills.filter(k => k.uses[i]); show((k, p) => p === i, [[name(i) + '.', ks.map(k => k.s).join('. ') + '.']]); };
  skills.forEach(k => { k.el.addEventListener('click', () => skill(k)); k.el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') skill(k); }); });
  places.forEach((p, i) => { p.el.addEventListener('click', () => place(i)); p.el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') place(i); }); });
  if (matchMedia('(min-width: 761px)').matches) skill(skills[0]);
}
}
