// The opening scene, drawn on a small pixel grid and scaled up. Ships fly at a space station, and each one carries a made-up reading.
// The station keeps a running mean and spread of what it has let in. Anything outside three spreads is shot down.
// It is never told which ships are really bad, so it misses some and stops some good ones. The counters show both.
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
  // Some bad readings are only slightly off, which is what makes it hard.
  const reading = (t, r, odds = 0.11) => { const bad = r() < odds, v = normal(t, r); return { bad, v: bad ? v + (r() < 0.5 ? -1 : 1) * (2 + 5 * r()) : v }; };
  return { detector, reading, normal, LIMIT };
})();
if (typeof module !== 'undefined') module.exports = Gate;
else {
  const cv = document.getElementById('gate'), out = cv.getContext('2d'), byId = id => document.getElementById(id);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lo = document.createElement('canvas'), c = lo.getContext('2d'), back = document.createElement('canvas'), b = back.getContext('2d');
  const hero = new Image(); hero.src = 'px/hero.png';
  const INK = '#050d09', MINT = '#7dffba', PALE = '#d8fff0', GOLD = '#f0bf45', RED = '#e2574c', LEAF = '#2f8a5c';
  // Ships are drawn as text: one letter is one pixel. They all face left.
  const INKS = { k: INK, w: '#dfe6e2', i: '#8d9a95', d: '#4a5a57', g: LEAF, m: MINT, y: GOLD, r: RED, R: '#8e2a2a' };
  const cast2 = rows => { const e = document.createElement('canvas'), k = e.getContext('2d'); e.width = rows[0].length; e.height = rows.length; rows.forEach((r, y) => [...r].forEach((q, x) => { if (INKS[q]) { k.fillStyle = INKS[q]; k.fillRect(x, y, 1, 1); } })); e.rows = rows; return e; };
  const CARGO = cast2(['....kkkkkkkkkkk...', '..kkwwkggkggkggkk.', '.kwyywkmgkmgkmgkik', 'kwwyywkggkggkggkid', 'kiiiiikkkkkkkkkkid', '.kddddddddddddddkk', '..kkkkkkkkkkkkkk..']);
  const COURIER = cast2(['....kkkkk...', '..kkwwwmmkk.', '.kyywwwmmiik', 'kyywwwiiiidk', '.kkddddddkk.', '...kkkkkk...']);
  const RAIDER = cast2(['...kkkk........', '.kkrrRRkk......', 'krrkkkRRRkk....', '.kk..krRRRRkkk.', '....krryRRRRRdk', '...krryyrRRRddk', '....krryRRRRRdk', '.kk..krRRRRkkk.', 'krrkkkRRRkk....', '.kkrrRRkk......', '...kkkk........']);
  const CRUISER = cast2(['..............ddd.....................', '...........dddRRRdd...................', '....ddddddddRRRRRRddddddddddd.........', '.dddRRRRRRRRRRRRRRRRRRRRRRRRRdddddddd.', 'dRRRRyRRyRRyRRyRRyRRyRRyRRyRRRRRRRRRRd', '.dddRRRRRRRRRRRRRRRRRRRRRRRRRdddddddd.', '.....dddddddddddkddddddddddd..........', '..........dRRd......dRRd..............', '...........dd........dd...............']); // the far warship the raiders come from
  // The same scene in 3D (world.js). Without WebGL2 this is null, and the flat drawing below is used.
  let world = typeof World === 'undefined' ? null : World.make(); const solid = () => world && !world.dead;
  // Everything below is in small pixels: S screen pixels make one of them.
  let S = 4, W = 0, H = 0, gx = 0, floor = 0, wide = true, det = Gate.detector(), ships = [], bits = [], shots = [], lasers = [], glow = [], far = [], n = { all: 0, stop: 0, miss: 0, wrong: 0 };
  let T = 0, last = 0, spawn = 0.4, tick = 0, lane = -1, on = true, seen = true, raf = 0, act = 0, charge = 0, alarm = 0, slow = 0, game = false;
  const box = (x, y, w, h, f, k = c) => { k.fillStyle = f; k.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const hx = () => gx - (wide ? 30 : 26), drop = () => solid() ? world.drop : 0, hand = () => [hx() + 21, floor - 50 + drop()], bend = y => gx + Math.round((wide ? 7 : 5) * Math.sin(Math.PI * Math.min(1, Math.max(0, y / floor))));
  const lanes = () => wide ? 4 : 3, laneY = k => Math.round(floor * (wide ? 0.13 : 0.12) + k * floor * (wide ? 0.145 : 0.2));

  // Space never moves, so it is painted once.
  function scenery() {
    back.width = W; back.height = H; const M = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], R = ['#040a08', '#06120e', '#081b15', '#0b271d', '#103626'];
    const dither = (i, j) => (M[j & 3][i & 3] - 7.5) / 16; let r = 11; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { // a slanted band of gas
      const d = Math.abs((j - H * 0.42) + (i - gx - W * 0.16) * 0.42) / (H * 0.5), e = Math.max(0, 1 - Math.abs(i - W * 0.84) / (W * 0.5)), v = Math.max(0, 1 - d) * e * 3.6 + dither(i, j) + 0.25 * Math.sin(i / 9 + j / 13); b.fillStyle = R[Math.max(0, Math.min(4, Math.round(v)))]; b.fillRect(i, j, 1, 1);
    }
    for (let i = 0; i < W * H / 170; i++) { const x = rnd() * W, y = rnd() * floor, k = rnd(); if (wide && x < W * 0.52 && (k > 0.35 || (y > H * 0.14 && y < H * 0.74))) continue; box(x, y, 1, 1, k < 0.1 ? '#f4f4ee' : k < 0.2 ? GOLD : '#5f7f70', b); if (k < 0.025 && x > W * 0.5) { box(x - 1, y, 3, 1, '#b3c5bb', b); box(x, y - 1, 1, 3, '#b3c5bb', b); } }
    const warship = () => { b.globalAlpha = 0.62; b.drawImage(CRUISER, Math.round(W * (wide ? 0.735 : 0.6)), Math.round(floor * (wide ? 0.655 : 0.56))); b.globalAlpha = 1; };
    if (solid()) { warship(); world.resize({ W, H, floor, gx, wide, sky: back }); return; } // the rest is built in 3D
    const ball = (cx, cy, rad, tones, band) => { for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) { if (i * i + j * j > rad * rad) continue; const y = cy + j; if (y >= floor) continue; const lit = (i * 0.62 - j * 0.78) / rad, v = (lit + 1) / 2 * (tones.length - 0.6) + dither(cx + i & 255, cy + j & 255) * 0.9 + (band ? 0.45 * Math.sin((j + i * 0.18) / band) : 0); b.fillStyle = tones[Math.max(0, Math.min(tones.length - 1, Math.round(v)))]; b.fillRect(cx + i, y, 1, 1); } };
    const big = wide ? 74 : 40; ball(Math.round(W * (wide ? 0.86 : 0.84)), Math.round(floor + big * 0.42), big, ['#071510', '#0c261c', '#123a2a', '#1b5239', '#2a7350', '#43966c'], 5);
    const px = Math.round(W * (wide ? 0.9 : 0.86)), py = Math.round(floor * (wide ? 0.2 : 0.13)), pr = wide ? 12 : 7, ringed = front => { for (let a = 0; a < 6.283; a += 0.02) { const y = Math.sin(a); if ((y > 0) !== front) continue; for (const q of [1.55, 1.75, 2]) box(px + Math.cos(a) * pr * q, py + y * pr * q * 0.26 - Math.cos(a) * pr * 0.35, 1, 1, q > 1.7 ? '#b8841f' : '#e2b03f', b); } };
    ringed(false); ball(px, py, pr, ['#3b2208', '#6a4312', '#9a6f18', '#c9973a', '#f2cf79'], 2.4); ringed(true);
    if (wide) ball(Math.round(W * 0.56), Math.round(floor * 0.1), 5, ['#26352f', '#4a5a57', '#8d9a95', '#c3ccc8']);
    warship();
    // the station: domes and towers behind, then the steel deck he stands on
    for (let x = -3; x < gx - 8; ) { const w = 10 + rnd() * 16, h = 8 + rnd() * (H * (wide ? 0.17 : 0.1)); if (rnd() < 0.35) { for (let i = 0; i <= w; i++) { const q = Math.sqrt(Math.max(0, 1 - ((i / w) * 2 - 1) ** 2)) * w * 0.5; box(x + i, floor - q, 1, q, '#0a1713', b); } } else { box(x, floor - h, w, h, '#0a1713', b); box(x, floor - h, w, 1, '#1a2d26', b); if (rnd() < 0.5) { box(x + w / 2, floor - h - 7, 1, 7, '#1a2d26', b); box(x + w / 2, floor - h - 8, 1, 1, RED, b); } for (let q = floor - h + 4; q < floor - 3; q += 5) for (let i = x + 3; i < x + w - 2; i += 4) if (rnd() < 0.24) box(i, q, 2, 1, '#c8932f', b); } x += w + 1; }
    box(0, floor, W, H - floor, '#16231f', b); box(0, floor, W, 1, '#a9b6b1', b); box(0, floor + 1, W, 1, '#5c6c67', b); box(0, floor + 2, W, 1, INK, b);
    for (let x = -6; x < W; x += 26) { box(x, floor + 3, 1, H - floor, INK, b); box(x + 1, floor + 3, 1, H - floor, '#2a3c36', b); box(x + 5, floor + 6, 9, 1, '#24352f', b); box(x + 5, floor + 8, 9, 1, '#24352f', b); box(x + 20, floor + 6, 2, 2, '#8d9a95', b); } box(0, floor + 13, W, 1, INK, b); box(0, floor + 14, W, 1, '#2a3c36', b);
    box(gx - 5, floor - 4, 11, 5, INK, b); box(gx - 4, floor - 3, 9, 3, '#8d9a95', b); box(gx - 4, floor - 3, 9, 1, '#dfe6e2', b); box(gx - 1, floor - 6, 3, 3, MINT, b); // the shield's emitter
  }
  function size() {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; wide = w > 860; S = wide ? Math.max(3, Math.round(h / 185)) : 3;
    W = Math.ceil(w / S); H = Math.ceil(h / S); lo.width = W; lo.height = H; cv.width = W * S; cv.height = H * S; cv.style.imageRendering = 'pixelated'; gx = Math.round(W * (wide ? 0.655 : 0.46)); floor = H - (wide ? 34 : 20); scenery();
  }
  // The star ring: a turning circle with a four-point star inside and small sparks around it.
  function ring(x, y, r, turn, fade = 1) {
    const dim = fade > 0.5, line = dim ? MINT : '#3fd592', dot = (a, d, f, w = 1) => box(x + Math.cos(a) * d - w / 2, y + Math.sin(a) * d - w / 2, w, w, f), k = Math.ceil(r * 7);
    for (let i = 0; i < k; i++) dot(i / k * 6.2832, r, line);
    if (r > 6) for (let i = 0; i < k; i++) if (i % 4 < 2) dot(i / k * 6.2832 - turn, r - 2, LEAF);
    const n = r * 0.72; for (let i = 0; i < 4; i++) { const a = turn + i * 1.5708; for (let d = 0; d <= n; d++) { const w = Math.max(1, Math.round((1 - d / n) * r * 0.42)); dot(a, d, d < n * 0.45 ? '#fff' : PALE, w); } }
    for (let i = 0; i < 8; i++) dot(i * 0.7854 - turn * 0.6, r + 2 + (i % 2), i % 2 ? LEAF : line, r > 6 && !(i % 2) ? 2 : 1);
  }
  const boom = (x, y, tint) => { for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, v = 8 + Math.random() * 46; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6 + Math.random() * 0.5, r: 1 + Math.floor(Math.random() * 3), tint: i % 3 ? 0 : tint }); } };
  // Throw a ring at a point. It lands a moment later, bursts, and calls back.
  function cast(at, done, tint = RED) { act = 0.5; shots.push({ from: hand(), at, t: 0, hit: false, done, tint }); }
  const put = () => { byId('g-all').textContent = n.all; byId('g-stop').textContent = n.stop; byId('g-miss').textContent = n.miss; byId('g-wrong').textContent = n.wrong; };
  const hint = s => { byId('g-hint').textContent = s; };
  const flash = (y, f) => glow.push({ y, f, life: 1 });

  function launch(x, own) {
    const q = own || Gate.reading(tick++ * 0.15, Math.random, 0.24); let k; do k = Math.floor(Math.random() * lanes()); while (k === lane); lane = k;
    ships.push({ ...q, x, y0: own?.y ?? laneY(k), art: q.bad ? RAIDER : Math.random() < 0.62 ? CARGO : COURIER, t: Math.random() * 6, gun: 0.5 + Math.random() });
  }
  const yOf = p => p.bad ? p.y0 + Math.round((Math.abs((p.t * 1.5) % 2 - 1) - 0.5) * (wide ? 18 : 12)) : p.y0; // raiders zigzag, cargo flies straight
  const roll = p => p.bad ? ((p.t * 1.5) % 2 < 1 ? 0.55 : -0.55) * Math.sin(Math.PI * ((p.t * 1.5) % 1)) : 0.16 * Math.sin(p.t * 1.3);
  const gone = p => p.in ? Math.max(0, (gx - 6 - p.x) / (wide ? W * 0.075 : gx * 0.6)) : 0;
  // Rings, blasts and shots are lamps in the 3D scene, brightest first.
  function lamps() {
    const l = []; if (act > 0.12 || charge > 0) { const [x, y] = act > 0.12 ? hand() : [hx() - 14, floor - 49 + drop()]; l.push({ x, y, power: act > 0.12 ? act * 3 : 1.1, color: [0.3, 1, 0.62] }); }
    for (const p of shots) { if (p.hit) { const k = (p.t - 0.17) / 0.33; if (k < 1) l.push({ x: p.end[0], y: p.end[1], power: (1 - k) * 3.4, color: [1, 0.62, 0.25] }); } else { const [a, d] = p.from, [e, g] = p.at(), k = p.t / 0.17; l.push({ x: a + (e - a) * k, y: d + (g - d) * k, power: 1.8, color: [0.3, 1, 0.62] }); } }
    if (alarm > 0) l.push({ x: gx - 30, y: floor - 20, power: Math.floor(alarm * 8) % 2 ? 1.6 : 0.3, color: [1, 0.2, 0.14] }); l.push({ x: gx + 1, y: floor - 7, power: 0.35, color: [0.3, 1, 0.62] }); return l;
  }
  function step(dt) {
    T += dt; act -= dt; charge -= dt; alarm -= dt; if (!game) spawn -= dt;
    if (spawn <= 0) { launch(W + 2); spawn = (wide ? 0.95 : 1.25) * (0.8 + Math.random() * 0.4); }
    for (const p of ships) {
      p.t += dt; p.scan -= dt; p.x -= dt * (p.bad ? (wide ? 34 : 24) : (wide ? 27 : 20)) * (p.through ? 1.15 : 1);
      if (p.bad && !p.done) { p.gun -= dt; if (p.gun <= 0 && p.x < W - 8) { p.gun = 0.9 + Math.random() * 0.8; lasers.push({ x: p.x - 1, y: yOf(p) + 5 }); } }
      if (!p.done && p.x <= gx + (wide ? 34 : 20)) {
        p.done = true; p.scan = 0.45; p.ok = det.judge(p.v); n.all++;
        if (p.ok) { p.through = true; if (p.bad) n.miss++; } else { n.stop++; if (!p.bad) n.wrong++; cast(() => [p.x + p.art.width / 2, yOf(p) + p.art.height / 2], () => { p.dead = true; }, p.bad ? RED : LEAF); }
        if (p.mine) hint(p.ok ? 'Yours looked normal, so I let it in.' : 'Nice try. Got it.'); put();
      }
      if (p.through && !p.in && p.x < bend(p.y0)) { p.in = true; flash(yOf(p) + p.art.height / 2, p.bad ? RED : MINT); if (p.bad) alarm = 1.2; }
    }
    ships = ships.filter(p => !p.dead && p.x > gx - (wide ? W * 0.17 : gx) - 16);
    for (const l of lasers) { l.x -= dt * 105; if (l.x <= bend(l.y)) { l.gone = true; flash(l.y, RED); } } lasers = lasers.filter(l => !l.gone);
    for (const g of glow) g.life -= dt * 2.2; glow = glow.filter(g => g.life > 0);
    if (Math.random() < dt * 1.1) { const x = W * (wide ? 0.72 + Math.random() * 0.26 : 0.55 + Math.random() * 0.4), y = floor * (0.52 + Math.random() * 0.16); far.push({ x, y, dx: (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 12), dy: (Math.random() - 0.5) * 8, life: 1, f: Math.random() < 0.5 ? '#2a7d59' : '#8e3a34' }); } // a battle a long way off
    for (const f of far) f.life -= dt * 2.6; far = far.filter(f => f.life > 0);
    for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 1.6; p.vy *= 1 - dt * 1.6; p.life -= dt * 1.15; } bits = bits.filter(p => p.life > 0); // nothing falls in space
    for (const p of shots) { p.t += dt; if (p.hit || p.t < 0.17) continue; p.hit = true; p.end = p.at(); p.done(); boom(...p.end, p.tint); } shots = shots.filter(p => p.t < 0.5);
  }
  function shield() {
    for (let y = 0; y < floor - 5; y++) { const x = bend(y), v = (y + Math.floor(T * 14)) % 22; if (y % 2 === 0) box(x, y, 1, 1, v < 5 ? '#43b583' : '#256b4b'); if (y % 4 === 1) box(x + 1, y, 1, 1, '#1a4d37'); }
    for (const g of glow) { const r = 5 + (1 - g.life) * 12; for (let y = Math.max(0, Math.round(g.y - r)); y < Math.min(floor - 5, g.y + r); y++) { const d = Math.abs(y - g.y) / r, x = bend(y); if ((y + Math.round(g.life * 9)) % 2 && g.life < 0.5) continue; box(x - (d < 0.5 ? 1 : 0), y, d < 0.5 ? 3 : 2, 1, d < 0.3 && g.life > 0.55 ? '#fff' : g.f); } }
  }
  function draw() {
    if (!W) return; const f = act > 0 ? 3 : charge > 0 ? 2 : Math.floor(T * 2.2) % 4 < 2 ? 0 : 1, X = hx();
    const deep = solid() && world.draw({ time: T, hero: X, frame: f, inks: INKS, lights: lamps(), hits: glow.map(g => ({ y: g.y, life: g.life, bad: g.f === RED })), ships: ships.filter(p => gone(p) < 0.8).map(p => ({ rows: p.art.rows, x: Math.round(p.x), y: yOf(p), roll: roll(p), gone: gone(p) })) });
    c.drawImage(deep ? world.canvas : back, 0, 0);
    for (const f of far) { box(f.x, f.y, 1, 1, f.life > 0.6 ? GOLD : f.f); const k = 1 - f.life; for (let i = 0; i < 4; i++) box(f.x + f.dx * k + i * Math.sign(f.dx), f.y + f.dy * k, 1, 1, f.f); }
    if (!deep) { if (Math.floor(T * 1.4) % 2) box(gx - 1, floor - 6, 3, 3, PALE); shield(); }
    if (alarm > 0 && Math.floor(alarm * 8) % 2) box(0, floor, W, deep ? 1 : 2, RED);
    for (const l of lasers) { box(l.x, l.y, 6, 1, RED); box(l.x, l.y, 2, 1, '#ffd9d2'); }
    for (const p of ships) {
      const x = Math.round(p.x), y = yOf(p), w = p.art.width, h = p.art.height, m = Math.floor(h / 2), burn = Math.floor(T * 14 + p.t * 9) % 3;
      if (gone(p) > 0.55 && (deep || Math.floor(T * 20) % 2)) continue;
      box(x + w, y + m - 1, 2 + burn, 2, p.bad ? '#ff9b4a' : MINT); box(x + w, y + m - 1, 1, 2, '#fff'); if (!deep) c.drawImage(p.art, x, y);
      if (p.mine && !p.done) { box(x + 4, y - 4, 5, 1, GOLD); box(x + 5, y - 3, 3, 1, GOLD); box(x + 6, y - 2, 1, 1, GOLD); }
      if (p.scan > 0) { const f = p.ok ? MINT : RED, a = x - 3, e = x + w + 2, t = y - 3, u = y + h + 2; for (const [i, sx] of [[a, 1], [e, -1]]) for (const [j, sy] of [[t, 1], [u, -1]]) { box(sx > 0 ? i : i - 3, j, 4, 1, f); box(i, sy > 0 ? j : j - 3, 1, 4, f); } }
    }
    if (!deep) box(X - 15, floor, 30, 1, INK); if (!deep && hero.complete && hero.naturalWidth) c.drawImage(hero, f * 64, 0, 64, 64, X - 32, floor - 63, 64, 64);
    if (act > 0 || charge > 0) { // powered up: the eyes light and the air around him lifts
      const e = X - 32 + [32, 33, 32, 33][f], low = floor + Math.round(drop()), q = low - 57; box(e, q, 1, 1, PALE); box(e + 2, q, 1, 1, PALE); box(e - 1, q, 1, 1, MINT); box(e + 3, q, 1, 1, MINT); box(e - 4, q - 1, 3, 1, LEAF);
      for (let i = 0; i < 9; i++) { const k = (T * 34 + i * 7.3) % 44, w = 17 + (i * 5) % 9; box(X + (i % 2 ? w : -w), low - k, 1, 2, k < 26 ? MINT : LEAF); } if (!deep) { box(X - 22, floor, 44, 1, MINT); box(X - 16, floor + 1, 32, 1, LEAF); }
    }
    if (charge > 0 && act <= 0) ring(X - 14, floor - 49 + Math.round(drop()), 9 + Math.round(Math.sin(T * 9)), T * 4);
    if (act > 0.12) { const [a, d] = hand(); ring(a, d, 8, T * 9, act * 2); }
    for (const p of shots) {
      if (!p.hit) { const [a, d] = p.from, [e, g] = p.at(), k = p.t / 0.17; ring(a + (e - a) * k, d + (g - d) * k, 5, T * 16); }
      else { const k = (p.t - 0.17) / 0.33; if (k < 1) ring(...p.end, 5 + Math.round(k * 10), T * 6, 1 - k); }
    }
    for (const p of bits) box(p.x, p.y, p.r, p.r, p.life > 0.8 ? '#fff3c4' : p.life > 0.45 ? (p.tint || GOLD) : p.tint ? '#5c2420' : '#9a6f18');
    out.imageSmoothingEnabled = false; out.drawImage(lo, 0, 0, W * S, H * S);
  }
  function loop(t) {
    raf = 0; const gap = t - last, dt = Math.min(0.05, gap / 1000 || 0.016); last = t; step(dt); draw();
    if (solid() && gap < 400) { slow = Math.max(0, slow + (gap > 42 ? 1 : -1)); if (slow > 50) flat(); } go(); // under 24 frames a second for a while: use the flat drawing
  }
  function flat() { world.off(); scenery(); draw(); }
  const go = () => { if (on && seen && !document.hidden && !raf) raf = requestAnimationFrame(loop); };
  // A visitor's own raider: far outside the normal range, on the row they tapped.
  function toss(yy) { if (game) return; launch(W - 6, { bad: true, mine: true, v: det.mean + (Math.random() < 0.5 ? -1 : 1) * (Gate.LIMIT * det.spread + 1.6), y: Math.max(8, Math.min(floor * 0.7, yy / S - 5)) }); charge = 1.6; hint('Here it comes.'); if (!on) press(); go(); }
  function press() { on = !on; byId('g-pause').textContent = on ? 'Pause' : 'Play'; go(); }

  size();
  for (; tick < 60; tick++) det.judge(Gate.reading(tick * 0.15, Math.random).v); // a short warm-up, not counted
  for (let x = W - 10; x > gx + 44; x -= wide ? 32 : 40) launch(x);
  const dress = () => { if (world) world.hero(hero); draw(); }; put(); if (hero.complete && hero.naturalWidth) dress(); else { draw(); hero.addEventListener('load', dress); }
  if (calm) { on = false; byId('g-pause').textContent = 'Play'; }
  go();
  new ResizeObserver(() => { size(); draw(); }).observe(cv);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); }).observe(cv);
  document.addEventListener('visibilitychange', go);
  cv.addEventListener('click', e => { const r = cv.getBoundingClientRect(); if (e.clientX - r.left > gx * S) toss(e.clientY - r.top); });
  byId('g-pause').addEventListener('click', press);
  if (world) world.canvas.addEventListener('webglcontextlost', () => { scenery(); draw(); });
  window.__gate = { solid, flat,
    // The game borrows the scene: traffic stops, and rings go wherever the player taps.
    play(yes) { game = yes; if (yes) { ships = []; lasers = []; if (!on) press(); } go(); }, cast: (px, py, done, bad) => { cast(() => [px / S, py / S], done, bad ? RED : LEAF); go(); }, edge: () => (gx + 6) * S, breach: (py, bad) => { flash(py / S, bad ? RED : MINT); if (bad) alarm = 1.2; }, say: hint, put, step, draw, counts: () => ({ ...n }) };
}
