const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../web/strategy.js');
const { NATIONS } = require('../web/campaign-data.js');
const id = (code) => NATIONS.find((n) => n.code === code).id;
const mexico = id('MEX'),
  us = id('USA');
function success(result) {
  assert.equal(result.ok, true, result.reason);
  return result;
}
function resume(s) {
  const copy = JSON.parse(JSON.stringify(s));
  assert.ok(S.valid(copy));
  return copy;
}

test('every modern country has a valid start with eight distinct rivals and all its initial routes', () => {
  for (const n of NATIONS) {
    const s = S.create(n.id, n.id);
    assert.ok(S.valid(s), n.name);
    assert.equal(s.factions.length, 9);
    assert.equal(S.total(s), 1);
    assert.equal(s.home, n.id);
    assert.deepEqual(S.frontier(s), n.neighbors);
    assert.equal(S.name(s, n.id), n.name);
    assert.ok(S.capital(s, n.id).name);
  }
});

test('only a connected operation succeeds and duplicate orders cannot spend influence twice', () => {
  const s = S.create(mexico);
  const [gtm, blz, hnd] = ['GTM', 'BLZ', 'HND'].map(id);
  const before = resume(s);
  for (const invalid of [
    [],
    [gtm, gtm],
    [hnd],
    [gtm, us],
    [gtm, blz, hnd, id('SLV')],
    [mexico],
    ['70'],
    [999],
  ]) {
    assert.equal(S.launch(s, invalid, 1).ok, false);
  }
  assert.deepEqual(s, before);
  const plan = success(S.preview(s, [gtm, blz, hnd]));
  assert.deepEqual(plan.paths, [
    [mexico, gtm],
    [gtm, blz],
    [gtm, hnd],
  ]);
  assert.equal(plan.affordable, true);
  assert.equal(
    plan.cost,
    plan.legs.reduce((sum, leg) => sum + leg.cost, 0),
  );
  assert.deepEqual(s, before);
  success(S.launch(s, [gtm, blz, hnd], 1));
  const reward = S.goals(s).find((g) => g.done);
  assert.equal(reward.name, 'New borders');
  assert.equal(s.influence, before.influence - plan.cost + reward.influence);
  assert.equal(s.points, before.points + reward.points);
  assert.match(s.news[0].text, /New borders achieved/);
  assert.equal(S.income(s), 5);
  assert.equal(S.total(s), 4);
  assert.equal(s.operations, 1);
  assert.equal(s.units.filter((u) => u.move).length, 3);
  const restored = resume(s);
  assert.equal(S.launch(restored, [us], '1').ok, false);
  assert.deepEqual(restored, s);
  success(S.tick(s, 4));
  assert.equal(s.units.filter((u) => !u.owner).length, 3);
  assert.ok(!s.units.some((u) => u.transit));
  assert.ok(S.valid(s));
});

test('insufficient influence leaves a legal route intact and launch becomes available at the quoted price', () => {
  const s = S.create(mexico);
  s.influence = 0;
  const before = resume(s);
  const route = [id('GTM')];
  const plan = success(S.preview(s, route));
  assert.equal(plan.affordable, false);
  assert.equal(plan.shortfall, plan.cost);
  assert.equal(S.launch(s, route, 'order').ok, false);
  assert.deepEqual(s, before);
  success(S.tick(s, Math.ceil(plan.shortfall / S.influenceIncome(s))));
  const reserve = s.influence;
  success(S.launch(s, route, 'order'));
  assert.equal(s.influence, reserve - plan.cost);
  assert.equal(S.income(s), 3);
  success(S.tick(s, 100));
  assert.equal(s.influence, S.influenceCap(s));
  resume(s);
});

