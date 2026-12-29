const test = require('node:test'), assert = require('node:assert/strict');
const Play = require('../play.js');
test('no record is on both lists, and half of what comes is bad', () => {
  assert.equal(Play.GOOD.filter(x => Play.BAD.includes(x)).length, 0);
  const d = Play.deal(Math.random); assert.equal(d.filter(x => x[1]).length, d.length / 2); assert.equal(new Set(d.map(x => x[0])).size, d.length);
});
test('the verdict counts correctly and reads well', () => {
  assert.match(Play.verdict({ got: 9, hurt: 1, leak: 2 }), /^You caught 9 of 11 bad records\. You also hit 1 good one\./);
  assert.match(Play.verdict({ got: 0, hurt: 0, leak: 0 }), /^No bad records/);
});
