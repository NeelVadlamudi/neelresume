// The opening scene, drawn on a small pixel grid and scaled up. A stream of made-up readings flies at an iron gate.
// The gate keeps a running mean and spread of what it has let through, and opens only that far.
// Anything outside three spreads is struck down. It knows nothing about which readings are really bad,
// so it misses some and stops some good ones. The counters show both.
const Gate = (() => {
  const LIMIT = 3;
  // The detector, kept apart from the drawing so the tests can run it.
  const detector = () => {
    let mean = 0, vari = 1.6, seen = 0;
    return {
      get mean() { return mean; }, get spread() { return Math.sqrt(vari); },
      judge(v) {
        const s = Math.sqrt(vari), ok = seen < 6 ? Math.abs(v - mean) < 5 : Math.abs(v - mean) <= LIMIT * s;
        if (ok) { seen++; const a = Math.max(0.2, 1 / (seen + 1)), d = v - mean; mean += a * d; vari = Math.max(0.35, (1 - a * 0.4) * vari + a * 0.4 * d * d); }
        return ok;
      }
    };
  };
  const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r());
  const normal = (t, r) => 2.1 * Math.sin(t / 9) + 1.1 * Math.sin(t / 3.9) + 0.75 * gauss(r);
  // One reading in nine is bad. Some are only slightly off, which is what makes it hard.
  const reading = (t, r) => { const bad = r() < 0.11, v = normal(t, r); return { bad, v: bad ? v + (r() < 0.5 ? -1 : 1) * (2 + 5 * r()) : v }; };
  return { detector, reading, normal, LIMIT };
})();
if (typeof module !== 'undefined') module.exports = Gate;
else {
  const cv = document.getElementById('gate'), out = cv.getContext('2d'), byId = id => document.getElementById(id);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lo = document.createElement('canvas'), c = lo.getContext('2d'), back = document.createElement('canvas'), b = back.getContext('2d');
  const hero = new Image(); hero.src = 'px/hero.png';
  const INK = '#050d09', MINT = '#7dffba', PALE = '#d8fff0', GOLD = '#f0bf45', IRON = ['#1c2826', '#4a5a57', '#8d9a95', '#dfe6e2'];
  // Everything below is in small pixels: S screen pixels make one of them.
  let S = 4, W = 0, H = 0, gx = 0, floor = 0, wide = true, det = Gate.detector(), pts = [], bits = [], shots = [], embers = [], n = { all: 0, stop: 0, miss: 0, wrong: 0 };
  let T = 0, last = 0, spawn = 0, on = true, seen = true, raf = 0, gapM = 0, gapS = 1.3, act = 0, charge = 0, ajar = 0, game = false;
  const box = (x, y, w, h, f, k = c) => { k.fillStyle = f; k.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const mid = () => H * (wide ? 0.36 : 0.27), one = () => H * (wide ? 0.034 : 0.036), y = v => mid() + v * one(), unY = p => (p - mid()) / one();
  const hx = () => gx - (wide ? 26 : 24), hand = () => [hx() + 21, floor - 50];

  // The background never moves, so it is painted once.
  function scenery() {
    back.width = W; back.height = H; const M = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], R = ['#050d09', '#081711', '#0b2219', '#0f3022', '#14402d', '#1a523a'];
    const cx = gx + W * 0.1, cy = mid();
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const d = Math.hypot((i - cx) / (W * 0.46), (j - cy) / (H * 0.8)), v = Math.max(0, 1 - d) * 5.4 + (M[j % 4][i % 4] - 7.5) / 16; b.fillStyle = R[Math.max(0, Math.min(5, Math.round(v)))]; b.fillRect(i, j, 1, 1);
    }
    let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < W * H / 420; i++) { const x = rnd() * W, q = rnd() * floor * 0.8; if (x < W * (wide ? 0.5 : 0)) continue; box(x, q, 1, 1, rnd() < 0.2 ? '#7dffba' : '#4c7a65', b); }
    // a far castle, then the wall he stands on
    for (let x = -4; x < W; ) { const w = 9 + rnd() * 16, h = 14 + rnd() * (H * 0.24); box(x, floor - h, w, h, '#071610', b); for (let i = 0; i < w - 2; i += 4) box(x + i, floor - h - 2, 2, 2, '#071610', b); if (rnd() < 0.6) box(x + 3 + rnd() * (w - 6), floor - h + 5 + rnd() * 6, 1, 2, '#c8932f', b); x += w - 1; }
    box(0, floor, W, H - floor, '#10201a', b); box(0, floor, W, 1, '#7f9097', b); box(0, floor + 1, W, 1, '#3e4c52', b);
    for (let j = 0, q = floor + 2; q < H; q += 7, j++) { box(0, q + 6, W, 1, INK, b); for (let x = (j % 2) * 8 - 8; x < W; x += 16) { box(x, q, 1, 6, INK, b); box(x + 1, q, 14, 1, '#1f352c', b); if (rnd() < 0.2) box(x + 4 + rnd() * 7, q + 2, 2, 1, '#2b483c', b); } }
  }
  function size() {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; wide = w > 860; S = wide ? Math.max(3, Math.round(h / 185)) : 3;
    W = Math.ceil(w / S); H = Math.ceil(h / S); lo.width = W; lo.height = H; cv.width = W * S; cv.height = H * S; cv.style.imageRendering = 'pixelated'; gx = Math.round(W * (wide ? 0.64 : 0.44)); floor = H - (wide ? 24 : 12); scenery();
  }
  function jaw(tip, dir) { // one half of the gate: a riveted iron post ending in a spear point
    const w = wide ? 4 : 3, end = dir < 0 ? -2 : floor; tip = Math.round(tip);
    for (let i = 0; i < 9; i++) { const k = Math.min(w + 2, i); box(gx - k - 1, tip + dir * i, k * 2 + 3, 1, INK); box(gx - k, tip + dir * i, k * 2 + 1, 1, IRON[2]); box(gx - k, tip + dir * i, 1, 1, IRON[3]); }
    const a = tip + dir * 9, t = Math.min(a, end), len = Math.abs(end - a); if (dir < 0 ? a < end : a > end) return;
    box(gx - w - 1, t, w * 2 + 3, len, INK); box(gx - w, t, w * 2 + 1, len, IRON[1]); box(gx - w + 1, t, 3, len, IRON[2]); box(gx - w + 1, t, 1, len, IRON[3]); box(gx + w - 1, t, 2, len, IRON[0]);
    for (let q = a + dir * 5; dir < 0 ? q > 0 : q < end - 2; q += dir * 11) { box(gx - w, q + 5, w * 2 + 1, 1, INK); box(gx - 1, q, 2, 2, INK); box(gx - 1, q, 1, 1, IRON[3]); }
  }
  // The star ring: a turning circle with a four-point star inside and small sparks around it.
  function ring(x, y, r, turn, fade = 1) {
    const dim = fade > 0.5, line = dim ? MINT : '#3fd592', dot = (a, d, f, w = 1) => box(x + Math.cos(a) * d - w / 2, y + Math.sin(a) * d - w / 2, w, w, f), k = Math.ceil(r * 7);
    for (let i = 0; i < k; i++) dot(i / k * 6.2832, r, line);
    if (r > 6) for (let i = 0; i < k; i++) if (i % 4 < 2) dot(i / k * 6.2832 - turn, r - 2, '#2f8a5c');
    const n = r * 0.72; for (let i = 0; i < 4; i++) { const a = turn + i * 1.5708; for (let d = 0; d <= n; d++) { const w = Math.max(1, Math.round((1 - d / n) * r * 0.42)); dot(a, d, d < n * 0.45 ? '#fff' : PALE, w); } }
    for (let i = 0; i < 8; i++) dot(i * 0.7854 - turn * 0.6, r + 2 + (i % 2), i % 2 ? '#2f8a5c' : line, r > 6 && !(i % 2) ? 2 : 1);
  }
  // Throw a ring at a point. It lands a moment later, bursts, and calls back.
  function cast(at, done) { act = 0.5; shots.push({ from: hand(), at, t: 0, hit: false, done }); }
  const strike = p => { p.held = true; cast(() => [p.x, y(p.v)], () => { p.dead = true; }); };
  const put = () => { byId('g-all').textContent = n.all; byId('g-stop').textContent = n.stop; byId('g-miss').textContent = n.miss; byId('g-wrong').textContent = n.wrong; };
  const hint = s => { byId('g-hint').textContent = s; };

  function step(dt) {
    T += dt; ajar += ((game ? 1 : 0) - ajar) * Math.min(1, dt * 7); const SP = wide ? 40 : 30; spawn -= game ? 0 : dt; act -= dt; charge -= dt;
    if (spawn <= 0) { pts.push({ x: W + 3, ...Gate.reading(T, Math.random) }); spawn = (wide ? 0.15 : 0.22) * (0.6 + Math.random() * 0.8); }
    for (const p of pts) {
      p.x -= SP * dt * (p.held ? 0 : p.through ? 0.75 : 1);
      if (!p.done && p.x <= gx + 6) {
        p.done = true; const ok = det.judge(p.v); n.all++;
        if (ok) { p.through = true; if (p.bad) n.miss++; } else { n.stop++; if (!p.bad) n.wrong++; strike(p); }
        if (p.mine) hint(ok ? 'Yours looked normal, so I let it through.' : 'Nice try. Got it.');
        put();
      }
    }
    const end = wide ? W * 0.17 : gx;
    pts = pts.filter(p => !p.dead && p.x > gx - end);
    gapM += (det.mean - gapM) * Math.min(1, dt * 4); gapS += (det.spread - gapS) * Math.min(1, dt * 3);
    if (Math.random() < dt * 7) embers.push({ x: hx() - 20 + Math.random() * 46, y: floor - 1, v: 5 + Math.random() * 9, life: 1 });
    for (const e of embers) { e.y -= e.v * dt; e.life -= dt * 0.55; } embers = embers.filter(e => e.life > 0);
    for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 110 * dt; if (p.y > floor - 1) { p.y = floor - 1; p.vx *= 0.8; } p.life -= dt * 1.1; } bits = bits.filter(p => p.life > 0);
    for (const p of shots) {
      p.t += dt; if (p.hit || p.t < 0.17) continue; p.hit = true; p.end = p.at(); p.done(); const [px, py] = p.end;
      for (let i = 0; i < 18; i++) { const a = Math.random() * 6.28, v = 12 + Math.random() * 50; bits.push({ x: px, y: py, vx: Math.cos(a) * v + 12, vy: Math.sin(a) * v - 12, life: 1, r: Math.random() < 0.4 ? 2 : 1 }); }
    } shots = shots.filter(p => p.t < 0.5);
  }
  function draw() {
    if (!W) return; c.drawImage(back, 0, 0);
    const up = Math.round(y(gapM - Gate.LIMIT * gapS) - ajar * H), dn = Math.round(y(gapM + Gate.LIMIT * gapS) + ajar * H), end = wide ? W * 0.17 : gx;
    if (ajar < 0.05) for (let i = gx + 8; i < W; i += 6) { c.fillStyle = '#2a7d59'; c.fillRect(i, up, 3, 1); c.fillRect(i, dn, 3, 1); } // the range it accepts
    for (const p of pts) {
      const x = Math.round(p.x), q = Math.round(y(p.v)), a = p.through ? 1 - (gx - p.x) / end : 1; if (a < 0.35 && (x + q) % 2) continue;
      const f = p.mine ? GOLD : p.through ? MINT : '#c3ccc8', r = p.mine ? 2 : 1; box(x + r + 1, q, 3, 1, p.through ? '#2f8a5c' : '#4c6a5c'); box(x - r, q - r + 1, r * 2 + 1, r * 2 - 1, f); box(x - r + 1, q - r, r * 2 - 1, r * 2 + 1, f);
    }
    jaw(up, -1); jaw(dn, 1);
    for (const e of embers) box(e.x, e.y, 1, 1, e.life > 0.5 ? MINT : '#2f8a5c');
    const f = act > 0 ? 3 : charge > 0 ? 2 : Math.floor(T * 2.2) % 4 < 2 ? 0 : 1, X = hx();
    box(X - 15, floor, 30, 1, INK); if (hero.complete && hero.naturalWidth) c.drawImage(hero, f * 64, 0, 64, 64, X - 32, floor - 63, 64, 64);
    if (act > 0 || charge > 0) { // powered up: the eyes light and the air around him lifts
      const e = X - 32 + [32, 33, 32, 33][f], q = floor - 57; box(e, q, 1, 1, PALE); box(e + 2, q, 1, 1, PALE); box(e - 1, q, 1, 1, MINT); box(e + 3, q, 1, 1, MINT); box(e - 4, q - 1, 3, 1, '#2f8a5c');
      for (let i = 0; i < 9; i++) { const k = (T * 34 + i * 7.3) % 44, w = 17 + (i * 5) % 9; box(X + (i % 2 ? w : -w), floor - k, 1, 2, k < 26 ? MINT : '#2f8a5c'); } box(X - 22, floor, 44, 1, MINT); box(X - 16, floor + 1, 32, 1, '#2f8a5c');
    }
    if (charge > 0 && act <= 0) ring(X - 14, floor - 49, 9 + Math.round(Math.sin(T * 9)), T * 4);
    if (act > 0.12) { const [a, d] = hand(); ring(a, d, 8, T * 9, act * 2); }
    for (const p of shots) {
      if (!p.hit) { const [a, d] = p.from, [e, g] = p.at(), k = p.t / 0.17; for (let i = 1; i < 5; i++) { const q = Math.max(0, k - i * 0.09); box(a + (e - a) * q, d + (g - d) * q, 2, 2, i < 3 ? MINT : '#2f8a5c'); } ring(a + (e - a) * k, d + (g - d) * k, 5, T * 16); }
      else { const k = (p.t - 0.17) / 0.33; if (k < 1) ring(...p.end, 5 + Math.round(k * 9), T * 6, 1 - k); }
    }
    for (const p of bits) box(p.x, p.y, p.r, p.r, p.life > 0.6 ? '#fff3c4' : p.life > 0.3 ? GOLD : '#9a6f18');
    out.imageSmoothingEnabled = false; out.drawImage(lo, 0, 0, W * S, H * S);
  }
  function loop(t) { raf = 0; const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; step(dt); draw(); go(); }
  const go = () => { if (on && seen && !document.hidden && !raf) raf = requestAnimationFrame(loop); };
  function toss(yy) { if (game) return; const v = yy === undefined ? gapM + (Math.random() < 0.5 ? -1 : 1) * (Gate.LIMIT * gapS + 1.6) : unY(yy / S); pts.push({ x: Math.min(W - 3, gx + (wide ? 80 : 60)), v, bad: true, mine: true }); charge = 2.2; hint('Here it comes.'); if (!on) press(); go(); }
  function press() { on = !on; byId('g-pause').textContent = on ? 'Pause' : 'Play'; go(); }

  size();
  for (let i = 0; i < 60; i++) { const r = Gate.reading(i * 0.15 - 9, Math.random); det.judge(r.v); } gapM = det.mean; gapS = det.spread; // a short warm-up, not counted
  for (let x = W; x > gx + 8; x -= wide ? 6 : 7) pts.push({ x, ...Gate.reading(-(W - x) / 40, Math.random) });
  put(); draw(); hero.addEventListener('load', draw);
  if (calm) { on = false; byId('g-pause').textContent = 'Play'; }
  go();
  new ResizeObserver(() => { size(); draw(); }).observe(cv);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); }).observe(cv);
  document.addEventListener('visibilitychange', go);
  cv.addEventListener('click', e => { const r = cv.getBoundingClientRect(); if (e.clientX - r.left > gx * S) toss(e.clientY - r.top); });
  byId('g-pause').addEventListener('click', press);
  window.__gate = {
    // The game borrows the scene: the gate opens, and rings go wherever the player taps.
    play(yes) { game = yes; if (yes && !on) press(); go(); }, cast: (px, py, done) => { cast(() => [px / S, py / S], done); go(); }, edge: () => (hx() + 22) * S, say: hint, put, step, draw, counts: () => ({ ...n }) };
}