test('a chosen policy trades off growth, project speed and agreements for ten game days', () => {
  const s = S.create(us);
  assert.equal(s.policy, 'growth');
  assert.equal(S.influenceIncome(s), 3);
  assert.equal(S.setPolicy(s, 'growth').ok, false);
  assert.equal(S.setPolicy(s, '__proto__').ok, false);
  const base = S.canBuild(s, us, 'industry').days;
  success(S.setPolicy(s, 'industry'));
  assert.equal(S.income(s), 4);
  assert.equal(S.influenceIncome(s), 2);
  assert.equal(s.policyUntil, 11);
  success(S.build(s, us, 'industry'));
  assert.equal(s.countries[us].queue.days, Math.ceil(base * 0.75));
  success(S.tick(s, 9));
  assert.equal(S.setPolicy(s, 'diplomacy').ok, false);
  const copy = resume(s);
  success(S.tick(copy));
  success(S.setPolicy(copy, 'diplomacy'));
  assert.equal(S.income(copy), 2);
  assert.equal(S.influenceIncome(copy), 3);
  success(S.agree(copy, mexico, 'trade'));
  assert.equal(S.income(copy), 4);
  assert.equal(S.influenceIncome(copy), 4);
  success(S.cancelPact(copy, mexico));
  assert.equal(S.income(copy), 2);
  assert.equal(S.influenceIncome(copy), 3);
  resume(copy);
});

test('training requires the right facility, an idle counter lowers the quote, and the reward cannot be farmed', () => {
  const s = S.create(us);
  for (const type of Object.keys(S.TROOPS)) {
    const r = S.TROOPS[type];
    assert.ok(Object.hasOwn(S.TROOPS, r.beats));
    assert.equal(S.canTrain(s, us, type).ok, !r.requires);
    assert.equal(S.canTrain(s, mexico, type).ok, false);
  }
  assert.equal(S.train(s, us, 'constructor').ok, false);
  const rival = s.factions.find((f) => f.id && S.matchup(s, f.home).counter === 'ship');
  assert.ok(rival);
  const before = S.matchup(s, rival.home);
  assert.equal(before.matched, false);
  success(S.build(s, us, 'harbor'));
  success(S.tick(s, 7));
  const after = S.matchup(s, rival.home);
  assert.equal(after.support, 1);
  assert.equal(after.cost, before.cost - 4);
  assert.equal(after.matched, true);
  assert.equal(S.TROOPS[after.counter].beats, after.focus);
  success(S.train(s, us, 'ship'));
  const low = resume(s);
  assert.equal(S.train(s, us, 'ship').ok, false);
  assert.deepEqual(s, low);
  const oldPressure = S.matchup(s, rival.home).pressure;
  success(S.tick(s, 30));
  const stronger = S.matchup(s, rival.home);
  assert.ok(stronger.pressure > oldPressure);
  assert.equal(stronger.support, Math.min(2, stronger.pressure));
  const cost = S.TROOPS.ship.cost;
  const points = s.points;
  const reward = S.goals(s).find((g) => g.name === 'New recruits');
  success(S.train(s, us, 'ship'));
  assert.equal(s.points, points - cost + reward.points);
  success(S.train(s, us, 'ship'));
  assert.equal(s.points, points - 2 * cost + reward.points);
  assert.equal(s.medals.filter((m) => m === reward.name).length, 1);
  const copy = resume(s);
  assert.equal(S.goals(copy).find((g) => g.name === reward.name).done, true);
});

test('legacy saves gain a new economy once and validating them never changes the original record', () => {
  const s = S.create(mexico);
  success(S.launch(s, [id('GTM'), id('BLZ')], 'previous-id'));
  for (const k of ['influence', 'policy', 'policyUntil', 'trained']) delete s[k];
  s.medals = ['First expansion'];
  const copy = resume(s);
  assert.deepEqual(s, copy);
  S.upgrade(s);
  assert.ok(S.valid(s));
  assert.equal(s.policy, 'growth');
  assert.equal(s.trained, 0);
  assert.deepEqual(s.rounds, ['previous-id']);
  assert.ok(s.medals.includes('New borders'));
  const again = resume(s);
  S.upgrade(s);
  assert.deepEqual(s, again);
  for (const change of [
    { influence: -1 },
    { influence: S.influenceCap(s) + 1 },
    { policy: '__proto__' },
    { trained: 1.5 },
    { policyUntil: s.day + 11 },
    { policy: undefined },
  ])
    assert.equal(S.valid({ ...s, ...change }), false);
});

