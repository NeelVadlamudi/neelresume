// The small game inside the opening scene. Every ship carries a record. The enemies are in disguise: their record can't be true.
const Play = (() => {
  // A false record is impossible, never just unusual.
  const GOOD = ['Age 34', 'Age 71', 'Age 8', 'Coffee $4', 'Pizza $15', 'July 14', 'March 31', '7:45 am', '11:59 pm', 'Height 5 ft 9', 'Temp 98.6 °F', 'Oven 350 °F', 'Rain 40%', 'Battery 80%', 'Battery 100%', 'Shoe size 9', 'Slept 7 hours', 'Rated 4 of 5', 'Cat, 4 legs', 'Dog, 40 lb', 'Month 11', 'Bus fare $2', 'Age 102'];
  const BAD = ['Age 212', 'Age -4', 'February 30', 'April 31', '25:10', '7:85 am', 'Height 19 ft', 'Rain 140%', 'Battery 300%', 'Shoe size -2', 'Slept 31 hours', 'Rated 9 of 5', 'Cat, 9 legs', 'Dog, 4 tons', 'Bus at 900 mph', 'Month 14', 'Coffee -$4', 'Born in 2091', '9-day week'];
  // Half of what comes is bad, shuffled, with no repeats until the list runs out.
  const deal = r => { const mix = a => a.map(v => [r(), v]).sort((p, q) => p[0] - q[0]).map(p => p[1]), g = mix(GOOD), b = mix(BAD), out = []; while (g.length && b.length) out.push(...mix([[g.pop(), false], [b.pop(), true]])); return out; };
  const verdict = ({ got, hurt, leak }) => {
    const all = got + leak, good = hurt ? ` You also hit ${hurt} good ${hurt === 1 ? 'one' : 'ones'}.` : '';
    return (all ? `You shot down ${got} of ${all} enemies.` : 'No enemies this time.') + good + ' My checks at the bank read 500,000+ a day.';
  };
  return { GOOD, BAD, deal, verdict, SECONDS: 30 };
})();
if (typeof module !== 'undefined') module.exports = Play;
else {
  const at = id => document.getElementById(id), cv = at('gate'), field = at('field'), go = at('g-play'), pause = at('g-pause'), G = window.__gate;
  const names = [...document.querySelectorAll('.readout dt')], cells = ['g-all', 'g-stop', 'g-miss', 'g-wrong'].map(at), usual = names.map(e => e.textContent);
  let on = false, t = 0, last = 0, next = 0, deck = [], recs = [], lane = -1, n = { got: 0, hurt: 0, leak: 0 };
  const show = () => [n.got, n.leak, n.hurt, Math.max(0, Math.ceil(Play.SECONDS - t))].forEach((v, i) => { cells[i].textContent = v; });
  function hit(c) {
    if (!on || c.done) return; c.done = true; const r = c.el.getBoundingClientRect(), s = cv.getBoundingClientRect();
    G.cast(r.left - s.left + r.width / 2, r.top - s.top + r.height / 2, () => { c.el.className = c.bad ? 'rec gone' : 'rec oops'; if (!c.bad) c.el.textContent = 'A friend!'; setTimeout(() => c.el.remove(), c.bad ? 160 : 600); }, c.bad);
    if (c.bad) n.got++; else n.hurt++; show();
  }
  function add() {
    if (!deck.length) deck = Play.deal(Math.random); const [text, bad] = deck.pop(), el = document.createElement('button'), lanes = field.clientHeight > 400 ? 5 : 4; let k; do k = Math.floor(Math.random() * lanes); while (k === lane); lane = k;
    el.type = 'button'; el.className = 'rec'; el.textContent = text; field.append(el); const c = { el, bad, x: field.clientWidth, y: 14 + k * (field.clientHeight - 14) / lanes, w: el.offsetWidth };
    el.addEventListener('pointerdown', e => { e.preventDefault(); hit(c); }); el.addEventListener('click', () => hit(c)); recs.push(c); place(c);
  }
  const place = c => { c.el.style.transform = `translate(${Math.round(c.x / 4) * 4}px,${Math.round(c.y)}px)`; };
  function frame(now) {
    if (!on) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt; next -= dt; const wall = G.edge(), pace = (field.clientWidth - wall + 90) / (4.6 - t / 20);
    if (next <= 0 && t < Play.SECONDS - 2) { add(); next = 1.15 - t / 75; }
    for (const c of recs) if (!c.done) { c.x -= pace * dt; place(c); if (c.x <= wall) { c.done = true; G.breach(c.y + 22, c.bad); if (c.bad) { n.leak++; c.el.classList.add('leak'); } else c.el.classList.add('in'); setTimeout(() => c.el.remove(), 260); } }
    recs = recs.filter(c => !c.done); show(); if (t >= Play.SECONDS) return stop(true); requestAnimationFrame(frame);
  }
  function start() {
    on = true; t = 0; next = 0.5; deck = []; recs = []; n = { got: 0, hurt: 0, leak: 0 }; last = performance.now(); size(); field.replaceChildren(); field.hidden = false; G.play(true); pause.hidden = true; go.textContent = 'Stop';
    ['Shot down', 'Got in', 'Friends hit', 'Seconds'].forEach((s, i) => { names[i].textContent = s; }); show(); G.say('Enemies carry records that can’t be true. Tap those. Let the real ones land.'); requestAnimationFrame(frame);
  }
  function stop(full) {
    on = false; recs.forEach(c => c.el.remove()); recs = []; G.play(false); pause.hidden = false; go.textContent = full ? 'Play again' : 'Play for 30 seconds';
    names.forEach((e, i) => { e.textContent = usual[i]; }); G.put(); field.hidden = true;
    G.say(full ? Play.verdict(n) : 'Good data lands. Tap the sky to send in a raider.');
  }
  // The records fly in the open air: above the panel on a wide screen, above the floor on a phone.
  function size() { const p = document.querySelector('.readout').getBoundingClientRect(), s = cv.getBoundingClientRect(), wide = s.width > 860; Object.assign(field.style, { left: cv.offsetLeft + 'px', top: cv.offsetTop + 'px', width: s.width + 'px', height: (wide ? p.top - s.top - 24 : s.height - 70) + 'px' }); }
  addEventListener('resize', () => { if (on) size(); });
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
  new IntersectionObserver(([e]) => { if (on && !e.isIntersecting) stop(false); }).observe(cv);
  go.addEventListener('click', () => { if (on) stop(false); else start(); });
  window.__play = { list: () => recs.map(c => [c.el.textContent, c.bad]), hit: i => hit(recs[i]), skip: s => { t += s; }, n: () => ({ ...n }) };
}
