const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../web/strategy.js');
const { NATIONS } = require('../web/campaign-data.js');
const id = (code) => NATIONS.find((n) => n.code === code).id;
const [egy, mng, chn, kaz, rus, ukr] = ['EGY', 'MNG', 'CHN', 'KAZ', 'RUS', 'UKR'].map(id);
const unit = (s, id) => s.units.find((u) => u.id === id);
const copy = (s) => JSON.parse(JSON.stringify(s));
function resume(s) {
  const saved = copy(s);
  assert.ok(S.valid(saved), 'invalid save on day ' + saved.day);
  assert.deepEqual(saved, s);
  return S.upgrade(saved);
}
function success(r) {
  assert.equal(r.ok, true, r.reason);
  return r;
}

function egypt() {
  const s = S.create(egy, 1);
  const rival = s.owners[mng];
  assert.equal(s.factions[rival].home, mng);
  s.day = 2; // Start just after Mongolia's turn, with two days before arrival.
  s.owners[chn] = s.owners[kaz] = rival;
  s.owners[rus] = s.owners[ukr] = 0;
  unit(s, 1).country = unit(s, 2).country = rus;
  unit(s, 3).country = ukr;
  const guard = s.units.find((u) => u.owner === rival);
  guard.type = 'infantry';
  // This fixture has just two universities. The rival's starting airport
  // would also pay out the three-buildings milestone on surrender.
  s.countries[mng].built = [];
  s.units.push({ ...guard, id: s.nextUnit++, country: chn });
  s.countries[egy].built = ['university'];
  s.countries[kaz].built = ['university'];
  s.medals.push('New borders');
  s.influence = 100;
  s.warnings.push({ owner: rival, target: rus, due: s.day + 2 });
  return resume(s);
}

test('Egypt takes the Mongolian home and receives its holdings once, including completed buildings', () => {
  const s = egypt();
  const rival = s.owners[mng];
  const before = copy(s);
  assert.equal(S.surrender(s, mng), 2);
  assert.equal(S.surrender(s, chn), 0);
  assert.equal(S.surrender(s, egy), 0);
  assert.equal(S.surrender(s, 999), 0);
  const preview = success(S.previewOrder(s, [2], mng));
  assert.equal(preview.surrender, 2);
  assert.equal(preview.battle.theirs, 1);
  assert.equal(preview.battle.us.min, 0);
  assert.equal(S.previewOrder(s, [1], chn).surrender, 0);
  assert.deepEqual(s, before);
  success(S.order(s, [2], mng, 'home'));
  success(S.tick(s));
  assert.equal(S.total(s, rival), 3);
  const reload = resume(s);
  success(S.tick(s));
  success(S.tick(reload));
  assert.deepEqual(s, reload);
  for (const i of [mng, chn, kaz]) {
    assert.equal(s.owners[i], 0);
    assert.equal(s.countries[i].protectedUntil, s.day + 15);
  }
  assert.equal(S.surrender(s, mng), 0);
  assert.equal(S.total(s, rival), 0);
  assert.equal(S.total(s), 6);
  assert.equal(S.income(s), S.income(before) + 4);
  assert.equal(s.points, before.points + 2 * S.income(before) + 3 * 5);
  assert.equal(s.influence, before.influence + 2 * S.influenceIncome(before) - preview.cost);
  assert.equal(s.warnings.length, 0);
  assert.ok(!s.units.some((u) => u.owner === rival));
  assert.equal(S.empire(s).reserves, 1);
  assert.equal(s.news.filter((m) => m.text.includes('surrendered')).length, 1);
  success(S.tick(s, 30));
  assert.equal(S.total(s, rival), 0);
  resume(s);
});

test('the estimate follows live territory and includes countries gained before arrival', () => {
  const s = egypt();
  const rival = s.owners[mng];
  s.day = 1; // Mongolia next expands on day two.
  const plan = success(S.order(s, [2], mng, 'home'));
  assert.equal(plan.surrender, 2);
  success(S.tick(s));
  const claims = NATIONS.filter((n) => s.owners[n.id] === rival);
  assert.equal(claims.length, 4);
  assert.equal(S.surrender(s, mng), 3);
  const restored = resume(s);
  success(S.tick(restored));
  assert.ok(claims.every((n) => restored.owners[n.id] === 0));
  assert.ok(!restored.units.some((u) => u.owner === rival));
  assert.equal(S.total(restored), 7);
  resume(restored);
});