test('an alternate board supports an additional country, with independent route and save validation', () => {
  const base = require('../web/campaign-data.js');
  const capitals = require('../web/capitals.js');
  const extra = NATIONS.length;
  const countries = NATIONS.map((n) => (n.id === mexico ? { ...n, neighbors: [...n.neighbors, extra] } : n));
  countries.push({
    ...NATIONS[mexico],
    name: 'New coast',
    code: 'ZZZ',
    id: extra,
    custom: true,
    color: '#01abcd',
    neighbors: [mexico],
    seaNeighbors: [],
  });
  const rules = S.forBoard(
    { ...base, NATIONS: countries },
    {
      ...capitals,
      get: (i) => (i === extra ? { name: 'West shore', x: 0, y: 0 } : capitals.get(i)),
    },
  );
  const s = rules.create(extra);
  assert.equal(rules.capital(s, extra).name, 'West shore');
  assert.equal(s.factions[0].color, '#01abcd');
  assert.deepEqual(rules.frontier(s), [mexico]);
  assert.equal(rules.goals(s).at(-1).target, extra + 1);
  success(rules.launch(s, [mexico], 'custom'));
  success(rules.tick(s, 12));
  assert.ok(rules.valid(s));
  assert.equal(S.valid(s), false);
  assert.equal(rules.valid(S.create(mexico)), false);
  assert.equal(NATIONS.length, extra);
});

test('rival empires specialize, grow and win the race in a passive world, with personalities varying by seed', () => {
  const winners = new Set();
  for (const seed of [41, 42, 43]) {
    const s = S.create(mexico, seed);
    success(S.tick(s, 180));
    assert.ok(s.winner > 0);
    assert.equal(s.owners[s.home], 0);
    const lead = s.owners.indexOf(s.winner);
    assert.equal(S.matchup(s, lead).pressure, 4);
    winners.add(s.winner);
    resume(s);
  }
  assert.ok(winners.size > 1);
});

test('economy honors affordability, queues, refunds and actual completion effects', () => {
  const s = S.create(mexico);
  assert.equal(S.income(s), 2);
  assert.equal(S.build(s, us, 'city').ok, false);
  assert.equal(S.build(s, mexico, 'toString').ok, false);
  success(S.build(s, mexico, 'industry'));
  assert.equal(S.build(s, mexico, 'industry').ok, false);
  assert.equal(S.canBuild(s, mexico, 'city').ok, true);
  success(S.cancelBuild(s, mexico));
  assert.equal(s.points, 60);
  success(S.build(s, mexico, 'industry'));
  success(S.tick(s, 8));
  assert.equal(s.countries[mexico].queue, null);
  assert.ok(s.countries[mexico].built.includes('industry'));
  assert.equal(S.build(s, mexico, 'industry').ok, false);
  assert.equal(S.build(s, mexico, 'airport').ok, false);
  success(S.build(s, mexico, 'city'));
  assert.equal(s.countries[mexico].queue.days, 3);
  success(S.tick(s, 3));
  assert.equal(S.income(s), 4);
  success(S.tick(s, 8));
  success(S.build(s, mexico, 'university'));
  success(S.tick(s, 5));
  assert.equal(S.income(s), 5);
  const start = s.points;
  success(S.launch(s, [us], 'test-bonus'));
  assert.equal(s.points, start + 5);
  assert.ok(S.valid(s));
});

test('rail, airports, and harbors give different movement options and survive reload', () => {
  const s = S.create(us);
  const haiti = id('HTI');
  assert.ok(!S.frontier(s).includes(haiti));
  success(S.build(s, us, 'harbor'));
  success(S.tick(s, 7));
  assert.ok(S.frontier(s).includes(haiti));
  success(S.launch(s, [mexico, id('GTM')], 'land'));
  success(S.launch(s, [haiti], 'water'));
  success(S.build(s, us, 'rail'));
  success(S.tick(s, 6));
  const tank = s.units.find((u) => !u.owner && u.type === 'tank');
  const destination = tank.country === us ? id('GTM') : us;
  assert.ok(S.destinations(s, tank.id).includes(destination));
  success(S.move(s, tank.id, destination));
  assert.equal(S.move(s, tank.id, destination).ok, false);
  assert.equal(tank.move.end, s.day + 1);
  const copy = resume(s);
  success(S.tick(copy, 3));
  assert.equal(copy.units.find((u) => u.id === tank.id).country, destination);
  success(S.tick(copy, 40));
  success(S.build(copy, us, 'airport'));
  success(S.tick(copy, 9));
  const jet = copy.units.find((u) => !u.owner && u.type === 'jet');
  assert.equal(S.destinations(copy, jet.id).length, S.total(copy) - 1);
  success(S.move(copy, jet.id, mexico));
  success(S.tick(copy));
  assert.equal(jet.country, mexico);
  assert.ok(S.valid(copy));
});

