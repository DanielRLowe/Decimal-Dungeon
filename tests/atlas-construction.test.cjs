const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../web/strategy.js');
const { NATIONS } = require('../web/campaign-data.js');
const id = (code) => NATIONS.find((n) => n.code === code).id;
const [usa, mex, can, tiny] = ['USA', 'MEX', 'CAN', 'VAT'].map(id);
const success = (result) => assert.ok(result.ok, result.reason);
function resume(s) {
  const copy = JSON.parse(JSON.stringify(s));
  assert.ok(S.valid(copy));
  return S.upgrade(copy);
}

test('country size sets building sites and local storage, including custom countries', () => {
  const s = S.create(usa);
  for (const [code, slots] of [
    ['SGP', 2],
    ['CHE', 3],
    ['GBR', 4],
    ['DEU', 5],
    ['FRA', 6],
  ]) {
    const capacity = 40 + slots * 10;
    assert.deepEqual(S.constructionInfo(s, id(code)), {
      slots,
      used: s.countries[id(code)].built.length,
      capacity,
      available: capacity,
      recovery: 5,
      projects: [],
    });
  }
  for (const item of Object.values(S.BUILDINGS))
    assert.ok(Number.isSafeInteger(item.materials) && item.materials > 0);
  const borders = require('../web/atlas-borders.js');
  const region = AtlasRegions.regions.findIndex((r) => r.code === 'USA' && r.name === 'Tennessee');
  const { board, capitals } = borders.compile([
    { source: 'USA', regions: [region], name: 'Tennessee', capital: 'Knoxville', color: '#fc8414' },
  ]);
  const local = S.forBoard(board, capitals);
  const custom = local.create(board.NATIONS.at(-1).id);
  assert.equal(local.constructionInfo(custom, custom.home).slots, 4);
  assert.equal(local.constructionInfo(custom, usa).slots, 6);
  success(local.build(custom, custom.home, 'city'));
  success(local.build(custom, custom.home, 'industry'));
  assert.ok(local.valid(custom));
});

test('a small country can start two projects and keep training even when full', () => {
  const s = S.create(tiny);
  assert.match(S.canBuild(s, tiny, 'harbor').reason, /coast/);
  success(S.build(s, tiny, 'city'));
  success(S.build(s, tiny, 'industry'));
  assert.equal(s.points, 0);
  assert.equal(S.constructionInfo(s, tiny).available, 5);
  s.points = 500;
  success(S.train(s, tiny, 'infantry'));
  assert.equal(S.constructionInfo(s, tiny).available, 5);
  for (const days of [0, 5, 3]) {
    success(S.tick(s, days));
    assert.equal(S.constructionInfo(s, tiny).used, 2);
    assert.match(S.canBuild(s, tiny, 'rail').reason, /sites/);
    assert.ok(S.valid(s));
  }
  assert.deepEqual(s.countries[tiny].built, ['city', 'industry']);
  success(S.train(s, tiny, 'infantry'));
});

test('materials recover locally while points are shared, and failed starts spend nothing', () => {
  const s = S.create(mex);
  s.owners[usa] = 0;
  success(S.build(s, mex, 'airport'));
  assert.match(S.canBuild(s, mex, 'university').reason, /points/);
  s.points = 300;
  success(S.build(s, mex, 'university'));
  const before = structuredClone(s);
  assert.match(S.build(s, mex, 'university').reason, /already/i);
  assert.match(S.build(s, mex, 'industry').reason, /10 more materials/);
  assert.equal(S.build(s, can, 'industry').ok, false);
  assert.deepEqual(s, before);
  success(S.build(s, usa, 'industry'));
  assert.equal(S.constructionInfo(s, usa).available, 65);
  success(S.tick(s, 2));
  assert.equal(S.constructionInfo(s, mex).available, 35);
  assert.equal(S.constructionInfo(s, usa).available, 75);
  success(S.build(s, mex, 'industry'));
  assert.equal(S.constructionInfo(s, mex).available, 0);
  success(S.train(s, mex, 'infantry'));
  success(S.tick(s, 25));
  assert.equal(S.constructionInfo(s, mex).available, 100);
  assert.equal(S.constructionInfo(s, usa).available, 100);
});

