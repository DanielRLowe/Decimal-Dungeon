const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../web/strategy.js');
const { NATIONS } = require('../web/campaign-data.js');
const id = (code) => NATIONS.find((n) => n.code === code).id;
const [mex, can, usa, cub, vat] = ['MEX', 'CAN', 'USA', 'CUB', 'VAT'].map(id);

function checkBases(s) {
  assert.ok(S.valid(s), 'valid campaign on day ' + s.day);
  for (const u of s.units.filter((u) => u.owner)) {
    const key = S.TROOPS[u.type].requires;
    if (!key) continue;
    for (const site of u.move ? [u.country, u.move.to] : [u.country]) {
      assert.equal(s.owners[site], u.owner);
      assert.ok(s.countries[site].built.includes(key), NATIONS[site].name + ' needs ' + key);
      if (key === 'harbor') assert.ok(S.harborRoutes(site).length);
    }
  }
  for (const n of NATIONS) {
    const { used, slots } = S.constructionInfo(s, n.id);
    assert.ok(used <= slots, n.name + ' overbuilt');
  }
}

test('Normal spreads mixed forces across the world and retains them as borders change', () => {
  const s = S.create(mex);
  checkBases(s);
  for (const day of [60, 180, 400]) {
    S.tick(s, day - s.day);
    checkBases(s);
    const troops = s.units.filter((u) => u.owner);
    const defended = new Set(troops.map((u) => u.move?.to ?? u.country));
    const holdings = s.owners.filter((o) => o > 0).length;
    assert.ok(defended.size >= holdings * 0.6, defended.size + ' of ' + holdings + ' defended');
    for (const type of Object.keys(S.TROOPS)) {
      assert.ok(troops.filter((u) => u.type === type).length >= troops.length / 10, type);
    }
    assert.deepEqual(S.upgrade(structuredClone(s)), s);
  }
});

test('a stalled Normal rival fills its gaps, specializes and replaces losses up to its limit', () => {
  const s = S.create(mex);
  const owner = s.owners[can];
  const roster = () => s.units.filter((u) => u.owner === owner);
  for (const c of s.countries) c.protectedUntil = 1000;
  for (const code of ['USA', 'CUB', 'GTM', 'HND', 'NIC', 'BLZ', 'SLV']) s.owners[id(code)] = owner;
  S.tick(s, 80);
  checkBases(s);
  assert.equal(roster().length, 7);
  assert.equal(new Set(roster().map((u) => u.country)).size, 7);
  assert.equal(new Set(roster().map((u) => u.type)).size, 4);
  assert.equal(S.matchup(s, can).focus, 'tank');
  s.units = s.units.filter((u) => u.owner !== owner || u.type !== 'ship');
  assert.ok(roster().length < 7);
  S.tick(s, 30);
  checkBases(s);
  assert.equal(roster().length, 7);
  assert.ok(roster().some((u) => u.type === 'ship'));
});

function oldBases() {
  const s = S.create(mex);
  const owner = s.owners[can];
  s.countries[can].built = [];
  for (const [country, type] of [
    [usa, 'jet'],
    [cub, 'ship'],
  ]) {
    s.owners[country] = owner;
    s.units.push({ id: s.nextUnit++, owner, type, country, move: null });
  }
  s.points = 500;
  assert.ok(S.valid(s));
  return s;
}

test('legacy bases survive direct capture and surrender, unlocking local training without a free unit', () => {
  const s = oldBases();
  assert.ok(S.build(s, mex, 'city').ok);
  const home = structuredClone(s.countries[mex]);
  S.upgrade(s);
  checkBases(s);
  assert.deepEqual(s.countries[mex], home);
  assert.deepEqual(S.upgrade(structuredClone(s)), s);
  const claim = (country) => {
    const order = S.order(s, S.readyUnits(s), country, 'take-' + country);
    assert.ok(order.ok, order.reason);
    assert.ok(S.tick(s, order.days).ok);
    assert.equal(s.owners[country], 0);
    checkBases(s);
  };
  claim(usa);
  assert.ok(S.canTrain(s, usa, 'jet').ok);
  assert.equal(S.surrender(s, can), 1);
  claim(can);
  assert.equal(s.owners[cub], 0);
  assert.ok(S.canTrain(s, can, 'tank').ok);
  assert.ok(S.canTrain(s, cub, 'ship').ok);
  assert.ok(s.units.filter((u) => !u.owner).every((u) => u.id <= 3));
});

test('impossible old deployments keep their IDs without adding inland harbors or displacing buildings', () => {
  const s = oldBases();
  const owner = s.owners[can];
  s.owners[vat] = owner;
  s.countries[vat].built = ['rail', 'city'];
  for (const type of ['jet', 'ship']) {
    s.units.push({ id: s.nextUnit++, owner, type, country: vat, move: null });
  }
  const before = s.units.map((u) => u.id);
  assert.ok(S.valid(s));
  S.upgrade(s);
  checkBases(s);
  assert.deepEqual(
    s.units.map((u) => u.id),
    before,
  );
  assert.deepEqual(s.countries[vat].built, ['rail', 'city']);
  assert.ok(s.units.filter((u) => u.country === vat).every((u) => u.type === 'infantry'));
});
