const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../web/strategy.js');
const { NATIONS } = require('../web/campaign-data.js');
const id = (code) => NATIONS.find((n) => n.code === code).id;
const [mex, gtm, hnd, slv, usa, deu, pol, ukr, rus, fra] = 'MEX GTM HND SLV USA DEU POL UKR RUS FRA'
  .split(' ')
  .map(id);
const unit = (s, id) => s.units.find((u) => u.id === id);
let D;
test.before(async () => {
  D = await import('../atlas/deployment.js');
});

function success(result) {
  assert.ok(result.ok, result.reason);
  return result;
}

// Two southern holdings border one rival. A third frontier lies north of
// the capital. The southernmost trip from home takes two separate legs.
function frontier() {
  const s = S.create(mex);
  s.owners[gtm] = s.owners[hnd] = s.owners[usa] = 0;
  s.owners[slv] = 2;
  // The post needs a guard or it would be joining peacefully.
  s.units.find((u) => u.owner === 2).country = slv;
  assert.ok(S.valid(s));
  return s;
}

test('the destination search finds a route through friendly land and suggests the nearest ready unit', () => {
  const s = S.create(deu);
  const blocked = D.deployment(s, ukr);
  assert.deepEqual(blocked.suggested, []);
  assert.equal(blocked.options.size, 0);
  assert.ok(blocked.reason);
  s.owners[pol] = 0;
  unit(s, 3).country = pol;
  const before = structuredClone(s);
  const target = D.deployment(s, ukr);
  assert.deepEqual(target.options.get(1), { from: deu, days: 4 });
  assert.deepEqual(target.options.get(3), { from: pol, days: 2 });
  assert.deepEqual(target.suggested, [3]);
  assert.equal(target.reason, '');
  assert.deepEqual(s, before);
  success(S.order(s, [3], deu, 'return'));
  assert.ok(!D.deployment(s, ukr).options.has(3));
  success(S.agree(s, ukr, 'peace'));
  assert.equal(D.deployment(s, ukr).options.size, 0);
});

test('frontier excludes home, peaceful neighbors and allies, but trade still permits a challenge', () => {
  const s = S.create(deu);
  s.owners[pol] = 0;
  s.owners[rus] = 1;
  s.owners[fra] = 2;
  s.points = 100;
  const edges = () => D.borders(s).map((r) => r.id);
  assert.deepEqual(edges(), [pol]);
  success(S.agree(s, rus, 'trade'));
  assert.deepEqual(edges(), [pol]);
  success(S.agree(s, rus, 'peace'));
  assert.deepEqual(edges(), []);
  success(S.agree(s, rus, 'alliance'));
  assert.deepEqual(edges(), []);
  success(S.cancelPact(s, rus));
  assert.deepEqual(edges(), [pol]);
});

test('last guards stay on the frontier even if a manual order could move them', () => {
  const s = frontier();
  unit(s, 1).country = gtm;
  unit(s, 2).country = usa;
  unit(s, 3).country = hnd;
  const target = D.deployment(s, usa);
  assert.deepEqual([...target.options.keys()], [1, 3]);
  assert.deepEqual(target.suggested, []);
  assert.match(target.reason, /guard|border/i);
  unit(s, 3).country = gtm;
  assert.equal(D.coverPlan(s).length, 1);
  s.warnings = [{ owner: 2, target: gtm, due: s.day + 8 }];
  assert.deepEqual(D.coverPlan(s), [], 'even spare defenders stay during a challenge');
});

test('incoming coverage counts the final destination and includes every remaining travel day', () => {
  const s = frontier();
  success(S.order(s, [1], hnd, 'reinforce'));
  const warning = { owner: 2, target: hnd, due: s.day + 3 };
  s.warnings = [warning];
  const arrival = (id) => {
    const { incoming, late } = D.borders(s).find((r) => r.id === id);
    return { incoming, late };
  };
  assert.deepEqual(arrival(gtm), { incoming: 0, late: 0 });
  assert.deepEqual(arrival(hnd), { incoming: 0, late: 1 });
  assert.equal(D.recommendRecruit(s).id, hnd);
  s.countries[hnd].built.push('rail');
  assert.deepEqual(arrival(hnd), { incoming: 1, late: 0 }, 'arrival on the deadline is in time');
  assert.ok(!D.coverPlan(s).some((m) => m.to === hnd));
});

