const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../web/strategy.js');
const C = S.citizens;
const { NATIONS } = require('../web/campaign-data.js');
const id = (code) => NATIONS.find((n) => n.code === code).id;
const [mex, gtm, fra] = ['MEX', 'GTM', 'FRA'].map(id);
function success(result) {
  assert.ok(result.ok, result.reason);
  return result;
}
function reload(s) {
  const saved = JSON.parse(JSON.stringify(s));
  assert.ok(S.valid(saved), 'Invalid save on day ' + s.day);
  return S.upgrade(saved);
}
function world() {
  const s = S.create(mex);
  s.owners.fill(0);
  s.units = s.units.filter((u) => !u.owner);
  return S.upgrade(s);
}

test('a conquest starts at 50 with a fresh local clock and keeps its venue', () => {
  const s = S.create(mex);
  Object.assign(s.countries[gtm], { happiness: 90, venue: 1, moodDays: 1, materialQuarter: 2 });
  const order = success(S.order(s, [1], gtm, 'first'));
  success(S.tick(s, order.days));
  assert.equal(s.owners[gtm], 0);
  const c = s.countries[gtm];
  assert.equal(c.happiness, 50);
  assert.equal(c.venue, 1);
  assert.equal(c.materialQuarter, 0);
  assert.equal(c.moodDays, C.TURN);
  assert.equal(s.countries[mex].moodDays, C.TURN - order.days);
  assert.deepEqual(reload(s), s);
});

function quietEmpire(size) {
  const s = S.create(mex);
  s.owners.fill(-1);
  s.units = s.units.filter((u) => !u.owner);
  const held = [mex, ...NATIONS.map((n) => n.id).filter((i) => i !== mex && i !== gtm)].slice(0, size);
  for (const i of held) s.owners[i] = 0;
  // Prevent automatic enclosure from adding new countries during long tests.
  s.owners.forEach((owner, i) => {
    if (owner !== 0) s.pacts[i] = 'peace';
  });
  return S.upgrade(s);
}

test('peace protects every country for a year, regardless of empire size, without losing festival gains', () => {
  for (const size of [1, 88, 140]) {
    const s = quietEmpire(size);
    s.countries[mex].happiness = 94;
    const before = structuredClone(s.countries[gtm]);
    const seed = s.seed;
    success(S.tick(s, 365));
    assert.equal(s.seed, seed);
    assert.equal(S.total(s), size);
    assert.equal(s.countries[mex].happiness, 94);
    assert.deepEqual(s.countries[gtm], before);
    assert.ok(s.countries.every((c, i) => i === mex || c.happiness === 50));
    assert.deepEqual(reload(s), s);
  }
});

function unrestWave() {
  const s = quietEmpire(88);
  const held = s.owners.flatMap((side, i) => (side === 0 ? [i] : []));
  for (const i of held.slice(0, 70))
    Object.assign(s.countries[i], { happiness: 30, unrest: 2, moodDays: 11 });
  for (const i of held.slice(70, 79)) s.countries[i].happiness = 87;
  return { s, held };
}

test('a saved empire of 88 countries gets relief from the old 70-country unrest wave exactly once', () => {
  const { s: old, held } = unrestWave();
  delete old.civic.localPeace;
  const rebel = held[79];
  Object.assign(old.countries[rebel], { happiness: 25, rebels: 3 });
  const s = reload(old);
  assert.ok(held.slice(0, 70).every((i) => !s.countries[i].unrest && s.countries[i].happiness === 40));
  assert.deepEqual(s.countries[rebel], old.countries[rebel]);
  assert.deepEqual(s.units, old.units);
  assert.equal(s.points, old.points);
  assert.ok(new Set(held.slice(0, 70).map((i) => s.countries[i].moodDays)).size >= 4);
  assert.equal(s.news.filter((n) => n.text.includes('70 countries')).length, 1);
  assert.deepEqual(reload(s), s);
  success(S.tick(s, 85));
  assert.equal(s.countries.filter((c) => c.happiness === 87).length, 9);
  assert.ok(held.slice(0, 70).every((i) => s.countries[i].happiness === 50));
  Object.assign(s.countries[mex], { happiness: 33, unrest: 2 });
  assert.deepEqual(reload(s), s, 'new unrest survives reload');
});

