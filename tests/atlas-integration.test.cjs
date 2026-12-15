const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../web/strategy.js');
const { NATIONS } = require('../web/campaign-data.js');
const id = (code) => NATIONS.find((n) => n.code === code).id;
const [mex, usa, can, uzb, kaz] = ['MEX', 'USA', 'CAN', 'UZB', 'KAZ'].map(id);
const unit = (s, id) => s.units.find((u) => u.id === id);
const copy = (s) => JSON.parse(JSON.stringify(s));
function resume(s) {
  const saved = copy(s);
  assert.ok(S.valid(saved), 'invalid save on day ' + saved.day);
  assert.deepEqual(saved, s);
  return S.upgrade(saved);
}
function success(result) {
  assert.equal(result.ok, true, result.reason);
  return result;
}
function ring() {
  const s = S.create(kaz);
  for (const n of NATIONS[uzb].neighbors) s.owners[n] = 0;
  return S.upgrade(s);
}

test('Uzbekistan joins for free after ten whole days surrounded, including a reload', () => {
  let s = ring();
  s.countries[kaz].built.push('university');
  success(S.train(s, kaz, 'infantry'));
  const startingPoints = s.points,
    income = S.income(s),
    influence = s.influence;
  assert.equal(S.enclosure(s, uzb).eligible, true);
  assert.equal(S.enclosure(s, uzb).days, 0);
  success(S.tick(s, 9));
  assert.equal(s.owners[uzb], -1);
  assert.equal(S.enclosure(s, uzb).days, 9);
  s = resume(s);
  success(S.tick(s));
  assert.equal(S.enclosure(s, uzb), null);
  assert.equal(s.owners[uzb], 0);
  assert.equal(S.total(s), 6);
  assert.equal(s.points, startingPoints + income * 10 + 5);
  assert.equal(s.influence, influence + S.influenceIncome(s) * 10);
  assert.equal(s.operations, 0);
  assert.ok(s.news.some((n) => n.country === uzb && n.text.includes('joined peacefully')));
  assert.equal(S.income(s), income + 1);
  assert.deepEqual(s.enclosures, {});
  resume(s);
});

test('opening a border or signing a pact resets progress, and closing it starts a fresh count', () => {
  const s = ring();
  success(S.tick(s, 4));
  const edge = id('TJK');
  s.owners[edge] = -1;
  success(S.tick(s));
  assert.equal(S.enclosure(s, uzb), null);
  assert.equal(s.enclosures[uzb], undefined);
  const close = success(S.order(s, [1], edge, 'edge'));
  success(S.tick(s, close.days));
  assert.equal(S.enclosure(s, uzb).days, 0);
  success(S.tick(s, 3));
  assert.equal(S.enclosure(s, uzb).days, 3);
  success(S.agree(s, uzb, 'trade'));
  assert.equal(S.enclosure(s, uzb).eligible, false);
  assert.equal(S.enclosure(s, uzb).discount, false);
  assert.equal(s.enclosures[uzb], undefined);
  success(S.tick(s, 11));
  assert.equal(s.owners[uzb], -1);
  success(S.cancelPact(s, uzb));
  assert.equal(S.enclosure(s, uzb).days, 0);
  resume(s);
});

test('islands, small starts, guarded holdings and rival homes do not join without orders', () => {
  const italy = S.create(id('ITA'));
  success(S.tick(italy, 11));
  assert.equal(S.enclosure(italy, id('VAT')).eligible, false);
  assert.equal(S.total(italy), 1);
  assert.equal(S.enclosure(italy, id('MLT')), null);
  const s = ring();
  s.owners[uzb] = s.owners[can];
  const guard = s.units.find((u) => u.country === can);
  guard.country = uzb;
  assert.match(S.enclosure(s, uzb).reason, /guarding/);
  assert.ok(S.matchup(s, uzb).enclosureDiscount > 0);
  guard.country = can;
  const unguarded = resume(s);
  success(S.tick(unguarded, 10));
  assert.equal(unguarded.owners[uzb], 0);
  s.factions[guard.owner].home = uzb;
  assert.match(S.enclosure(s, uzb).reason, /home/);
  assert.ok(S.matchup(s, uzb).enclosureDiscount > 0);
  success(S.tick(s, 10));
  assert.equal(s.owners[uzb], guard.owner);
  resume(s);
});

