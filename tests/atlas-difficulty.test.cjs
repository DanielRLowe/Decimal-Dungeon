const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../web/strategy.js');
const { NATIONS } = require('../web/campaign-data.js');
const [mex, usa, can] = ['MEX', 'USA', 'CAN'].map((code) => NATIONS.find((n) => n.code === code).id);
const copy = (s) => JSON.parse(JSON.stringify(s));
const units = (s, owner) => s.units.filter((u) => u.owner === owner);

function level(s, index) {
  const before = copy(s);
  assert.ok(S.setDifficulty(s, index).ok);
  assert.deepEqual(s, { ...before, difficulty: index });
  assert.ok(S.valid(s));
}

test('difficulty is saved per campaign, defaults to Normal on old saves, and rejects bad levels', () => {
  const s = S.create(mex);
  assert.equal(S.DIFFICULTIES[s.difficulty].name, 'Normal');
  const old = copy(s);
  delete old.difficulty;
  assert.ok(S.valid(old));
  assert.equal(Object.hasOwn(old, 'difficulty'), false);
  assert.deepEqual(S.upgrade(old), s);
  for (const value of [-1, 1.5, 5, null, undefined, '2', false, [], {}]) {
    assert.equal(S.valid({ ...s, difficulty: value }), false);
    assert.equal(S.setDifficulty(s, value).ok, false);
    assert.deepEqual(s, old);
  }
  level(s, 4);
  assert.equal(S.create(mex).difficulty, 2);
  assert.equal(S.upgrade(copy(s)).difficulty, 4);
});

test('the five levels change rival expansion and group counts without changing player income', () => {
  const results = S.DIFFICULTIES.map((_, index) => {
    const s = S.create();
    level(s, index);
    assert.ok(S.tick(s, 29).ok);
    assert.ok(S.valid(s));
    const loaded = S.upgrade(copy(s));
    S.tick(s, 30);
    for (let day = 0; day < 30; day++) S.tick(loaded);
    assert.deepEqual(loaded, s);
    return {
      countries: s.owners.filter((owner) => owner > 0).length,
      groups: s.units.filter((u) => u.owner > 0).length,
      points: s.points,
      influence: s.influence,
      player: units(s, 0),
    };
  });
  for (const [i, row] of results.entries()) {
    assert.equal(row.points, results[0].points);
    assert.equal(row.influence, results[0].influence);
    assert.deepEqual(row.player, results[0].player);
    if (!i) continue;
    assert.ok(row.countries > results[i - 1].countries);
    assert.ok(row.groups > results[i - 1].groups);
  }
});

// Keep the map fixed to model a late game with no room for expansion.
function stalemate() {
  const s = S.create(mex);
  s.day = 431;
  s.owners[usa] = s.owners[can];
  for (const c of s.countries) c.protectedUntil = 1000;
  return s;
}

test('a stalled rival trains gradually up to its limit and replaces losses, including after a reload', () => {
  for (const [index, days, cap] of [
    [3, 4, 3],
    [4, 2, 5],
  ]) {
    const s = stalemate();
    const rival = s.owners[can];
    level(s, index);
    S.tick(s, days);
    assert.equal(units(s, rival).length, 2);
    assert.ok(units(s, rival).some((u) => u.country === usa));
    S.tick(s, 30);
    assert.equal(units(s, rival).length, cap);
    const lost = units(s, rival)[0];
    s.units = s.units.filter((u) => u !== lost);
    const loaded = S.upgrade(copy(s));
    S.tick(loaded, days);
    assert.equal(units(loaded, rival).length, cap);
    level(loaded, 0);
    S.tick(loaded, 30);
    assert.equal(units(loaded, rival).length, cap);
    assert.ok(S.valid(loaded));
  }
});

test('a full rival roster moves one spare from next door to an empty border', () => {
  const s = stalemate();
  const rival = s.owners[can];
  const source = units(s, rival)[0];
  for (let i = 0; i < 2; i++) s.units.push({ ...source, id: s.nextUnit++ });
  level(s, 3);
  S.tick(s, 4);
  const moving = units(s, rival).filter((u) => u.move);
  assert.equal(moving.length, 1);
  assert.equal(moving[0].move.from, can);
  assert.equal(moving[0].move.to, usa);
  assert.equal(units(s, rival).length, 3);
  const loaded = S.upgrade(copy(s));
  S.tick(loaded, 2);
  assert.equal(units(loaded, rival).filter((u) => u.country === usa).length, 1);
  assert.ok(S.valid(loaded));
});

test('switching settings mid-order preserves the quote and cannot reinforce a country under attack', () => {
  const s = S.create(usa);
  const rival = s.owners[can];
  s.day = 2;
  const order = S.order(s, [1, 2, 3], can, 'test');
  assert.ok(order.ok);
  level(s, 4);
  S.tick(s);
  assert.equal(units(s, rival).length, 1);
  assert.equal(s.attacks[0].cost, order.cost);
  level(s, 1);
  S.tick(s);
  assert.equal(s.owners[can], 0);
  level(s, 4);
  S.tick(s, 15);
  assert.equal(units(s, rival).length, 0);
  assert.ok(S.valid(s));
});

test('existing challenges keep their deadline on a lower setting and peace still prevents challenges', () => {
  const s = S.create(mex);
  s.owners[usa] = 0;
  s.day = 16;
  level(s, 4);
  S.tick(s, 3);
  assert.equal(s.warnings.length, 1);
  const [warning] = s.warnings;
  assert.equal(warning.due, s.lastChallenge + 10);
  level(s, 0);
  const restored = S.upgrade(copy(s));
  S.tick(restored, warning.due - s.day - 1);
  assert.deepEqual(restored.warnings, [warning]);
  S.tick(restored);
  assert.equal(restored.owners[usa], warning.owner);
  assert.ok(S.agree(s, s.factions[warning.owner].home, 'peace').ok);
  assert.equal(s.warnings.length, 0);
  level(s, 4);
  S.tick(s, 12);
  assert.ok(!s.warnings.some((w) => w.owner === warning.owner));
  assert.notEqual(s.owners[usa], warning.owner);
  assert.ok(S.valid(s));
});