test('only a battle at the defended country costs happiness, with seeded local amounts and timing', () => {
  const us = id('USA'),
    canada = id('CAN');
  const losses = new Set(),
    intervals = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const s = S.create(mex);
    s.seed = seed;
    s.owners[us] = 0;
    s.units[0].country = us;
    s.warnings = [{ owner: s.owners[canada], target: us, due: s.day + 2 }];
    const peace = reload(s);
    success(S.agree(peace, canada, 'peace'));
    success(S.tick(peace, 2));
    assert.equal(peace.countries[us].happiness, 50);
    success(S.tick(s));
    assert.equal(s.countries[us].happiness, 50, 'a warning alone costs nothing');
    const saved = reload(s);
    assert.equal(success(S.tick(s)).battles.length, 1);
    success(S.tick(saved));
    assert.deepEqual(saved, s);
    assert.equal(s.countries[mex].happiness, 50);
    const c = s.countries[us];
    assert.ok(c.happiness >= 40 && c.happiness <= 44 && !c.unrest);
    assert.ok(c.moodDays >= 10 && c.moodDays <= 14);
    losses.add(50 - c.happiness);
    intervals.add(c.moodDays);
  }
  assert.ok(losses.size >= 3 && intervals.size >= 3);
});

test('a single hit from even 40% is recoverable within three checks and consumes no combat randomness', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const s = quietEmpire(1),
      c = s.countries[mex];
    c.happiness = 40;
    s.seed = seed;
    C.defended(s, mex);
    assert.equal(c.unrest, 3);
    assert.equal(C.urgent(c), false);
    for (let left = 3; c.unrest && left > 0; left--) {
      assert.equal(c.unrest, left);
      const before = c.happiness;
      success(S.tick(s, c.moodDays));
      assert.ok(c.happiness >= before + 4 && c.happiness <= before + 6);
    }
    assert.ok(c.happiness >= 40 && !c.rebels && !c.unrest);
    success(S.tick(s, 80));
    assert.equal(c.happiness, 50);
    assert.equal(s.seed, seed);
  }
});

test('repeat battles on one border can still cause a rebellion and a festival can still save it', () => {
  const s = quietEmpire(1);
  const c = s.countries[mex];
  s.seed = 11;
  for (let i = 0; i < 5; i++) {
    if (i) success(S.tick(s, 25));
    C.defended(s, mex);
  }
  assert.ok(C.urgent(c));
  success(S.tick(s, 10));
  assert.deepEqual([c.unrest, c.rebels, c.moodDays], [1, 0, 1]);
  const rescued = reload(s);
  const ticket = success(C.start(rescued, mex, 'local', 'diplomacy'));
  assert.equal(success(C.finish(rescued, ticket, 20)).saved, 1);
  success(S.tick(rescued));
  assert.deepEqual([rescued.countries[mex].unrest, rescued.countries[mex].rebels], [0, 0]);
  success(S.tick(s));
  assert.deepEqual([c.unrest, c.rebels], [0, 7]);
  assert.deepEqual(
    c.defectors.map((u) => u.id),
    [1, 2, 3],
  );
  success(S.tick(s, C.TURN));
  assert.equal(c.rebels, 7);
  assert.deepEqual(reload(s), s);
});

test('Help all accepts partial funds, prioritizes real danger, and leaves safe countries and rebels alone', () => {
  const s = quietEmpire(88);
  const [a, b, c, d, e] = s.owners.flatMap((o, i) => (o === 0 ? [i] : []));
  Object.assign(s.countries[a], { happiness: 38, unrest: 1, moodDays: 1 });
  Object.assign(s.countries[b], { happiness: 21, unrest: 2, moodDays: 3 });
  Object.assign(s.countries[c], { happiness: 22, unrest: 1, moodDays: 8 });
  Object.assign(s.countries[d], { happiness: 15, rebels: 1 });
  s.countries[e].happiness = 90;
  s.points = 4;
  const before = structuredClone(s);
  assert.equal(C.relief(s).ok, false);
  assert.deepEqual(s, before);
  s.points = 14;
  assert.deepEqual(C.reliefPlan(s), { ids: [c, b], total: 3, cost: 10 });
  assert.equal(success(C.relief(s)).helped, 2);
  assert.equal(s.points, 4);
  assert.equal(s.countries[a].unrest, 1);
  assert.equal(s.countries[c].happiness, 50);
  assert.equal(s.countries[b].happiness, 50);
  assert.equal(s.countries[b].unrest, 0);
  s.points = 1000;
  assert.equal(success(C.relief(s)).helped, 1);
  assert.equal(C.relief(s).ok, false);
  assert.equal(s.points, 995);
  for (const i of [d, e]) assert.deepEqual(s.countries[i], before.countries[i]);
  assert.deepEqual(reload(s), s);
});

