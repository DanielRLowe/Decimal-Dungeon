const { create, valid } = require('../atlas/playtime.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
let n = 0;
const uid = () => String(++n);
test('Default schedule expires exactly at 15 minutes of simulation activity at any speed', () => {
  require('../web/.atlas-settings.js');
  const t = create(globalThis.AtlasPlaySettings, uid);
  assert.equal(t.display, '15:00');
  for (let i = 0; i < 899; i++) assert.equal(t.advance(1000, true), false);
  assert.equal(t.display, '0:01');
  t.advance(300000, true);
  for (let i = 0; i < 300; i++) t.advance(1000, false);
  const saved = t.snapshot();
  assert.equal(valid(saved), true);
  const restored = create({}, uid, saved);
  assert.equal(restored.credit(restored.id), false);
  assert.equal(restored.advance(999, true), false);
  assert.equal(restored.advance(1, true), true);
  assert.equal(restored.advance(1, true), false);
  const reload = create({}, uid, restored.snapshot());
  assert.equal(reload.locked, true);
  const id = restored.id;
  assert.equal(reload.credit('practice'), false);
  assert.equal(reload.credit(id), true);
  assert.equal(reload.credit(id), false);
  assert.equal(reload.display, '15:00');
  reload.sync(saved);
  assert.equal(reload.display, '15:00');
});
test('Multiple problems resume at the pending one. Stale saves cannot renew play time', () => {
  const config = { intervalMinutes: 0.5, problemsPerBreak: 3 };
  let t = create(config, uid);
  const before = t.snapshot();
  for (let i = 0; i < 6; i++) t.advance(5000, true);
  const id = t.id;
  assert.equal(t.credit(id), true);
  t = create(config, uid, t.snapshot());
  assert.equal(t.credit(id), false);
  t.sync(before);
  assert.equal(t.solved, 1);
  assert.equal(t.locked, true);
  t.credit(t.id);
  t.credit(t.id);
  assert.equal(t.display, '0:30');
  assert.equal(t.solved, 0);
  assert.equal(t.snapshot().cycle, 1);
});
test('Malformed parent settings use safe defaults, malformed clocks are ignored', () => {
  for (const x of [0, -1, NaN, Infinity, '60', null]) {
    const t = create({ intervalMinutes: x, problemsPerBreak: x }, uid, { cycle: 1, used: -2 });
    assert.equal(t.display, '15:00');
    assert.equal(t.required, 1);
    assert.equal(valid({ ...t.snapshot(), used: x === 0 ? -1 : x }), false);
  }
});

test('Changing the default to 15 minutes preserves minutes used in an existing 20-minute cycle', () => {
  const old = create({ intervalMinutes: 20 }, uid);
  for (let i = 0; i < 12 * 60; i++) old.advance(1000, true);
  const resumed = create({}, uid, old.snapshot());
  assert.equal(resumed.display, '3:00');
  assert.equal(resumed.id, old.id);
  for (let i = 0; i < 4 * 60; i++) old.advance(1000, true);
  const overdue = create({}, uid, old.snapshot());
  assert.equal(overdue.locked, true);
  assert.equal(overdue.credit(old.id), true);
  assert.equal(overdue.display, '15:00');
});
