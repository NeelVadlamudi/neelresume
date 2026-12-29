const test = require('node:test'), assert = require('node:assert/strict');
const Check = require('../check.js'), good = require('../data/lantern.json');

test('the saved reading passes all three checks', () => assert.deepEqual(Check.run(good), { ok: true, at: 3, why: '' }));
test('each mistake is stopped by a different check', () => {
  assert.equal(Check.run(Check.breaks.decimal(good)).at, 0);
  assert.equal(Check.run(Check.breaks.lose(good)).at, 1);
  assert.equal(Check.run(Check.breaks.swap(good)).at, 2);
});
test('breaking the board never changes the good reading', () => {
  const before = JSON.stringify(good);
  Object.values(Check.breaks).forEach(f => f(good));
  assert.equal(JSON.stringify(good), before);
});
test('missing or odd values fail instead of passing quietly', () => {
  for (const [k, v] of [['late', undefined], ['late', -1], ['compared', 0], ['share', undefined], ['share', NaN]]) {
    const bad = JSON.parse(JSON.stringify(good)); bad.lines[2][k] = v;
    assert.equal(Check.run(bad).ok, false, k + ' ' + v);
  }
});