test('a rebel battle needs local guards, reports real losses and restores a fresh turn', () => {
  const s = S.create(mex);
  const c = s.countries[mex];
  Object.assign(c, { happiness: 20, rebels: 4, moodDays: 2 });
  s.points = 500;
  const before = structuredClone(s);
  assert.equal(C.fight(s, mex).ok, false);
  assert.equal(C.build(s, mex).ok, false);
  assert.deepEqual(s, before);
  success(S.train(s, mex, 'infantry'));
  success(S.saveSquad(s, 'Guard', S.readyUnits(s)));
  const { troops, count, us } = C.fightInfo(s, mex);
  assert.equal(count, 4);
  assert.equal(troops.length, 4);
  const saved = reload(s);
  const { lost } = success(C.fight(s, mex));
  assert.ok(lost >= us.min && lost <= us.max && lost > 0);
  assert.equal(S.readyUnits(s).length, 4 - lost);
  assert.deepEqual(s.squads[0].ids, S.readyUnits(s));
  assert.deepEqual([c.happiness, c.moodDays, c.rebels], [50, C.TURN, 0]);
  assert.equal(C.fight(s, mex).ok, false);
  success(C.fight(saved, mex));
  assert.deepEqual(saved, s);
  assert.deepEqual(reload(s), s);
});

test('the uprising takes stationary guards and regulars, leaving travelers and foreign units alone', () => {
  const s = S.create(mex);
  s.owners[gtm] = 0;
  s.owners[id('USA')] = 2;
  for (const c of s.countries) c.protectedUntil = 100;
  const patrol = success(S.saveSquad(s, 'Patrol', [1]));
  success(S.setGuard(s, patrol.id, 'rival:2'));
  const reserve = success(S.saveSquad(s, 'Reserve', [2, 3]));
  success(S.order(s, [3], gtm, 'leave'));
  assert.equal(s.squads[0].guard, 'rival:2');
  assert.equal(s.units.find((u) => u.id === 1).move, null);
  const foreign = structuredClone(s.units.filter((u) => u.owner));
  const c = s.countries[mex];
  Object.assign(c, { happiness: 30, moodDays: 1, unrest: 1 });
  assert.deepEqual(success(S.tick(s)).defections, [1, 2]);
  assert.deepEqual(c.defectors, [
    { id: 1, type: 'infantry' },
    { id: 2, type: 'tank' },
  ]);
  assert.equal(c.rebels, 4 + c.defectors.length);
  assert.deepEqual(s.squads, [{ id: reserve.id, name: 'Reserve', ids: [3] }]);
  assert.deepEqual(
    s.units.filter((u) => u.owner),
    foreign,
  );
  const loyal = s.units.filter((u) => !u.owner);
  assert.deepEqual(
    loyal.map((u) => u.id),
    [3],
  );
  assert.equal(loyal[0].move.to, gtm);
  const saved = reload(s);
  assert.deepEqual(saved, s);
  saved.countries[mex].defectors[0].id = 3;
  assert.equal(S.valid(saved), false, 'a troop cannot be on both sides');
});

