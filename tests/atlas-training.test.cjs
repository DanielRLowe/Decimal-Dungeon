const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../web/strategy.js');
const nations = require('../web/campaign-data.js').NATIONS;
const code = (c) => nations.find((n) => n.code === c).id;
const mex = code('MEX'),
  gtm = code('GTM');
function success(result) {
  assert.ok(result.ok, result.reason);
  return result;
}
function reload(s) {
  const saved = JSON.parse(JSON.stringify(s));
  assert.ok(S.valid(saved));
  assert.deepEqual(S.upgrade(saved), s);
  return saved;
}

test('a mixed order uses one site and exact prices, awards the milestone once and saves the whole group', () => {
  const s = S.create(mex);
  const counts = { infantry: 4, tank: 2, jet: 1, ship: 1 };
  s.countries[mex].built = ['industry', 'airport', 'harbor'];
  s.medals.push('Building boom');
  s.points = 4 * 18 + 2 * 28 + 36 + 30;
  const before = structuredClone(s);
  const quote = success(S.previewTraining(s, mex, counts, 'new'));
  assert.equal(quote.cost, s.points);
  assert.equal(quote.count, 8);
  assert.deepEqual(s, before);
  const order = success(S.trainBatch(s, mex, counts, 'new'));
  assert.equal(order.squadName, quote.squadName);
  assert.deepEqual(s.squads, [{ id: order.squadId, name: quote.squadName, ids: order.units }]);
  assert.equal(order.units.length, 8);
  assert.equal(s.trained, 8);
  assert.equal(s.points, 18);
  assert.equal(s.influence, before.influence + 12);
  assert.equal(s.seed, before.seed);
  assert.deepEqual(s.countries, before.countries);
  assert.equal(s.day, before.day);
  assert.equal(s.news.filter((n) => n.text.includes('ready in')).length, 1);
  const fresh = s.units.filter((u) => order.units.includes(u.id));
  assert.ok(fresh.every((u) => u.country === mex && !u.owner && !u.move && !u.transit));
  for (const [type, n] of Object.entries(counts))
    assert.equal(fresh.filter((u) => u.type === type).length, n);
  const saved = reload(s);
  const single = success(S.train(saved, mex, 'infantry'));
  assert.ok(S.readyUnits(saved).includes(single.unit));
  assert.equal(saved.points, 0);
  assert.equal(saved.medals.filter((m) => m === 'New recruits').length, 1);
  assert.equal(saved.squads[0].ids.length, 8);
  reload(saved);
});

test('invalid, unavailable, over-budget or stale orders never spend points or create partial units', () => {
  const s = S.create(mex);
  s.points = 36;
  const before = structuredClone(s);
  const check = (counts, squadId = null, id = mex) => {
    assert.equal(S.previewTraining(s, id, counts, squadId).ok, false);
    assert.equal(S.trainBatch(s, id, counts, squadId).ok, false);
    assert.deepEqual(s, before);
  };
  for (const n of [-1, 0, 1.2, NaN, Infinity, 2 ** 53, '2', null, true]) check({ infantry: n });
  for (const q of [null, {}, [], 1, 'infantry', { infantry: 1, constructor: 1 }, { infantry: 1, tank: 1 }])
    check(q);
  check({ infantry: 3 }); // The New recruits reward is earned only after the purchase.
  check({ infantry: 1 }, 999);
  check({ infantry: 1 }, 'new', gtm);
  success(S.previewTraining(s, mex, { infantry: 2 }));
  s.points--;
  assert.equal(S.trainBatch(s, mex, { infantry: 2 }, 'new').ok, false);
  assert.deepEqual(s, { ...before, points: 35 });
  reload(s);
});

test('Max preserves the other rows, respects each site and caps one enormous order', async () => {
  const { trainingMax } = await import('../atlas/training.js');
  const s = S.create(mex);
  s.owners[gtm] = 0;
  s.countries[mex].built = ['industry'];
  s.points = 100;
  const order = { infantry: 2, tank: 1 };
  assert.equal(trainingMax(s, mex, 'infantry', order), 4);
  assert.equal(trainingMax(s, mex, 'tank', order), 2);
  assert.equal(trainingMax(s, gtm, 'tank', order), 0);
  assert.equal(trainingMax(s, mex, 'infantry', { tank: 4 }), 0);
  assert.equal(trainingMax(s, mex, 'tank', { infantry: NaN }), 0);
  assert.deepEqual(order, { infantry: 2, tank: 1 });
  s.points = 10000000;
  assert.equal(trainingMax(s, mex, 'infantry', order), S.TRAIN_LIMIT - 1);
  const before = structuredClone(s);
  assert.equal(S.trainBatch(s, mex, { infantry: S.TRAIN_LIMIT, tank: 1 }).ok, false);
  assert.deepEqual(s, before);
  const batch = success(S.trainBatch(s, mex, { infantry: S.TRAIN_LIMIT - 1, tank: 1 }));
  assert.equal(batch.units.length, S.TRAIN_LIMIT);
  assert.equal(s.points, before.points - batch.cost + 18);
  assert.equal(s.squads.length, 0);
  reload(s);
});

test('a named batch can join active guard duty without interrupting its existing members', () => {
  const s = S.create(mex);
  s.owners[gtm] = 0;
  success(S.saveSquad(s, 'mexico 1', [1]));
  const created = success(S.trainBatch(s, mex, { infantry: 1 }, 'new'));
  assert.equal(created.squadName, 'Mexico 2');
  const group = s.squads[1];
  success(S.setGuard(s, group.id, 'all'));
  const earlier = structuredClone(s.units.find((u) => u.id === created.units[0]));
  assert.equal(earlier.move.to, gtm);
  const batch = success(S.trainBatch(s, mex, { infantry: 2 }, group.id));
  assert.equal(batch.squadName, group.name);
  assert.deepEqual(group.ids, [...created.units, ...batch.units]);
  assert.deepEqual(
    s.units.find((u) => u.id === earlier.id),
    earlier,
  );
  assert.equal(group.guard, 'all');
  const saved = reload(s);
  success(S.tick(saved));
  assert.ok(saved.units.filter((u) => batch.units.includes(u.id)).every((u) => u.move?.to === gtm));
  reload(saved);
});
