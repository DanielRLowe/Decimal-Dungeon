const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../web/strategy.js');
const { NATIONS } = require('../web/campaign-data.js');
const [mex, usa, can, gtm] = ['MEX', 'USA', 'CAN', 'GTM'].map(
  (code) => NATIONS.find((n) => n.code === code).id,
);
function success(result) {
  assert.ok(result.ok, result.reason);
  return result;
}
function resume(s) {
  const saved = JSON.parse(JSON.stringify(s));
  assert.ok(S.valid(saved));
  assert.deepEqual(saved, s);
  return S.upgrade(saved);
}
const side = (s, owner) => s.units.filter((u) => u.owner === owner);
function addUnits(s, count, owner, country, type) {
  for (let i = 0; i < count; i++) s.units.push({ id: s.nextUnit++, owner, country, type, move: null });
}
// Keep the same world and vary only the saved random sequence. Canada holds
// the USA, so losing the destination alone cannot remove the whole faction.
function campaign(ours, theirs, seed = 0, enemyType = 'tank') {
  const s = S.create(mex);
  const owner = s.owners[can];
  assert.equal(s.factions[owner].home, can);
  s.owners[usa] = owner;
  s.units = s.units.filter((u) => u.owner !== 0 && u.owner !== owner);
  addUnits(s, ours, 0, mex, 'infantry');
  addUnits(s, theirs, owner, usa, enemyType);
  s.seed = seed;
  assert.ok(S.valid(s));
  return s;
}
function inRange(losses, band) {
  assert.ok(losses >= band.min && losses <= band.max, losses + ' outside ' + band.min + '–' + band.max);
}

test('100 groups against one take a rival holding without losing anyone', () => {
  for (const seed of [0, 222, 1009813]) {
    const s = campaign(100, 1, seed);
    const owner = s.owners[can];
    const ids = S.readyUnits(s);
    const plan = success(S.order(s, ids, usa, 'overwhelming'));
    assert.equal(plan.surrender, 0);
    assert.equal(plan.losses, 0);
    assert.deepEqual(plan.battle, S.battleEstimate(100, 1));
    success(S.tick(s, plan.days));
    assert.equal(s.owners[usa], 0);
    assert.equal(s.owners[can], owner);
    assert.deepEqual(S.readyUnits(s), ids);
    assert.ok(side(s, 0).every((u) => u.country === usa));
    inRange(1 - side(s, owner).length, plan.battle.them);
    assert.ok(side(s, owner).every((u) => u.country === can));
    assert.ok(S.valid(s));
  }
});

test('100 against 100 removes real groups from both sides with variable, reproducible losses', () => {
  const estimates = S.battleEstimate(100, 100);
  assert.deepEqual(estimates.us, estimates.them);
  assert.ok(estimates.us.min > 0 && estimates.us.max < 100);
  const outcomes = new Set();
  for (const seed of [0, 222, 888]) {
    const s = campaign(100, 100, seed);
    const owner = s.owners[can];
    const ids = S.readyUnits(s);
    const before = structuredClone(s);
    const preview = success(S.previewOrder(s, ids, usa));
    assert.deepEqual(s, before);
    assert.deepEqual(preview.battle, estimates);
    assert.equal(preview.losses, estimates.us.max);
    const plan = success(S.order(s, ids, usa, 'even'));
    assert.deepEqual(plan.battle, preview.battle);
    assert.deepEqual(success(S.tick(s, plan.days - 1)).battles, []);
    assert.equal(side(s, 0).length, 100);
    assert.equal(side(s, owner).length, 100);
    const restored = resume(s);
    const reports = success(S.tick(s)).battles;
    assert.deepEqual(success(S.tick(restored)).battles, reports);
    assert.deepEqual(restored, s);
    assert.equal(s.owners[usa], 0);
    assert.equal(s.owners[can], owner);
    const ours = 100 - side(s, 0).length;
    const theirs = 100 - side(s, owner).length;
    assert.deepEqual(reports, [
      { country: usa, owner, lost: ours, enemyLost: theirs, ours: 100, theirs: 100 },
    ]);
    inRange(ours, estimates.us);
    inRange(theirs, estimates.them);
    assert.ok(
      s.news.some(
        (n) =>
          n.country === usa &&
          n.text.includes('You lost ' + ours + ' of 100') &&
          n.text.includes('Canada lost ' + theirs + ' of 100'),
      ),
    );
    outcomes.add(ours + '/' + theirs);
    assert.ok(S.valid(s));
  }
  assert.ok(outcomes.size > 1);
});