test('new recruits stay loyal throughout a rebellion and can defect on the next uprising', () => {
  const s = S.create(mex);
  const c = s.countries[mex];
  Object.assign(c, { happiness: 30, moodDays: 1, unrest: 1 });
  assert.deepEqual(success(S.tick(s)).defections, [1, 2, 3]);
  const recruit = success(S.train(s, mex, 'infantry')).unit;
  assert.deepEqual(success(S.tick(s, 2 * C.TURN)).defections, []);
  assert.deepEqual(S.readyUnits(s), [recruit]);
  assert.equal(c.rebels, 7);
  const ticket = success(C.start(s, mex, 'local', 'diplomacy'));
  assert.equal(success(C.finish(s, ticket, 20)).saved, 1);
  assert.deepEqual(S.readyUnits(s), [recruit], 'former defectors do not rejoin');
  Object.assign(c, { happiness: 30, moodDays: 1, unrest: 1 });
  assert.deepEqual(success(S.tick(s)).defections, [recruit]);
  assert.deepEqual(c.defectors, [{ id: recruit, type: 'infantry' }]);
  assert.equal(c.rebels, 5);
  assert.deepEqual(reload(s), s);
});

test('only a local festival can end a rebellion, at exactly 40 or higher', () => {
  const s = world();
  s.points = 10000;
  const c = s.countries[mex];
  Object.assign(c, { happiness: 25, venue: 1, moodDays: 1, unrest: 1 });
  const defected = success(S.tick(s)).defections;
  assert.ok(defected.length > 0);
  const before = structuredClone(c);
  const regional = success(C.start(s, mex, 'region', 'diplomacy'));
  success(C.finish(s, regional, 20));
  success(C.host(s, mex, 'continent'));
  assert.deepEqual(c, before, 'neither group games nor paid celebrations can calm rebels');
  const festival = (amount) => success(C.finish(s, success(C.start(s, mex, 'local', 'supply')), amount));
  assert.equal(festival(39 - c.happiness).saved, 0);
  assert.equal(c.happiness, 39);
  assert.equal(c.rebels, before.rebels);
  assert.deepEqual(c.defectors, before.defectors);
  assert.equal(festival(1).saved, 1);
  assert.deepEqual([c.happiness, c.rebels, c.defectors, c.retakeDay, c.moodDays], [40, 0, [], 0, C.TURN]);
  assert.ok(s.units.every((u) => !defected.includes(u.id)));
  assert.deepEqual(reload(s), s);
});

test('a saved reconquest resolves on arrival, unless a local game already restored peace', () => {
  const s = S.create(mex);
  s.owners[gtm] = 0;
  s.points = 500;
  const c = s.countries[mex];
  Object.assign(c, { happiness: 30, moodDays: 1, unrest: 1 });
  const defected = success(S.tick(s)).defections;
  const strength = c.rebels;
  const { units } = success(S.trainBatch(s, gtm, { infantry: strength }));
  assert.equal(success(S.previewOrder(s, units.slice(1), mex)).needed, 1);
  const order = success(S.order(s, units, mex, 'retake'));
  assert.deepEqual([order.rebels, order.enough, order.needed], [strength, true, 0]);
  assert.equal(c.retakeDay, s.day + order.days);
  assert.ok(order.days > 1);
  assert.deepEqual(success(S.tick(s, order.days - 1)).battles, []);
  const saved = reload(s);
  assert.equal(saved.countries[mex].retakeDay, saved.day + 1);
  const { battles } = success(S.tick(saved));
  assert.equal(battles.length, 1);
  assert.equal(battles[0].country, mex);
  assert.equal(battles[0].reconquered, true);
  assert.equal(battles[0].enemyLost, strength);
  const restored = saved.countries[mex];
  assert.deepEqual(
    [restored.happiness, restored.rebels, restored.defectors, restored.retakeDay, restored.moodDays],
    [50, 0, [], 0, C.TURN],
  );
  assert.ok(saved.units.every((u) => !defected.includes(u.id)));
  assert.deepEqual(reload(saved), saved);

  const beforeFestival = c.happiness;
  const ticket = success(C.start(s, mex, 'local', 'diplomacy'));
  success(C.finish(s, ticket, 20));
  assert.equal(c.retakeDay, 0);
  assert.deepEqual(success(S.tick(s)).battles, []);
  assert.equal(c.happiness, beforeFestival + 20);
  assert.deepEqual(S.readyUnits(s), units);
  assert.deepEqual(reload(s), s);
});