test('concurrent projects can finish out of order or together with each reward granted once', () => {
  const s = S.create(usa);
  s.points = 500;
  const playerGroups = () => s.units.filter((u) => !u.owner).map((u) => u.type);
  const start = playerGroups();
  success(S.build(s, usa, 'airport'));
  success(S.tick(s));
  success(S.build(s, usa, 'industry'));
  success(S.build(s, usa, 'city'));
  success(S.tick(s, 5));
  const c = s.countries[usa];
  assert.deepEqual(c.built, ['city']);
  assert.deepEqual(S.projects(c), [
    { key: 'airport', days: 3, duration: 9 },
    { key: 'industry', days: 3, duration: 8 },
  ]);
  assert.deepEqual(S.constructionInfo(s, usa).projects, S.projects(c));
  success(S.build(s, usa, 'university'));
  const copy = resume(s);
  success(S.tick(copy, 3));
  success(S.tick(s, 3));
  assert.deepEqual(s, copy);
  assert.deepEqual(playerGroups(), [...start, 'jet', 'tank']);
  assert.deepEqual(c.built, ['city', 'airport', 'industry']);
  assert.deepEqual(c.queue, { key: 'university', days: 7, duration: 10 });
  success(S.tick(s, 7));
  assert.equal(S.canBuild(s, usa, 'rail').days, 3);
  assert.deepEqual(playerGroups(), [...start, 'jet', 'tank']);
  assert.deepEqual(S.projects(c), []);
  assert.equal(c.queue, null);
  assert.ok(S.valid(s));
});

test('cancel by project or default to the first with capped refunds and no lost progress', () => {
  const s = S.create(usa);
  s.points = 500;
  for (const key of ['industry', 'city', 'rail']) success(S.build(s, usa, key));
  success(S.tick(s, 2));
  const before = structuredClone(s);
  assert.equal(S.cancelBuild(s, usa, 'airport').ok, false);
  assert.deepEqual(s, before);
  success(S.cancelBuild(s, usa, 'city'));
  assert.equal(s.points, before.points + 25);
  assert.equal(S.constructionInfo(s, usa).available, 55);
  assert.equal(S.cancelBuild(s, usa, 'city').ok, false);
  success(S.cancelBuild(s, usa));
  assert.deepEqual(S.projects(s.countries[usa]), [{ key: 'rail', days: 4, duration: 6 }]);
  success(S.cancelBuild(s, usa, 'rail'));
  assert.equal(s.points, before.points + 80);
  assert.equal(S.constructionInfo(s, usa).available, 100);
  assert.equal(S.constructionInfo(s, usa).used, 0);
  assert.ok(S.valid(s));
});

test('losing a country cancels every active project and keeps completed buildings', () => {
  const s = S.create(mex);
  s.owners[usa] = 0;
  s.countries[usa].built.push('city');
  s.warnings.push({ owner: s.owners[can], target: usa, due: 3 });
  s.points = 200;
  const expected = s.points + 2 * S.income(s);
  success(S.build(s, usa, 'airport'));
  success(S.build(s, usa, 'industry'));
  success(S.tick(s, 2));
  assert.equal(s.owners[usa], s.owners[can]);
  assert.equal(s.points, expected);
  assert.deepEqual(s.countries[usa].built, ['city']);
  assert.deepEqual(S.projects(s.countries[usa]), []);
  assert.equal(S.constructionInfo(s, usa).available, 100);
  assert.ok(S.valid(s));
});

test('old saves retain their buildings and paid project beyond the new limit', () => {
  const s = S.create(tiny);
  for (const c of s.countries) delete c.materials;
  s.countries[tiny].built = ['city', 'rail', 'university'];
  s.countries[tiny].queue = { key: 'industry', days: 2 };
  const previous = structuredClone(s);
  assert.ok(S.valid(s));
  assert.equal(S.constructionInfo(s, tiny).available, 60);
  assert.deepEqual(s, previous);
  const loaded = resume(s);
  assert.deepEqual(resume(loaded), loaded);
  assert.equal(loaded.points, previous.points);
  assert.equal(S.constructionInfo(loaded, tiny).used, 4);
  assert.match(S.build(loaded, tiny, 'airport').reason, /sites/);
  success(S.tick(loaded, 2));
  assert.deepEqual(loaded.countries[tiny].built, ['city', 'rail', 'university', 'industry']);
  assert.equal(loaded.countries[tiny].materials, 60);
  assert.ok(S.valid(loaded));
});

test('backup validation rejects malformed resources, duplicate work and impossible parallel projects', () => {
  const s = S.create(tiny);
  success(S.build(s, tiny, 'city'));
  success(S.build(s, tiny, 'industry'));
  for (const change of [
    ...[null, -1, 0.5, '4', 61].map((value) => (c) => (c.materials = value)),
    (c) => (c.queue = null),
    (c) => (c.parallel = {}),
    (c) => (c.parallel[0] = null),
    (c) => (c.parallel[0] = { ...c.queue }),
    (c) => (c.parallel[0].key = '__proto__'),
    (c) => (c.parallel[0].days = 0),
    (c) => (c.parallel[0].duration = 4),
    (c) => (c.parallel[0].duration = 9),
    (c) => c.built.push('rail'),
    (c) => c.parallel.push({ key: 'rail', days: 1, duration: 6 }),
  ]) {
    const copy = structuredClone(s);
    change(copy.countries[tiny]);
    assert.equal(S.valid(copy), false);
  }
});