test('matching groups improve the forecast and survivors retain their saved memberships', () => {
  const s = campaign(100, 100, 222, 'jet');
  const ids = S.readyUnits(s);
  const matched = ids.slice(0, 10);
  for (const u of side(s, 0).slice(10)) u.type = 'tank';
  success(S.saveSquad(s, 'Everyone', ids));
  for (const id of ids) success(S.saveSquad(s, 'Group ' + id, [id]));
  const plan = success(S.order(s, ids, usa, 'matches'));
  const plain = S.battleEstimate(100, 100);
  assert.deepEqual(plan.battle, S.battleEstimate(100, 100, matched.length));
  assert.ok(plan.battle.us.max < plain.us.max);
  assert.ok(plan.battle.them.min > plain.them.min);
  assert.equal(plan.discount, 4 * plan.pressure);
  success(S.tick(s, plan.days));
  const survivors = S.readyUnits(s);
  assert.ok(survivors.length < ids.length);
  assert.ok(matched.every((id) => survivors.includes(id)));
  assert.deepEqual(s.squads[0].ids, survivors);
  assert.deepEqual(
    s.squads.slice(1).map((group) => group.ids),
    survivors.map((id) => [id]),
  );
  resume(s);
});

test('the final player group survives even when outnumbered 100 to one', () => {
  const s = campaign(1, 100);
  const ids = S.readyUnits(s);
  const plan = success(S.order(s, ids, usa, 'last'));
  assert.equal(plan.losses, 0);
  assert.deepEqual(plan.battle, S.battleEstimate(1, 100, 0, 0));
  assert.equal(plan.battle.repel, 100);
  const reports = success(S.tick(s, plan.days)).battles;
  assert.equal(reports[0].repelled, true);
  assert.equal(s.owners[usa], s.owners[can]);
  assert.equal(side(s, 0)[0].country, mex);
  assert.equal(side(s, s.owners[can]).length, 100);
  assert.deepEqual(S.readyUnits(s), ids);
  assert.ok(S.valid(s));
});

function twoOrders() {
  const s = campaign(103, 4, 0, 'jet');
  const owner = s.owners[can];
  s.owners[gtm] = owner;
  addUnits(s, 2, owner, gtm, 'tank');
  s.countries[usa].built.push('rail');
  const ids = S.readyUnits(s);
  const first = success(S.order(s, ids.slice(0, 100), usa, 'first'));
  const second = success(S.order(s, ids.slice(100), gtm, 'second'));
  return { s, first, second };
}

test('a second order keeps its price and can reload when the first battle changes rival pressure and focus', () => {
  const { s, first, second } = twoOrders();
  assert.ok(first.days < second.days);
  assert.equal(first.battle.theirs, 4);
  assert.equal(second.battle.theirs, 2);
  assert.equal(second.pressure, 4);
  assert.equal(second.discount, 12);
  const quoted = structuredClone(s.attacks[1]);
  for (const invalid of [{ counter: 'invalid', pressure: 4 }, { counter: 'infantry', pressure: 3 }, null]) {
    const bad = structuredClone(s);
    bad.attacks[1].battle = invalid;
    assert.equal(S.valid(bad), false);
  }
  success(S.tick(s, first.days));
  assert.equal(S.matchup(s, gtm).pressure, 2);
  assert.notEqual(S.matchup(s, gtm).counter, second.counter);
  assert.deepEqual(s.attacks, [quoted]);
  const saved = resume(s);
  success(S.tick(saved, second.days - first.days));
  success(S.tick(s, second.days - first.days));
  assert.deepEqual(saved, s);
  assert.equal(s.owners[gtm], 0);
  assert.equal(s.attacks.length, 0);
  assert.ok(S.valid(s));
});