test('the discounted order overrides peaceful growth and keeps its price if borders change in transit', () => {
  const s = ring();
  success(S.tick(s, 9));
  const quote = success(S.previewOrder(s, [1, 2], uzb));
  assert.equal(quote.discount, 4);
  assert.equal(quote.enclosureDiscount, 5);
  assert.equal(quote.cost, 6);
  assert.equal(quote.losses, 0);
  const before = s.influence;
  success(S.order(s, [1, 2], uzb, 'faster'));
  assert.equal(s.influence, before - quote.cost);
  assert.equal(S.enclosure(s, uzb).eligible, false);
  assert.equal(s.enclosures[uzb], undefined);
  success(S.tick(s));
  assert.equal(s.owners[uzb], -1);
  s.owners[id('TJK')] = -1;
  assert.equal(S.enclosure(s, uzb), null);
  const restored = resume(s);
  success(S.tick(restored));
  assert.equal(restored.owners[uzb], 0);
  assert.equal(restored.operations, 1);
  assert.equal(restored.news.filter((n) => n.text.includes('Uzbekistan joined')).length, 1);
  for (const discount of [null, -1, 0, 1, 5.1, 6, 17]) {
    const bad = copy(s);
    bad.attacks[0].enclosureDiscount = discount;
    assert.equal(S.valid(bad), false);
  }
});

test('growth reserves survive losing territory and cannot be farmed by recovering it or reloading', () => {
  const s = S.create(mex);
  assert.deepEqual(S.empire(s), { reserves: 0, nextReserve: 5, warningLimit: 1 });
  success(S.launch(s, [id('GTM'), id('BLZ'), id('HND')], 'first'));
  success(S.launch(s, [id('SLV')], 'fifth'));
  assert.deepEqual(S.empire(s), { reserves: 1, nextReserve: 10, warningLimit: 1 });
  success(S.tick(s, 5));
  assert.equal(S.readyUnits(s).length, 4);
  assert.equal(s.trained, 0);
  const ids = S.readyUnits(s);
  s.owners[id('SLV')] = -1;
  S.upgrade(s);
  s.owners[id('SLV')] = 0;
  assert.deepEqual(S.readyUnits(resume(s)), ids);

  const legacy = S.create(kaz);
  for (const n of NATIONS) if (legacy.owners[n.id] === -1 && S.total(legacy) < 25) legacy.owners[n.id] = 0;
  for (const k of ['enclosures', 'reserves', 'lastChallenge']) delete legacy[k];
  const old = copy(legacy);
  assert.ok(S.valid(old));
  assert.deepEqual(old, legacy);
  const loaded = S.upgrade(legacy);
  assert.deepEqual(S.empire(loaded), { reserves: 3, nextReserve: 30, warningLimit: 3 });
  assert.equal(S.readyUnits(loaded).length, 6);
  assert.ok(loaded.units.filter((u) => !u.owner).every((u) => u.country === kaz));
  assert.deepEqual(resume(loaded), loaded);
  for (const changes of [
    { reserves: -1 },
    { reserves: 1000 },
    { lastChallenge: loaded.day + 1 },
    { enclosures: [] },
    { enclosures: { [kaz]: 1 } },
    { enclosures: { [uzb]: 10 } },
  ])
    assert.equal(S.valid({ ...loaded, ...changes }), false);
});

test('new challenges prefer open holdings, stagger deadlines and scale from one to three', () => {
  const s = S.create(id('UKR'));
  s.day = 15;
  for (const f of s.factions.slice(1)) {
    f.personality = 'Ambitious';
    for (const n of NATIONS[f.home].neighbors) {
      if (s.owners[n] === -1) s.owners[n] = 0;
      if (S.total(s) === 10) assert.equal(S.empire(s).warningLimit, 2);
    }
  }
  assert.ok(S.total(s) >= 25);
  const covered = NATIONS[id('BRA')].neighbors.find((i) => s.owners[i] === 0);
  unit(s, 1).country = covered;
  success(S.tick(s, 7));
  assert.equal(s.warnings.length, 3);
  assert.ok(s.warnings.every((w) => w.target !== covered && w.target !== s.home && w.due <= s.day + 10));
  assert.equal(new Set(s.warnings.map((w) => w.target)).size, 3);
  assert.ok(s.warnings.slice(1).every((w, j) => w.due - s.warnings[j].due >= 3));
  const restored = resume(s);
  success(S.tick(restored, 60));
  resume(restored);
});

