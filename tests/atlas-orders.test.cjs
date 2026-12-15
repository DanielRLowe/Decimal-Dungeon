const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../web/strategy.js');
const { NATIONS } = require('../web/campaign-data.js');
const id = (code) => NATIONS.find((n) => n.code === code).id;
const [mex, gtm, hnd, usa, can, hti] = ['MEX', 'GTM', 'HND', 'USA', 'CAN', 'HTI'].map(id);
const unit = (s, id) => s.units.find((u) => u.id === id);
const copy = (s) => JSON.parse(JSON.stringify(s));
function success(result) {
  assert.equal(result.ok, true, result.reason);
  return result;
}
function resume(s) {
  const save = copy(s);
  assert.ok(S.valid(save), 'valid save for day ' + s.day);
  return S.upgrade(save);
}

test('named groups persist and can be edited or removed without moving the pieces', () => {
  let s = S.create(mex);
  assert.deepEqual(S.readyUnits(s), [1, 2, 3]);
  const selected = [2, 3];
  const alpha = success(S.saveSquad(s, '  North   Team  ', selected)).id;
  selected.shift();
  const beta = success(S.saveSquad(s, 'South', [1])).id;
  s = resume(s);
  assert.deepEqual(s.squads, [
    { id: alpha, name: 'North Team', ids: [2, 3] },
    { id: beta, name: 'South', ids: [1] },
  ]);
  const before = resume(s);
  for (const name of [' north team ', '  ', '<b>', 'x'.repeat(61), null, 12])
    assert.equal(S.saveSquad(s, name, [1]).ok, false);
  for (const ids of [[], null, [1, 1], ['1'], [1, 4], [999], Array(1)])
    assert.equal(S.saveSquad(s, 'Other', ids).ok, false);
  assert.equal(S.saveSquad(s, 'South', [2], alpha).ok, false);
  assert.equal(S.saveSquad(s, 'Other', [2], 999).ok, false);
  assert.equal(S.removeSquad(s, 999).ok, false);
  assert.deepEqual(s, before);
  assert.equal(success(S.saveSquad(s, 'North', [2], alpha)).id, alpha);
  success(S.removeSquad(s, beta));
  assert.deepEqual(s.squads, [{ id: alpha, name: 'North', ids: [2] }]);
  assert.ok(success(S.saveSquad(s, 'South', [1, 3])).id > beta);
  assert.deepEqual(s.units, before.units);
  assert.equal(s.operations, 0);
  resume(s);
});