test('production includes fractional daily bonuses, materials and the whole recruitment order', () => {
  for (const [happiness, tier, rate] of [
    [39, 'Unrest', 0.5],
    [40, 'Content', 1],
    [79, 'Content', 1],
    [80, 'Golden Age', 1.25],
  ]) {
    const s = S.create(mex);
    const c = s.countries[mex];
    Object.assign(c, { happiness, unrest: happiness < 40 ? 3 : 0, built: ['industry'], materials: 0 });
    assert.equal(C.tier(c), tier);
    assert.equal(C.rate(c), rate);
    assert.equal(S.constructionInfo(s, mex).recovery, 5 * rate);
    const { points, influence } = s;
    for (let day = 0; day < 4; day++) {
      const ledger = { ...s.civic };
      const earned = S.income(s),
        gained = S.influenceIncome(s);
      assert.deepEqual(s.civic, ledger, 'looking at the forecast must not consume fractions');
      const p = s.points,
        i = s.influence;
      success(S.tick(s));
      assert.equal(s.points, p + earned);
      assert.equal(s.influence, i + gained);
    }
    assert.equal(s.points - points, 4 * (1 + rate));
    assert.equal(s.influence - influence, 4 * (3 + rate));
    assert.equal(c.materials, 20 * rate);
    const cost = Math.ceil((4 * S.TROOPS.infantry.cost) / rate);
    s.points = cost;
    assert.equal(success(S.previewTraining(s, mex, { infantry: 4 })).cost, cost);
    assert.equal(success(S.trainBatch(s, mex, { infantry: 4 })).cost, cost);
    assert.deepEqual(reload(s), s);
  }
});

test('legacy campaigns upgrade once and incomplete or contradictory citizen data is rejected', () => {
  const old = S.create(mex);
  old.owners[gtm] = 0;
  delete old.civic;
  for (const c of old.countries) for (const key of Object.keys(C.fresh())) delete c[key];
  assert.ok(S.valid(old));
  old.countries[mex].happiness = 68;
  assert.equal(S.valid(old), false);
  delete old.countries[mex].happiness;
  const s = reload(old);
  assert.equal(s.countries[gtm].happiness, 50);
  assert.notEqual(s.countries[mex].moodDays, s.countries[gtm].moodDays);
  s.countries[mex].happiness = 91;
  assert.deepEqual(reload(s), s);
  for (const change of [
    { happiness: -1 },
    { happiness: 101 },
    { happiness: 39 },
    { unrest: 3 },
    { happiness: 9, unrest: 1, rebels: 1 },
    { moodDays: 0 },
    { venue: 4 },
    { materialQuarter: 4 },
  ]) {
    const bad = structuredClone(s);
    Object.assign(bad.countries[mex], change);
    assert.equal(S.valid(bad), false);
  }
  s.civic.points = 4;
  assert.equal(S.valid(s), false);
  s.civic.points = 0;
  s.civic.localPeace = false;
  assert.equal(S.valid(s), false);
});

test('venues spend both resources, reduce battle losses, protect a floor and unlock new games', () => {
  const s = world();
  const c = s.countries[mex];
  const loss = () => {
    const copy = structuredClone(s);
    C.defended(copy, mex);
    return c.happiness - copy.countries[mex].happiness;
  };
  const full = loss();
  s.points = 29;
  assert.equal(C.build(s, mex).ok, false);
  s.points = 275;
  c.materials = 14;
  assert.equal(C.build(s, mex).ok, false);
  assert.equal(s.points, 275);
  assert.equal(C.start(s, mex, 'local', 'supply').ok, false);
  c.materials = 100;
  success(C.build(s, mex));
  assert.equal(loss(), full - 2);
  success(C.start(s, mex, 'local', 'supply'));
  assert.equal(C.start(s, mex, 'local', 'pachinko').ok, false);
  success(C.build(s, mex));
  assert.equal(loss(), full - 5);
  success(C.start(s, mex, 'local', 'pachinko'));
  Object.assign(c, { happiness: 35, unrest: 1 });
  assert.equal(loss(), 0);
  success(C.build(s, mex));
  assert.deepEqual([s.points, c.materials, c.venue, c.happiness, c.unrest], [0, 0, 3, 45, 0]);
  assert.equal(loss(), 0);
  assert.equal(C.build(s, mex).ok, false);
  success(S.tick(s, C.TURN));
  assert.ok(c.happiness > 45);
  c.happiness = 93;
  C.defended(s, mex);
  assert.equal(c.happiness, 93);
  assert.equal(c.rebels, 0);
});