test('the enclosure list leads with countries closest to joining and separates protected territory', () => {
  const s = frontier();
  const blz = id('BLZ');
  s.units.find((u) => u.owner === 2).country = s.factions[2].home;
  assert.deepEqual(
    D.borders(s).map((r) => r.id),
    [usa],
  );
  s.day = 9;
  s.enclosures[slv] = 7;
  s.enclosures[blz] = 6;
  assert.deepEqual(
    D.enclosures(s).map((e) => e.id),
    [slv, blz],
  );
  success(S.agree(s, slv, 'trade'));
  assert.deepEqual(
    D.enclosures(s).map((e) => [e.id, e.eligible]),
    [
      [blz, true],
      [slv, false],
    ],
  );
});

test('border coverage prioritizes urgent reachable destinations, skips late trips and never spends influence', () => {
  const s = frontier();
  unit(s, 1).country = unit(s, 2).country = gtm;
  s.warnings = [
    { owner: 1, target: usa, due: s.day + 5 },
    { owner: 2, target: hnd, due: s.day + 2 },
  ];
  const before = structuredClone(s);
  const plan = D.coverPlan(s);
  assert.deepEqual(
    plan.map((m) => m.to),
    [hnd, usa],
  );
  assert.deepEqual(
    plan.map((m) => m.from),
    [gtm, mex],
  );
  assert.equal(new Set(plan.map((m) => m.id)).size, plan.length);
  assert.deepEqual(s, before);
  s.warnings[1].due--;
  assert.deepEqual(
    D.coverPlan(s).map((m) => m.to),
    [usa],
  );
  s.warnings[1].due++;
  success(D.cover(s, plan, 'move'));
  assert.equal(s.influence, before.influence);
  assert.equal(s.points, before.points);
  assert.equal(s.operations, 2);
  assert.deepEqual(s.attacks, []);
  assert.equal(D.borders(s).find((r) => r.id === gtm).guards, 1);
  assert.deepEqual(D.coverPlan(s), []);
  assert.ok(S.valid(s));
});

test('a stale plan or failure on the second order cannot leave the first group in transit', () => {
  const s = frontier();
  const first = D.coverPlan(s);
  assert.ok(first.length >= 2);
  unit(s, first[0].id).country = first[0].to;
  const changed = structuredClone(s);
  assert.equal(D.cover(s, first, 'move').ok, false);
  assert.deepEqual(s, changed);
  const second = D.coverPlan(s);
  assert.ok(second.length >= 2);
  s.rounds = ['move-2'];
  s.operations = 1;
  const before = structuredClone(s);
  assert.equal(D.cover(s, second, 'move').ok, false);
  assert.deepEqual(s, before, 'the second confirmation reused an existing order ID');
});

test('recruit advice selects an exposed holding, respects facilities and only replaces losses on owned land', () => {
  const s = frontier();
  s.warnings = [{ owner: 1, target: usa, due: s.day + 6 }];
  const first = D.recommendRecruit(s);
  assert.equal(first.id, usa);
  assert.equal(first.type, 'infantry');
  s.countries[usa].built.push('harbor');
  const ready = D.recommendRecruit(s);
  assert.equal(ready.type, S.matchup(s, id('CAN')).counter);
  assert.equal(ready.cost, S.TROOPS[ready.type].cost);
  success(S.canTrain(s, ready.id, ready.type));
  s.points = 18;
  assert.equal(D.recommendRecruit(s).type, 'infantry');
  assert.equal(D.recommendRecruit(s, [], slv), null);
  assert.equal(D.recommendRecruit(s, [], gtm).id, gtm);
  unit(s, 1).country = gtm;
  assert.equal(D.recommendRecruit(s, [], gtm), null);
  assert.equal(D.recommendRecruit(s, []), null);
});