function strongRival(s) {
  const rival = s.units.find((u) => u.country === can);
  rival.type = 'jet';
  for (let j = 1; j < 4; j++) s.units.push({ ...rival, id: s.nextUnit++ });
  return s;
}

test('a stronger rival can cost one arriving group, preserving matched members and cleaning up squads', () => {
  let s = strongRival(S.create(usa));
  s.seed = 42; // Reproduce a one-group loss.
  const matched = success(S.previewOrder(s, [1, 3], can));
  assert.equal(matched.battle.theirs, 4);
  assert.equal(success(S.previewOrder(s, [1], mex)).losses, 0);
  success(S.saveSquad(s, 'Both', [1, 2]));
  success(S.saveSquad(s, 'Solo', [2]));
  const plan = success(S.order(s, [1, 2], can, 1));
  assert.ok(matched.battle.us.low < plan.battle.us.low);
  assert.equal(plan.losses, 2); // Highest possible loss, not a booked outcome.
  assert.equal(s.attacks[0].battle.pressure, 4);
  const legacy = copy(s);
  delete legacy.attacks[0].battle;
  delete legacy.attacks[0].enclosureDiscount;
  assert.ok(S.valid(legacy));
  success(S.tick(legacy, plan.days));
  assert.equal(S.readyUnits(legacy).length, 3);
  const fixed = copy(s);
  delete fixed.attacks[0].battle;
  fixed.attacks[0].losses = 1;
  assert.ok(S.valid(fixed));
  success(S.tick(fixed, plan.days));
  assert.equal(unit(fixed, 2), undefined);
  for (const losses of [null, true, 2, -1, '1']) {
    const bad = copy(s);
    bad.attacks[0].losses = losses;
    assert.equal(S.valid(bad), false);
  }
  success(S.tick(s));
  assert.ok(unit(s, 2));
  s = resume(s);
  success(S.tick(s));
  assert.equal(s.owners[can], 0);
  assert.equal(unit(s, 2), undefined);
  assert.equal(unit(s, 1).country, can);
  assert.deepEqual(s.squads, [{ id: 1, name: 'Both', ids: [1] }]);
  assert.ok(s.news.some((n) => n.country === can && n.text.includes('2 was lost')));
  assert.equal(success(S.previewOrder(s, [1], usa)).losses, 0);
  resume(s);
});

test('a challenged country stays friendly even after a costly defense, and timely help reduces individual risk', () => {
  const s = strongRival(S.create(mex));
  s.seed = 42;
  s.owners[usa] = 0;
  unit(s, 1).country = usa;
  s.warnings.push({ owner: s.owners[can], target: usa, due: 3 });
  assert.equal(S.guardRisk(s, usa), 1);
  const reinforced = resume(s);
  const order = success(S.order(reinforced, [3], usa, 1));
  assert.equal(order.days, 2);
  assert.ok(order.battle.us.low / 2 < S.defenseEstimate(s, usa).us.low);
  success(S.tick(reinforced, 2));
  assert.equal(reinforced.owners[usa], 0);
  assert.ok(unit(reinforced, 1) || unit(reinforced, 3));
  assert.equal(S.guardRisk(reinforced, usa), 0);
  success(S.tick(s, 2));
  assert.equal(s.owners[usa], 0);
  assert.equal(unit(s, 1), undefined);
  assert.ok(s.medals.includes('Peacekeeper'));
  resume(s);
});

test('simultaneous orders can never lose the last remaining group', () => {
  const s = strongRival(S.create(usa));
  s.owners[mex] = s.owners[can];
  s.units = s.units.filter((u) => u.id !== 3);
  s.influence = 100;
  const first = success(S.order(s, [1], can, 1));
  assert.equal(first.losses, 1);
  const second = success(S.order(s, [2], mex, 2));
  assert.equal(second.losses, 0);
  const restored = resume(s);
  success(S.tick(restored, 2));
  assert.equal(S.readyUnits(restored).length, 1);
  assert.equal(restored.owners[can], 0);
  assert.equal(restored.owners[mex], 0);
  resume(restored);
});