test('group orders debit the selected matchup, meet across holdings, and pay out once on arrival', () => {
  let s = S.create(mex);
  const before = resume(s);
  const good = success(S.previewOrder(s, [1], gtm));
  const other = success(S.previewOrder(s, [2], gtm));
  assert.equal(good.discount, 4);
  assert.equal(other.discount, 0);
  assert.equal(good.cost, other.cost - 4);
  assert.equal(good.days, 2);
  assert.equal(good.attack, true);
  assert.deepEqual(s, before);
  success(S.order(s, [1], gtm, 'first'));
  assert.equal(s.influence, before.influence - good.cost);
  assert.equal(s.owners[gtm], -1);
  assert.equal(S.total(s), 1);
  assert.deepEqual(S.readyUnits(s), [2, 3]);
  assert.deepEqual(unit(s, 1).move, { from: mex, to: gtm, start: 1, end: 3 });
  success(S.tick(s));
  assert.equal(s.owners[gtm], -1);
  s = resume(s);
  success(S.tick(s));
  assert.equal(s.owners[gtm], 0);
  assert.equal(unit(s, 1).country, gtm);
  assert.ok(s.medals.includes('First expansion'));
  assert.deepEqual(S.readyUnits(s), [1, 2, 3]);
  const points = s.points,
    income = S.income(s),
    reserve = s.influence,
    daily = S.influenceIncome(s);
  assert.ok(S.orderTargets(s, S.readyUnits(s)).includes(hnd));
  const group = success(S.order(s, S.readyUnits(s), hnd, 'second'));
  assert.equal(group.days, 4);
  assert.deepEqual(group.routes, [
    { id: 1, path: [hnd] },
    { id: 2, path: [gtm, hnd] },
    { id: 3, path: [gtm, hnd] },
  ]);
  assert.equal(group.paths.length, 2);
  assert.equal(s.attacks[0].due, 7);
  assert.equal(s.influence, reserve - group.cost);
  assert.equal(unit(s, 1).move.end, 7);
  assert.deepEqual(S.readyUnits(s), []);
  success(S.tick(s, 2));
  s = resume(s);
  assert.equal(unit(s, 2).country, gtm);
  assert.deepEqual(unit(s, 2).move, { from: gtm, to: hnd, start: 5, end: 7 });
  success(S.tick(s));
  assert.equal(s.owners[hnd], -1);
  assert.equal(S.goals(s)[0].done, false);
  success(S.tick(s));
  assert.equal(s.owners[hnd], 0);
  assert.deepEqual(s.attacks, []);
  const goal = S.goals(s)[0];
  assert.ok(goal.done);
  assert.equal(s.points, points + 4 * income + goal.points);
  assert.equal(s.influence, reserve - group.cost + 4 * daily + goal.influence);
  assert.deepEqual(
    S.readyUnits(s).map((i) => unit(s, i).country),
    [hnd, hnd, hnd],
  );
  success(S.tick(s));
  assert.equal(s.medals.filter((m) => m === goal.name).length, 1);
  assert.equal(s.operations, 2);
  resume(s);
});

test('invalid, unaffordable, replayed and conflicting orders leave the world untouched', () => {
  const s = S.create(mex);
  const before = resume(s);
  for (const ids of [[], null, [4], [2, 2], [1, 4], ['1'], [999]]) {
    assert.deepEqual(S.orderTargets(s, ids), []);
    assert.equal(S.order(s, ids, gtm, 1).ok, false);
  }
  for (const target of [hnd, mex, '70', null, -1, 999]) assert.equal(S.order(s, [1], target, 1).ok, false);
  assert.deepEqual(s, before);
  success(S.agree(s, gtm, 'peace'));
  assert.equal(S.order(s, [1], gtm, 1).ok, false);
  assert.ok(!S.orderTargets(s, [1]).includes(gtm));
  success(S.cancelPact(s, gtm));
  s.influence = 0;
  const preview = success(S.previewOrder(s, [1], gtm));
  assert.equal(preview.affordable, false);
  assert.equal(preview.shortfall, preview.cost);
  const poor = resume(s);
  assert.equal(S.order(s, [1], gtm, 1).ok, false);
  assert.deepEqual(s, poor);
  s.influence = 50;
  success(S.order(s, [1], gtm, 1));
  const pending = resume(s);
  assert.ok(!S.frontier(s).includes(gtm));
  assert.ok(!S.orderTargets(s, [2]).includes(gtm));
  assert.equal(S.order(s, [2], gtm, 2).ok, false);
  assert.equal(S.order(s, [2], usa, '1').ok, false);
  assert.equal(S.order(s, [1], usa, 2).ok, false);
  assert.equal(S.launch(s, [gtm], 2).ok, false);
  assert.equal(S.agree(s, gtm, 'trade').ok, false);
  assert.deepEqual(s, pending);
  success(S.order(s, [2], usa, 2));
  assert.equal(s.attacks.length, 2);
  success(S.tick(s, 2));
  assert.equal(S.total(s), 3);
  assert.ok(s.medals.includes('Three flags'));
  assert.deepEqual(s.attacks, []);
  resume(s);
});