test('a legacy order keeps its promised outcome and discount when rival focus changes', () => {
  const { s, first, second } = twoOrders();
  delete s.attacks[1].battle;
  s.attacks[1].losses = 0;
  const legacy = resume(s);
  success(S.tick(legacy, first.days));
  assert.notEqual(S.matchup(legacy, gtm).counter, second.counter);
  assert.equal(legacy.attacks[0].discount, second.discount);
  const saved = resume(legacy);
  assert.deepEqual(success(S.tick(saved, second.days - first.days)).battles, []);
  assert.equal(S.readyUnits(saved).length, 103);
  assert.equal(saved.owners[gtm], 0);
  assert.ok(S.valid(saved));
});

test('challenge defense uses nearby groups, protects reserves and applies the match bonus', () => {
  const s = campaign(103, 100, 888, 'jet');
  const owner = s.owners[can];
  s.owners[usa] = 0;
  s.owners[gtm] = owner;
  for (const u of side(s, owner)) u.country = can;
  addUnits(s, 2, owner, gtm, 'jet');
  for (const u of side(s, 0).slice(0, 100)) u.country = usa;
  assert.equal(S.defenseEstimate(s, usa), null);
  s.warnings.push({ owner, target: usa, due: s.day + 2 });
  const estimate = S.defenseEstimate(s, usa);
  assert.deepEqual(estimate, S.battleEstimate(100, 100, 100));
  assert.equal(S.guardRisk(s, usa), estimate.us.max);
  const influence = s.influence + 2 * S.influenceIncome(s) + 10;
  const saved = resume(s);
  const reports = success(S.tick(s, 2)).battles;
  assert.deepEqual(success(S.tick(saved, 2)).battles, reports);
  assert.deepEqual(saved, s);
  assert.equal(s.influence, influence);
  assert.equal(s.owners[usa], 0);
  assert.ok(s.medals.includes('Peacekeeper'));
  assert.deepEqual(reports, [
    {
      country: usa,
      owner,
      lost: 103 - side(s, 0).length,
      enemyLost: 102 - side(s, owner).length,
      ours: 100,
      theirs: 100,
    },
  ]);
  inRange(103 - side(s, 0).length, estimate.us);
  inRange(102 - side(s, owner).length, estimate.them);
  assert.equal(side(s, 0).filter((u) => u.country === mex).length, 3);
  assert.equal(side(s, owner).filter((u) => u.country === gtm).length, 2);
  assert.equal(S.guardRisk(s, usa), 0);
  assert.equal(S.defenseEstimate(s, usa), null);
  assert.ok(S.valid(s));
});

test('a heavily outnumbered group can be turned back, with no duplicate payment or phantom capture', () => {
  const outcomes = new Set();
  for (const seed of [1, 2, 3, 4, 5, 6, 9, 42, 71, 151]) {
    const s = campaign(1, 4, seed);
    const owner = s.owners[usa];
    const before = s.influence;
    const plan = success(S.order(s, S.readyUnits(s), usa, 'risk'));
    assert.ok(plan.battle.repel > 0 && plan.battle.repel < 100);
    const deployed = resume(s);
    const report = success(S.tick(s, plan.days)).battles[0];
    assert.deepEqual(success(S.tick(deployed, plan.days)).battles[0], report);
    assert.deepEqual(s, deployed);
    outcomes.add(s.owners[usa]);
    if (report.repelled) {
      assert.equal(s.owners[usa], owner);
      assert.equal(side(s, 0)[0].country, mex);
      assert.equal(s.influence, before - plan.cost + plan.days * S.influenceIncome(s));
    } else assert.equal(s.owners[usa], 0);
    assert.equal(s.attacks.length, 0);
    assert.ok(S.valid(s));
  }
  assert.equal(outcomes.size, 2);
  assert.equal(S.battleEstimate(2, 4).repel, 0);
  assert.ok(S.battleEstimate(1, 4, 1).repel < S.battleEstimate(1, 4).repel);
});