test('a card round charges once, refunds only a win and cannot be replayed or moved across saves', () => {
  const s = S.create(mex);
  s.points = 4;
  assert.equal(C.start(s, mex, 'local', 'diplomacy').ok, false);
  s.points = 10;
  const deal = () => success(C.start(s, mex, 'local', 'diplomacy'));
  const loss = deal();
  assert.equal(s.points, 5);
  success(C.finish(s, loss, 0));
  assert.equal(C.finish(s, loss, 20).ok, false);
  const win = deal();
  assert.equal(s.points, 0);
  assert.equal(C.finish(reload(s), win, 20).ok, false);
  success(C.finish(s, win, 20));
  assert.equal(s.points, 5);
  const bad = deal();
  assert.equal(C.finish(s, bad, 21).ok, false);
  assert.equal(C.finish(s, bad, 20).ok, false);
  assert.equal(s.countries[mex].happiness, 70);
  assert.equal(s.day, 1);
});

test('regional festivals require full control, share the best venue, skip rebels and cap happiness', () => {
  const s = S.create(fra);
  const region = NATIONS.filter((n) => n.region === 'Western Europe').map((n) => n.id);
  s.points = 1000;
  assert.equal(C.host(s, fra, 'local').ok, false);
  assert.equal(C.host(s, fra, 'region').ok, false);
  assert.equal(C.start(s, fra, 'region', 'diplomacy').ok, false);
  for (const i of region) s.owners[i] = 0;
  s.countries[id('BEL')].venue = 2;
  Object.assign(s.countries[id('DEU')], { happiness: 27, unrest: 2 });
  Object.assign(s.countries[id('CHE')], { happiness: 24, rebels: 1 });
  s.countries[fra].happiness = 95;
  const area = C.area(s, fra, 'region');
  assert.equal(area.complete, true);
  assert.equal(area.ids.length, region.length - 1);
  assert.equal(C.area(s, fra, 'continent').complete, false);
  const event = success(C.start(s, fra, 'region', 'pachinko'));
  const result = success(C.finish(s, event, 25));
  assert.equal(result.saved, 1);
  assert.equal(result.helped, area.ids.length);
  assert.equal(s.countries[fra].happiness, 100);
  assert.equal(s.countries[id('DEU')].happiness, 52);
  assert.equal(s.countries[id('CHE')].happiness, 24);
  assert.equal(s.countries[id('ITA')].happiness, 50);
  s.points = area.price - 1;
  assert.equal(C.host(s, fra, 'region').ok, false);
  s.points++;
  success(C.host(s, fra, 'region'));
  assert.equal(s.points, 0);
  assert.equal(s.countries[id('DEU')].happiness, 82);
  assert.equal(s.countries[id('CHE')].rebels, 1);
  assert.equal(s.countries[id('ITA')].happiness, 50);
});

test('a continent can celebrate together and a happy world streak survives saves and breaks on unrest', () => {
  const s = world();
  const area = C.area(s, mex, 'continent');
  assert.equal(area.label, 'North America');
  assert.ok(area.ids.includes(id('JAM')) && area.ids.includes(id('USA')));
  s.points = area.price;
  success(C.host(s, mex, 'continent'));
  assert.equal(s.countries[id('USA')].happiness, 80);
  assert.equal(s.countries[id('BRA')].happiness, 50);
  for (const c of s.countries) c.happiness = 100;
  success(S.tick(s, C.STREAK - 1));
  assert.ok(!s.medals.includes('Happy world'));
  const saved = reload(s);
  success(S.tick(saved));
  assert.equal(saved.civic.days, C.STREAK);
  assert.ok(saved.medals.includes('Happy world'));
  Object.assign(saved.countries[mex], { happiness: 39, unrest: 3, moodDays: 10 });
  success(S.tick(saved));
  assert.equal(saved.civic.days, 0);
  assert.equal(saved.civic.best, C.STREAK);
  success(C.host(saved, mex, 'region'));
  success(S.tick(saved, C.STREAK));
  assert.equal(saved.civic.days, C.STREAK);
  assert.equal(saved.medals.filter((m) => m === 'Happy world').length, 1);
  assert.deepEqual(reload(saved), saved);
});