test('a challenged guard at risk takes precedence over open borders without a deadline', () => {
  const s = frontier();
  s.warnings = [{ owner: 1, target: usa, due: s.day + 4 }];
  s.units.push({ ...s.units.find((u) => u.owner === 1), id: s.nextUnit++ });
  unit(s, 1).country = usa;
  const [warning] = D.borders(s);
  assert.equal(warning.id, usa);
  assert.equal(warning.guards, 1);
  assert.equal(warning.risk, 1);
  assert.equal(D.recommendRecruit(s).id, usa);
  unit(s, 2).country = usa;
  assert.equal(D.borders(s)[0].risk, 2); // Even clashes still carry risk for both guards.
  s.warnings = [];
  assert.equal(D.borders(s).find((row) => row.id === usa).risk, 0);
  assert.notEqual(D.recommendRecruit(s).id, usa);
});

test('project recommendations are affordable, respect materials and allow different projects in parallel', () => {
  const s = S.create(mex);
  s.points = 0;
  assert.equal(D.recommendProject(s), null);
  s.points = S.BUILDINGS.city.cost;
  assert.equal(D.recommendProject(s).key, 'city');
  s.points = 100;
  success(S.setPolicy(s, 'industry'));
  s.countries[mex].built.push('industry');
  const before = structuredClone(s);
  const recommendation = D.recommendProject(s);
  assert.equal(recommendation.id, mex);
  assert.equal(recommendation.key, 'city');
  assert.equal(recommendation.days, success(S.canBuild(s, mex, recommendation.key)).days);
  assert.equal(recommendation.cost, S.BUILDINGS.city.cost);
  assert.deepEqual(s, before);
  success(S.build(s, mex, recommendation.key));
  assert.equal(D.recommendProject(s).key, 'university');
  s.countries[mex].materials = 0;
  assert.equal(D.recommendProject(s), null);
});

test('a closer border guard is listed before the recommended spare when attacking', () => {
  const s = S.create(deu);
  s.owners[pol] = 0;
  s.owners[ukr] = 2;
  unit(s, 3).country = pol;
  const before = structuredClone(s);
  const trip = D.deployment(s, ukr);
  assert.equal([...trip.options.keys()][0], 3);
  assert.deepEqual(
    [...trip.options.values()].map((t) => t.days),
    [2, 4, 4],
  );
  assert.ok(trip.guards.has(3));
  assert.equal(trip.options.get(trip.suggested[0]).days, 4);
  assert.deepEqual(s, before);
  unit(s, 1).type = 'jet';
  unit(s, 2).type = 'ship';
  const travel = D.deployment(s, ukr);
  assert.deepEqual([...travel.options.keys()], [1, 3]);
  assert.deepEqual(
    [...travel.options.values()].map((t) => t.days),
    [2, 2],
  );
});

test('automatic suggestions respect guard duty while the player can still issue a manual order', () => {
  const s = frontier();
  const g = success(S.saveSquad(s, 'Reserve', [1, 2])).id;
  success(S.setGuard(s, g, 'rival:8'));
  assert.deepEqual(
    D.coverPlan(s).map((m) => m.id),
    [3],
  );
  assert.deepEqual(D.deployment(s, usa).suggested, [3]);
  success(S.order(s, [1], gtm, 'override'));
  success(S.tick(s, 2));
  assert.equal(unit(s, 1).country, gtm);
  assert.equal(S.guardDuty(s).get(1).id, g);
});

test('the roster and moves use the fastest route even when rail requires an extra link', () => {
  const s = S.create(deu);
  const [aut, svk] = ['AUT', 'SVK'].map(id);
  for (const i of [aut, svk, pol, ukr]) s.owners[i] = 0;
  assert.equal(D.deployment(s, ukr).options.get(1).days, 4);
  s.countries[aut].built.push('rail');
  s.countries[svk].built.push('rail');
  assert.equal(D.deployment(s, ukr).options.get(1).days, 3);
  const route = success(S.order(s, [1], ukr, 'via-rail'));
  assert.deepEqual(route.routes[0].path, [aut, svk, ukr]);
  success(S.tick(s, 3));
  assert.equal(unit(s, 1).country, ukr);
  assert.ok(S.valid(s));
});