test('agreements change the economy, block conflicting operations, and can be canceled', () => {
  const s = S.create(mexico);
  const base = S.income(s);
  success(S.agree(s, us, 'trade'));
  assert.equal(S.income(s), base + 1);
  assert.equal(S.launch(s, [us], 1).ok, false);
  success(S.agree(s, us, 'alliance'));
  assert.equal(S.income(s), base + 2);
  assert.equal(S.relation(s, us), 'alliance');
  success(S.cancelPact(s, us));
  assert.equal(S.income(s), base);
  success(S.launch(s, [us], 1));
  assert.equal(S.agree(s, us, 'peace').ok, false);
  assert.ok(S.valid(s));
});

test('warnings allow ten days to move a group or agree to peace, with the founding country always safe', () => {
  const s = S.create(mexico);
  success(S.launch(s, [us], 1));
  success(S.tick(s, 2));
  const u = s.units.find((unit) => unit.country === us);
  success(S.move(s, u.id, mexico));
  while (!s.warnings.length && s.day < 50) success(S.tick(s));
  const warning = s.warnings[0];
  assert.equal(warning.target, us);
  assert.equal(warning.due, s.day + 10);
  const defend = resume(s),
    peace = resume(s);
  success(S.move(defend, u.id, us));
  success(S.tick(defend, 10));
  assert.equal(defend.owners[us], 0);
  assert.ok(defend.medals.includes('Peacekeeper'));
  success(S.agree(peace, s.factions[warning.owner].home, 'peace'));
  assert.equal(peace.warnings.length, 0);
  success(S.tick(peace, 10));
  assert.equal(peace.owners[us], 0);
  success(S.tick(s, 9));
  assert.equal(s.owners[us], 0);
  success(S.tick(s));
  assert.equal(s.owners[us], warning.owner);
  success(S.tick(s, 400));
  assert.ok(S.valid(s));
  assert.equal(s.owners[mexico], 0);
});

test('player edits preserve stable country IDs and validate imported locations and orders', () => {
  const s = S.create(us);
  assert.equal(S.rename(s, mexico, 'Mine').ok, false);
  assert.equal(S.relocate(s, us, 0, 0).ok, false);
  const original = S.capital(s, us);
  success(S.rename(s, us, '  My   nation ', 'Beacon'));
  success(S.setFlag(s, 'Stars', '#125abc'));
  success(S.relocate(s, us, original.x + 0.01, original.y));
  assert.equal(S.name(s, us), 'My nation');
  assert.equal(S.capital(s, us).name, 'Beacon');
  assert.notEqual(S.capital(s, us).x, original.x);
  const copy = resume(s);
  success(S.relocate(copy, us));
  success(S.rename(copy, us));
  assert.deepEqual(S.capital(copy, us), original);
  assert.equal(S.name(copy, us), 'United States');
  s.countries[us].site = { x: 0, y: 0 };
  assert.equal(S.valid(s), false);
  copy.countries[us].queue = { key: '__proto__', days: 1 };
  assert.equal(S.valid(copy), false);
});

test('simulation deterministic through reload and an entire victory campaign past 25 countries', () => {
  const s = S.create();
  for (let i = 0; i < 200 && S.total(s) < 195; i++) {
    const route = [];
    for (let j = 0; j < 3; j++) {
      const choices = S.frontier(s, route);
      if (!choices.length) break;
      route.push(choices[0]);
    }
    const plan = success(S.preview(s, route));
    if (plan.affordable) success(S.launch(s, route, i));
    const copy = resume(s);
    success(S.tick(s, 4));
    for (let day = 0; day < 4; day++) success(S.tick(copy));
    assert.deepEqual(copy, s);
  }
  assert.equal(S.total(s), 195);
  assert.equal(s.winner, 0);
  assert.equal(s.victory, true);
  assert.ok(s.medals.includes('United world'));
  assert.ok(S.goals(s).find((g) => g.name === 'Partners').done);
  for (let i = 0; i < 5; i++) success(S.build(s, i, 'city'));
  success(S.train(s, s.home, 'infantry'));
  success(S.train(s, s.home, 'infantry'));
  success(S.tick(s, 5));
  assert.ok(S.goals(s).every((g) => g.done));
  assert.ok(S.valid(s));
});