test(
  'the offline Citizens screen rescues a legacy campaign and keeps group relief visible on a small laptop',
  { skip: !process.env.ATLAS_WEBKIT },
  async (t) => {
    const fs = require('node:fs');
    const path = require('node:path');
    const { pathToFileURL } = require('node:url');
    const { execFileSync } = require('node:child_process');
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'atlas-citizens-'));
    t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
    execFileSync('unzip', ['-q', path.resolve(__dirname, '../Atlas-Command-Browser.zip'), '-d', dir]);
    const { chromium, webkit } = require('playwright');
    const browser = process.env.ATLAS_CHROME
      ? await chromium.launch({ channel: 'chrome' })
      : await webkit.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1024, height: 540 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const key = 'atlas-command.world.v1';
    const { s, held } = unrestWave();
    s.points = 425;
    s.countries[mex].venue = 2;
    const old = structuredClone(s);
    delete old.civic.localPeace;
    const campaign = {
      version: 1,
      s: old,
      campaign: '123',
      selected: mex,
      speed: 1,
      layer: 'Political',
      route: [],
      prefs: { quality: 'low', motion: false, sound: false, music: false },
    };
    await page.addInitScript(
      ({ key, campaign }) => {
        if (!location.href.endsWith('/Game/index.html')) return;
        const next = sessionStorage.getItem('next');
        if (next || !localStorage.getItem(key)) localStorage.setItem(key, next || JSON.stringify(campaign));
        sessionStorage.removeItem('next');
      },
      { key, campaign },
    );
    const fits = async (...selectors) => {
      for (const sel of ['#sheet', ...selectors]) {
        const bounds = await page.locator(sel).evaluate((el) => {
          const r = el.getBoundingClientRect();
          return [
            r.right - innerWidth,
            r.bottom - innerHeight,
            -r.x,
            -r.y,
            el.scrollWidth - el.clientWidth,
            el.scrollHeight - el.clientHeight,
          ];
        });
        assert.ok(
          bounds.every((x) => x <= 2),
          sel + ' overflow ' + bounds,
        );
      }
    };
    const dashboard = async () => {
      await page.waitForSelector('#loader[hidden]', { state: 'attached' });
      await page.locator('[data-act="citizens"]:visible').first().click();
      await fits('.joy-dashboard');
      assert.equal(await page.locator('.joy-row').count(), 88);
    };
    const preview = async (key) => {
      if (process.env.ATLAS_PREVIEW)
        await page.screenshot({ path: path.join(process.env.ATLAS_PREVIEW, key + '.png') });
    };
    await page.goto(pathToFileURL(path.join(dir, 'Atlas Command/index.html')).href);
    await page.waitForURL(/Game\/index.html$/);
    await dashboard();
    assert.equal(await page.textContent('.joy-stats .low b'), '0');
    assert.equal(await page.textContent('.joy-stats .high b'), '9');
    assert.match(await page.textContent('.joy-peace'), /70 countries/);
    await preview('citizens-peace');
    await page.locator('.joy-dashboard summary').click();
    await fits('.joy-dashboard');
    await page.locator('.joy-dashboard summary').click();
    await page.locator('.joy-tabs [data-act="citizens:regions"]').click();
    await fits('.joy-dashboard');
    await page.locator('.joy-tabs [data-act="citizens"]').click();
    await page.locator('.joy-row .joy-open').first().click();
    await fits('.joy-arcade', '.joy-venue', '.joy-actions');
    await preview('citizens-venue');
    await page.evaluate((next) => sessionStorage.setItem('next', JSON.stringify(next)), { ...campaign, s });
    await page.reload();
    await dashboard();
    const button = page.locator('[data-act="autoFestival:relief"]');
    await fits('.joy-peace');
    assert.match(await button.textContent(), /Help all.*350/);
    await preview('citizens-relief');
    await page.locator('.joy-list').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await fits('.joy-peace button');
    await button.click();
    const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).s, key);
    assert.equal(saved.points, 75);
    assert.equal(saved.day, 1);
    assert.ok(held.every((i) => saved.countries[i].happiness >= 50 && !saved.countries[i].unrest));
    assert.equal(saved.countries.filter((c) => c.happiness === 87).length, 9);
    assert.ok(S.valid(saved));
    assert.deepEqual(errors, []);
  },
);
