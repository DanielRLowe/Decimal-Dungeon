const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../web/strategy.js');
const { NATIONS } = require('../web/campaign-data.js');
const [mex, usa, gtm, hnd, nic, cri, pol, ukr] = 'MEX USA GTM HND NIC CRI POL UKR'
  .split(' ')
  .map((code) => NATIONS.find((n) => n.code === code).id);
const unit = (s, id) => s.units.find((u) => u.id === id);
const destination = (u) => u.route?.at(-1) ?? u.move?.to ?? u.country;
function success(result) {
  assert.ok(result.ok, result.reason);
  return result;
}
function reload(s) {
  const copy = JSON.parse(JSON.stringify(s));
  assert.ok(S.valid(copy), 'save on day ' + s.day);
  return S.upgrade(copy);
}

// The north has multiple rivals just one link from home. The south has a
// single rival two links away, with a second holding behind its border.
function frontier() {
  const s = S.create(mex);
  s.owners[usa] = s.owners[gtm] = s.owners[hnd] = 0;
  s.owners[nic] = s.owners[cri] = 2;
  // Freeze unrelated expansion so any change to the line comes from the test.
  for (const c of s.countries) c.protectedUntil = 100;
  assert.ok(S.valid(s));
  return s;
}

test('a standing order follows a rival border after a capture, survives reload and settles in place', () => {
  const s = frontier();
  // Keep the test about automatic repositioning. Normal would recruit a
  // defender in Nicaragua before the attack and could remove unit 3.
  success(S.setDifficulty(s, 1));
  const group = success(S.saveSquad(s, 'South', [1])).id;
  const before = structuredClone(s);
  const plan = success(S.guardPlan(s, group, 'rival:2'));
  assert.deepEqual(
    plan.moves.map(({ id, from, to, days }) => [id, from, to, days]),
    [[1, mex, hnd, 4]],
  );
  assert.deepEqual(s, before, 'a preview never issues an order or rolls the random sequence');
  success(S.setGuard(s, group, 'rival:2'));
  assert.equal(s.squads[0].guard, 'rival:2');
  assert.equal(unit(s, 1).move.to, gtm);
  assert.equal(destination(unit(s, 1)), hnd);
  assert.equal(unit(s, 2).move, null);
  for (const key of ['points', 'influence', 'attacks', 'seed', 'day', 'owners'])
    assert.deepEqual(s[key], before[key], key);

  const restored = reload(s);
  for (const campaign of [s, restored]) {
    success(S.tick(campaign, 4));
    assert.equal(unit(campaign, 1).country, hnd);
    const attack = success(S.order(campaign, [3], nic, 'take'));
    success(S.tick(campaign, attack.days));
    assert.equal(campaign.owners[nic], 0);
    success(S.order(campaign, [3], hnd, 'withdraw'));
    success(S.tick(campaign, 3));
    assert.equal(unit(campaign, 1).country, nic, 'the new frontier is one country farther south');
    for (let day = 0; day < 8; day++) {
      success(S.tick(campaign));
      assert.equal(unit(campaign, 1).move, null);
      assert.equal(unit(campaign, 1).country, nic);
      assert.equal(campaign.owners[cri], 2, 'guard duty never crosses the border');
      assert.deepEqual(campaign.attacks, []);
    }
  }
  assert.deepEqual(s, restored);
  reload(s);
});

test('a reachable challenge takes priority over an easier gap, including arrival on the deadline', () => {
  const s = frontier();
  s.countries[gtm].built.push('rail');
  s.warnings = [{ owner: 2, target: hnd, due: s.day + 2 }];
  const group = success(S.saveSquad(s, 'Mobile', [1])).id;
  success(S.setGuard(s, group, 'all'));
  assert.equal(destination(unit(s, 1)), hnd);
  const { battles } = success(S.tick(s, 2));
  assert.equal(battles[0].country, hnd);
  assert.equal(s.owners[hnd], 0);
  assert.equal(s.warnings.length, 0);
  if (battles[0].lost) assert.deepEqual(s.squads, [], 'losing the last member ends that assignment');
  reload(s);
});

test('guards spread across gaps, account for incoming help and stay through a challenge', () => {
  const s = frontier();
  const group = success(S.saveSquad(s, 'Patrol', [1, 2])).id;
  success(S.setGuard(s, group, 'all'));
  assert.deepEqual(new Set([1, 2].map((id) => destination(unit(s, id)))), new Set([usa, hnd]));
  success(S.tick(s, 4));
  for (const id of [1, 2]) assert.equal(unit(s, id).move, null);

  const other = frontier();
  success(S.order(other, [3], usa, 'north'));
  const reserve = success(S.saveSquad(other, 'Reserve', [1])).id;
  success(S.setGuard(other, reserve, 'all'));
  assert.equal(destination(unit(other, 1)), hnd);

  const pinned = frontier();
  unit(pinned, 1).country = usa;
  pinned.warnings = [{ target: usa, owner: 1, due: pinned.day + 7 }];
  const north = success(S.saveSquad(pinned, 'North', [1])).id;
  success(S.setGuard(pinned, north, 'rival:2'));
  success(S.tick(pinned, 3));
  assert.equal(unit(pinned, 1).move, null);
  assert.equal(unit(pinned, 1).country, usa);
  reload(pinned);
});