test('same-day and later orders become friendly trips, refunding the price and canceling losses', () => {
  for (const homeFirst of [true, false]) {
    const s = egypt();
    const before = copy(s);
    let primary;
    if (homeFirst) primary = success(S.order(s, [2], mng, 'home'));
    const simultaneous = success(S.order(s, [1], chn, 'same'));
    const later = success(S.order(s, [3], kaz, 'later'));
    if (!homeFirst) primary = success(S.order(s, [2], mng, 'home'));
    assert.equal(simultaneous.days, primary.days);
    assert.ok(later.days > primary.days);
    assert.equal(simultaneous.losses, 1);
    assert.equal(later.losses, 0); // No local defenders in Kazakhstan.
    assert.equal(s.influence, before.influence - primary.cost - simultaneous.cost - later.cost);
    success(S.tick(s, primary.days));
    assert.deepEqual(s.attacks, []);
    assert.equal(s.influence, before.influence + primary.days * S.influenceIncome(before) - primary.cost);
    assert.equal(s.operations, 3);
    assert.equal(unit(s, 1).country, chn);
    assert.equal(unit(s, 2).country, mng);
    assert.equal(unit(s, 3).move.to, kaz);
    assert.ok(s.news.some((n) => n.text.includes('Refunded ' + (simultaneous.cost + later.cost))));
    assert.ok(!s.news.some((n) => n.text.includes('was lost')));
    const restored = resume(s);
    const after = restored.points;
    success(S.tick(restored, later.days - primary.days));
    assert.equal(unit(restored, 3).country, kaz);
    assert.equal(restored.points, after + (later.days - primary.days) * S.income(s));
    assert.equal(S.total(restored), 6);
    assert.equal(restored.news.filter((n) => n.text.includes('surrendered')).length, 1);
    resume(restored);
  }
});

test('a home loss still applies, and only redundant orders against the defeated faction are refunded', () => {
  const s = egypt();
  s.seed = 3; // A costly draw against the home guard.
  const other = id('FIN');
  const delayed = success(S.order(s, [3], other, 'other'));
  assert.equal(delayed.attack, true);
  success(S.order(s, [2], chn, 'other-holding'));
  const primary = success(S.order(s, [1], mng, 'home'));
  assert.equal(primary.losses, 1);
  s.influence = S.influenceCap(s);
  success(S.tick(s, primary.days));
  assert.equal(unit(s, 1), undefined);
  assert.equal(unit(s, 2).country, chn);
  assert.equal(s.attacks.length, 1);
  assert.equal(s.attacks[0].to, other);
  assert.equal(s.influence, S.influenceCap(s));
  assert.equal(s.news.filter((n) => n.text.includes('was lost')).length, 1);
  success(S.tick(s, delayed.days - primary.days));
  assert.equal(s.owners[other], 0);
  resume(s);
});

test('a regular holding does not trigger surrender or bypass faction agreements', () => {
  const s = egypt();
  const rival = s.owners[mng];
  success(S.agree(s, chn, 'alliance'));
  assert.equal(S.relation(s, mng), 'alliance');
  assert.equal(S.order(s, [2], mng, 'blocked').ok, false);
  assert.equal(S.total(s, rival), 3);
  success(S.cancelPact(s, mng));
  success(S.order(s, [2], chn, 'holding'));
  success(S.tick(s, 2));
  assert.equal(S.total(s, rival), 2);
  assert.equal(S.surrender(s, mng), 1);
  assert.equal(s.owners[kaz], rival);
  assert.ok(!s.news.some((n) => n.text.includes('surrendered')));
  resume(s);
});

test('a saved rival with a previously lost home stays active on load and afterward', () => {
  const s = egypt();
  const rival = s.owners[mng];
  s.owners[mng] = 0;
  for (const u of s.units) if (u.country === mng) u.country = kaz;
  assert.equal(S.surrender(s, mng), 0);
  const restored = resume(s);
  assert.deepEqual(restored, s);
  success(S.order(restored, [2], chn, 'holding'));
  success(S.tick(restored, 2));
  assert.equal(restored.owners[kaz], rival);
  assert.equal(S.total(restored, rival), 1);
  resume(restored);
});

test('a single capitulation can cross the victory threshold and trigger reserves and goals', () => {
  const s = egypt();
  const rival = s.owners[mng];
  for (const n of NATIONS) {
    if (S.total(s, rival) === 22) break;
    if (s.owners[n.id] === -1) s.owners[n.id] = rival;
  }
  const plan = success(S.order(s, [2], mng, 'win'));
  assert.equal(plan.surrender, 21);
  success(S.tick(s, plan.days));
  assert.equal(S.total(s), 25);
  assert.equal(s.winner, 0);
  assert.ok(s.victory);
  assert.equal(S.empire(s).reserves, 3);
  for (const name of ['Regional power', 'Grand federation', 'First to 25', 'World power'])
    assert.equal(s.medals.filter((m) => m === name).length, 1);
  assert.equal(S.total(s, rival), 0);
  resume(s);
});

test('legacy connected routes charge a surrendered faction once and preserve travel', () => {
  for (const route of [
    [mng, chn],
    [chn, mng],
  ]) {
    const s = egypt();
    const price = S.matchup(s, mng).cost;
    const before = s.influence;
    const plan = success(S.launch(s, route, 'old'));
    assert.equal(plan.cost, price);
    assert.equal(s.influence, before - price);
    assert.equal(S.total(s), 6);
    assert.equal(s.news.filter((n) => n.text.includes('surrendered')).length, 1);
    const restored = resume(s);
    success(S.tick(restored, 5));
    resume(restored);
  }
});