test('rivals retain their holdings until arrival and friendly group moves are free', () => {
  let s = S.create(usa);
  const rival = s.owners[can];
  s.seed = 1; // Neither group is lost on this trip.
  assert.ok(rival > 0);
  const plan = success(S.order(s, [1, 2], can, 1));
  assert.ok(plan.cost > 15);
  success(S.tick(s, plan.days - 1));
  assert.equal(s.owners[can], rival);
  s = resume(s);
  success(S.tick(s));
  assert.equal(s.owners[can], 0);
  assert.ok(!s.units.some((u) => u.owner === rival));
  const before = s.influence;
  const back = success(S.order(s, S.readyUnits(s), usa, 2));
  assert.equal(back.attack, false);
  assert.deepEqual(back.units, [1, 2]);
  assert.deepEqual(back.skipped, [3]);
  assert.deepEqual(S.readyUnits(s), [3]);
  assert.equal(s.influence, before);
  assert.equal(unit(s, 1).country, can);
  assert.deepEqual(s.attacks, []);
  success(S.tick(s, back.days));
  assert.equal(unit(s, 1).country, usa);
  resume(s);
});

test('a ship stays behind on inland trips and can travel both ways on a harbor link', () => {
  const s = S.create(usa);
  success(S.build(s, usa, 'harbor'));
  success(S.tick(s, 7));
  const ship = s.units.find((u) => u.owner === 0 && u.type === 'ship').id;
  assert.ok(!S.orderTargets(s, [ship]).includes(mex));
  const mixed = success(S.order(s, S.readyUnits(s), mex, 1));
  assert.deepEqual(mixed.skipped, [ship]);
  assert.deepEqual(S.readyUnits(s), [ship]);
  const overseas = success(S.order(s, [ship], hti, 2));
  assert.deepEqual(overseas.paths, [[usa, hti]]);
  resume(s);
  success(S.tick(s, overseas.days));
  assert.equal(unit(s, ship).country, hti);
  const home = success(S.order(s, [ship], usa, 3));
  assert.deepEqual(home.paths, [[hti, usa]]);
  success(S.tick(s, home.days));
  assert.equal(unit(s, ship).country, usa);
  resume(s);
});

test('leaving a named group on a border defends it, while a lost route cancels and refunds a pending order', () => {
  const s = S.create(mex);
  success(S.saveSquad(s, 'Border', [2, 3]));
  success(S.order(s, [1], usa, 1));
  success(S.tick(s, 2));
  success(S.order(s, [1], mex, 2));
  while (!s.warnings.length && s.day < 50) success(S.tick(s));
  const warning = s.warnings[0];
  assert.equal(warning.target, usa);
  const defend = resume(s);
  const guards = resume(s);
  for (const id of [2, 3]) unit(guards, id).country = usa;
  assert.equal(S.exposedBorder(guards, [1, 2]), null);
  assert.equal(S.exposedBorder(guards, [2, 3]), usa);
  success(S.order(defend, defend.squads[0].ids, usa, 3));
  success(S.tick(defend, warning.due - defend.day));
  assert.equal(defend.owners[usa], 0);
  assert.ok(defend.medals.includes('Peacekeeper'));
  resume(defend);
  success(S.tick(s, warning.due - s.day - 1));
  s.influence = 60;
  const income = S.influenceIncome(s);
  const plan = success(S.order(s, [1, 2], can, 3));
  assert.equal(plan.days, 4);
  success(S.tick(s));
  assert.equal(s.owners[usa], warning.owner);
  assert.equal(s.influence, 60 + income);
  assert.deepEqual(s.attacks, []);
  assert.deepEqual(S.readyUnits(s), [1, 2, 3]);
  assert.ok(s.news.some((n) => n.text.includes('influence was returned')));
  success(S.tick(s, 150));
  assert.equal(s.owners[mex], 0);
  assert.notEqual(s.owners[can], 0);
  resume(s);
});

