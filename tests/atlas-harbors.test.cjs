const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../web/strategy.js');
const { NATIONS } = require('../web/campaign-data.js');
const B = require('../web/atlas-borders.js');
const id = (code) => NATIONS.find((n) => n.code === code).id;

test('harbors work on every open coast and add no permanent borders', () => {
  const inland = new Set(
    `
    AFG AND ARM AUT AZE BDI BFA BLR BOL BTN BWA CAF CHE CZE ETH HUN KAZ KGZ LAO LIE LSO LUX
    MDA MKD MLI MNG MWI NER NPL PRY RWA SMR SRB SSD SVK SWZ TCD TJK TKM UGA UZB VAT ZMB ZWE
  `
      .trim()
      .split(/\s+/),
  );
  for (const n of NATIONS) {
    const s = S.create(n.id);
    const routes = S.harborRoutes(n.id);
    assert.equal(!!routes.length, !inland.has(n.code), n.name);
    assert.equal(S.canBuild(s, n.id, 'harbor').ok, !!routes.length, n.name);
    assert.deepEqual(S.frontier(s), n.neighbors);
    assert.deepEqual(routes, [...n.seaNeighbors, ...S.harborExtras(n.id)]);
    assert.equal(new Set(routes).size, routes.length);
    for (const to of routes) assert.ok(S.harborRoutes(to).includes(n.id), n.name);
    for (const to of S.harborExtras(n.id)) assert.ok(!n.neighbors.includes(to), n.name);
  }
  assert.deepEqual(S.harborRoutes(null), []);
  assert.deepEqual(S.harborExtras(-1), []);
});

for (const [home, targets] of [
  ['ISR', ['CYP']],
  ['OMN', ['IRN', 'PAK']],
]) {
  test(home + ' can open a harbor, reload, sail to a new country and return', () => {
    const from = id(home);
    let s = S.create(from);
    for (const c of s.countries) c.protectedUntil = 100;
    assert.deepEqual(S.harborExtras(from), targets.map(id));
    const crossing = id(targets[0]);
    assert.ok(!S.frontier(s).includes(crossing));
    assert.ok(S.build(s, from, 'harbor').ok);
    S.tick(s, 6);
    assert.ok(S.valid(s));
    assert.ok(!S.frontier(s).includes(crossing));
    s = S.upgrade(structuredClone(s));
    S.tick(s);
    const ship = s.units.find((u) => !u.owner && u.type === 'ship').id;
    assert.deepEqual(S.orderTargets(s, [ship]), targets.map(id));
    assert.ok(S.frontier(s).includes(crossing));
    const order = S.order(s, [ship], crossing, 'crossing');
    assert.ok(order.ok, order.reason);
    assert.ok(S.valid(s));
    s = S.upgrade(structuredClone(s));
    S.tick(s, order.days);
    assert.equal(s.owners[crossing], 0);
    assert.ok(!s.countries[crossing].built.includes('harbor'));
    const trip = S.order(s, [ship], from, 'return');
    assert.ok(trip.ok, trip.reason);
    S.tick(s, trip.days);
    assert.equal(s.units.find((u) => u.id === ship).country, from);
    assert.ok(S.valid(s));
  });
}

test('an inland harbor cannot be started or smuggled into a save queue', () => {
  const s = S.create(id('MNG'));
  assert.match(S.build(s, s.home, 'harbor').reason, /coast/);
  s.countries[s.home].queue = { key: 'harbor', days: 7, duration: 7 };
  assert.equal(S.valid(s), false);
});

test('custom regions sharing a land border with the parent need their own coast', () => {
  const design = ['Tennessee', 'Texas'].map((name) => ({
    name,
    source: 'USA',
    color: '#a1cdef',
    capital: 'Town',
    regions: [AtlasRegions.regions.findIndex((r) => r.code === 'USA' && r.name === name)],
  }));
  const { board, capitals } = B.compile(design);
  const game = S.forBoard(board, capitals);
  const [inland, coast] = board.NATIONS.slice(-2);
  assert.equal(inland.seaNeighbors.length, 0);
  assert.equal(coast.seaNeighbors.length, 0);
  assert.equal(game.canBuild(game.create(inland.id), inland.id, 'harbor').ok, false);
  const s = game.create(coast.id);
  assert.ok(game.build(s, coast.id, 'harbor').ok);
  assert.ok(game.valid(s));
  game.tick(s, 7);
  const [to] = game.harborExtras(coast.id);
  assert.ok(game.frontier(s).includes(to));
  assert.ok(game.harborExtras(to).includes(coast.id));
  assert.ok(!S.harborExtras(to).includes(coast.id));
});