test('a group can start before the first rival appears and stays on friendly territory', () => {
  const s = S.create(mex);
  s.owners[gtm] = 0;
  const patrol = success(S.saveSquad(s, 'First border', [1])).id;
  success(S.setGuard(s, patrol, 'all'));
  assert.equal(destination(unit(s, 1)), gtm);
  success(S.tick(s, 2));
  assert.equal(unit(s, 1).country, gtm);
  assert.equal(S.total(s), 2);
  assert.deepEqual(s.attacks, []);
  reload(s);
});

test('a non-aggression pact pauses cover on that rival border and trade permits it', () => {
  const s = frontier();
  const patrol = success(S.saveSquad(s, 'South', [1])).id;
  success(S.agree(s, nic, 'peace'));
  success(S.setGuard(s, patrol, 'rival:2'));
  success(S.tick(s, 2));
  assert.equal(unit(s, 1).move, null);
  success(S.agree(s, nic, 'trade'));
  success(S.tick(s));
  assert.equal(destination(unit(s, 1)), hnd);
  reload(s);
});

test('local orders honor disconnected territory and routes specific to each type', () => {
  const s = frontier();
  s.owners[pol] = 0;
  s.owners[ukr] = 4;
  unit(s, 1).type = 'ship';
  unit(s, 2).type = 'jet';
  const local = success(S.saveSquad(s, 'Local', [1, 2, 3])).id;
  success(S.setGuard(s, local, 'near:' + pol));
  assert.equal(unit(s, 1).move, null);
  assert.equal(unit(s, 3).move, null);
  assert.equal(unit(s, 2).move.to, pol);
  success(S.tick(s));
  assert.equal(unit(s, 2).country, pol);
  reload(s);
});

test('a lost base or a defeated rival releases its assignment and preserves the saved group', () => {
  const s = frontier();
  s.warnings = [{ owner: 2, target: hnd, due: s.day + 1 }];
  const local = success(S.saveSquad(s, 'Local', [1])).id;
  success(S.setGuard(s, local, 'near:' + hnd));
  assert.equal(unit(s, 1).move, null, 'the four-day journey would arrive too late');
  success(S.tick(s));
  assert.equal(s.owners[hnd], 2);
  assert.deepEqual(reload(s).squads, [{ id: local, name: 'Local', ids: [1] }]);

  for (const instant of [false, true]) {
    const campaign = frontier();
    const target = campaign.factions[1].home;
    const north = success(S.saveSquad(campaign, 'North', [1])).id;
    success(S.setGuard(campaign, north, 'rival:1'));
    if (instant) success(S.launch(campaign, [target], 'capture'));
    else {
      const attack = success(S.order(campaign, [2, 3], target, 'capture'));
      success(S.tick(campaign, attack.days));
    }
    assert.equal(campaign.owners[target], 0);
    assert.deepEqual(reload(campaign).squads, [{ id: north, name: 'North', ids: [1] }]);
  }
});

test('assignment and release preserve a journey already in progress', () => {
  const s = frontier();
  const group = success(S.saveSquad(s, 'South', [1])).id;
  success(S.order(s, [1], gtm, 'first'));
  const journey = structuredClone(unit(s, 1));
  success(S.setGuard(s, group, 'rival:2'));
  assert.deepEqual(unit(s, 1), journey);
  success(S.tick(s, 2));
  assert.equal(unit(s, 1).country, gtm);
  assert.equal(destination(unit(s, 1)), hnd);
  success(S.setGuard(s, group, null));
  assert.equal(Object.hasOwn(s.squads[0], 'guard'), false);
  success(S.tick(s, 2));
  assert.equal(unit(s, 1).country, hnd);
  success(S.order(s, [1], mex, 'home'));
  success(S.tick(s, 8));
  assert.equal(unit(s, 1).country, mex);
  assert.equal(unit(s, 1).move, null);
  reload(s);
});

test('older saved groups may overlap, but a member cannot hold two active assignments', () => {
  const s = frontier();
  const first = success(S.saveSquad(s, 'First', [1])).id;
  const second = success(S.saveSquad(s, 'Second', [1, 2])).id;
  assert.deepEqual(reload(s), s);
  success(S.setGuard(s, first, 'rival:2'));
  const before = structuredClone(s);
  assert.equal(S.setGuard(s, second, 'all').ok, false);
  assert.deepEqual(s, before);
  const corrupt = structuredClone(s);
  corrupt.squads[1].guard = 'all';
  assert.equal(S.valid(corrupt), false);
  success(S.saveSquad(s, 'Second', [2], second));
  success(S.setGuard(s, second, 'rival:1'));
  assert.equal(S.saveSquad(s, 'Second', [1, 2], second).ok, false);
  assert.deepEqual(s.squads[1].ids, [2]);
  success(S.removeSquad(s, first));
  success(S.saveSquad(s, 'Second', [1, 2], second));
  reload(s);
});

test('invalid scopes are rejected in previews, orders and backups without changing the campaign', () => {
  const s = frontier();
  const group = success(S.saveSquad(s, 'Patrol', [1])).id;
  const before = structuredClone(s);
  for (const scope of ['', 'north', 'near:-1', 'near:99999', 'rival:0', 'rival:99', 'rival:1x', {}, 2]) {
    assert.equal(S.guardPlan(s, group, scope).ok, false, String(scope));
    assert.equal(S.setGuard(s, group, scope).ok, false, String(scope));
    const invalid = structuredClone(s);
    invalid.squads[0].guard = scope;
    assert.equal(S.valid(invalid), false, String(scope));
  }
  assert.equal(S.setGuard(s, group, 'near:' + nic).ok, false);
  assert.equal(S.setGuard(s, group + 1, 'all').ok, false);
  assert.deepEqual(s, before);
});