test('old saves migrate once and projects retain their original duration', () => {
  const s = S.create(mex);
  success(S.setPolicy(s, 'industry'));
  success(S.build(s, mex, 'industry'));
  const queue = s.countries[mex].queue;
  assert.equal(queue.duration, 6);
  success(S.tick(s, 2));
  assert.equal(queue.duration, 6);
  assert.equal(queue.days, 4);
  for (const bad of [null, 0, 3, 4.5, 9]) {
    const invalid = copy(s);
    invalid.countries[mex].queue.duration = bad;
    assert.equal(S.valid(invalid), false);
  }
  delete queue.duration;
  for (const k of ['squads', 'nextSquad', 'attacks']) delete s[k];
  const legacy = copy(s);
  assert.ok(S.valid(s));
  assert.deepEqual(s, legacy);
  S.upgrade(s);
  assert.deepEqual(s.attacks, []);
  assert.deepEqual(s.squads, []);
  assert.equal(s.nextSquad, 1);
  const upgraded = copy(s);
  S.upgrade(s);
  assert.deepEqual(s, upgraded);
  success(S.tick(s, 4));
  assert.ok(s.countries[mex].built.includes('industry'));
  resume(s);
});

test('reject corrupt saves with missing or inconsistent groups, routes, quotes and travel dates', () => {
  const s = S.create(mex);
  success(S.saveSquad(s, 'Blue', [1]));
  success(S.saveSquad(s, 'Green', [2]));
  success(S.order(s, [1], gtm, 1));
  resume(s);
  for (const mutate of [
    (x) => delete x.nextSquad,
    (x) => (x.squads = null),
    (x) => (x.nextSquad = 1),
    (x) => (x.squads[1].id = 1),
    (x) => (x.squads[1].name = 'BLUE'),
    (x) => (x.squads[0].name = '<script>'),
    (x) => (x.squads[0].ids = [1, 1]),
    (x) => (x.squads[0].ids = [4]),
    (x) => (x.attacks = []),
    (x) => x.attacks.push(x.attacks[0]),
    (x) => (x.attacks[0].id = 'not-issued'),
    (x) => (x.attacks[0].ids = [2]),
    (x) => (x.attacks[0].ids = [1, 1]),
    (x) => x.attacks[0].cost++,
    (x) => (x.attacks[0].discount = 0),
    (x) => x.attacks[0].due++,
    (x) => (x.attacks[0].to = usa),
    (x) => (x.pacts[gtm] = 'peace'),
    (x) => (unit(x, 1).route = [mex, gtm]),
    (x) => (unit(x, 1).move = null),
    (x) => unit(x, 1).move.end++,
    (x) => unit(x, 1).move.start++,
    (x) => (unit(x, 2).move = unit(x, 1).move),
  ]) {
    const invalid = copy(s);
    mutate(invalid);
    assert.equal(S.valid(invalid), false, String(mutate));
  }
});

test('every start has a playable neighbor and group orders can complete the entire map', () => {
  for (const country of NATIONS) {
    const start = S.create(country.id);
    const ids = S.readyUnits(start);
    assert.deepEqual(S.orderTargets(start, ids), country.neighbors, country.name);
    const plan = success(S.previewOrder(start, ids, country.neighbors[0]));
    assert.ok(plan.affordable, country.name);
  }
  const s = S.create();
  for (let i = 0; i < 500 && S.total(s) < NATIONS.length; i++) {
    const ready = new Set(S.readyUnits(s));
    for (const target of S.frontier(s)) {
      const adjacent = NATIONS[target].neighbors.filter((n) => s.owners[n] === 0);
      // Captured ports may open crossings outside the original map graph.
      adjacent.push(...S.harborExtras(target).filter((n) =>
        s.owners[n] === 0 && s.countries[n].built.includes('harbor'),
      ));
      const existing = s.units.find((u) => ready.has(u.id) && adjacent.includes(u.country));
      const member = existing?.id ?? S.train(s, adjacent[0], 'infantry').unit;
      if (!member) break;
      if (!S.previewOrder(s, [member], target).affordable) break;
      success(S.order(s, [member], target, s.operations));
      ready.delete(member);
    }
    success(S.tick(s));
    assert.ok(S.valid(s));
  }
  assert.equal(S.total(s), NATIONS.length);
  assert.ok(s.victory);
  assert.ok(s.medals.includes('United world'));
  assert.ok(s.medals.includes('One world'));
  resume(s);
});
