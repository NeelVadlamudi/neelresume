const test = require('node:test'), assert = require('node:assert/strict');
const Gate = require('../gate.js');
const rng = s => () => { s |= 0; s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
test('the gate catches most bad readings, misses some, and rarely stops a good one', () => {
  const r = rng(7), d = Gate.detector(); let bad = 0, hit = 0, good = 0, wrong = 0;
  for (let i = 0; i < 20000; i++) { const x = Gate.reading(i * 0.15, r), ok = d.judge(x.v); if (x.bad) { bad++; if (!ok) hit++; } else { good++; if (!ok) wrong++; } }
  console.log('caught', (hit / bad).toFixed(3), 'wrongly stopped', (wrong / good).toFixed(4));
  assert.ok(hit / bad > 0.6 && hit / bad < 0.98); assert.ok(wrong / good < 0.05);
});
test('the detector never sees the answer', () => { assert.equal(Gate.detector().judge.length, 1); });
