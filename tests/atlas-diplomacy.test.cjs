const test = require('node:test');
const assert = require('node:assert/strict');
let createMatch, governorPortrait;
test.before(async () => {
  ({ createMatch, governorPortrait } = await import('../atlas/diplomacy.js'));
});

test('the first call starts a 30-second clock and a reveal only scores once', () => {
  const { state: s, choose, tick } = createMatch(0);
  tick(60000);
  assert.equal(s.remaining, 30000);
  assert.equal(s.phase, 'waiting');
  assert.equal(choose('sideways'), false);
  assert.ok(choose('higher'));
  assert.equal(s.phase, 'reveal');
  assert.equal(s.player, 1);
  const next = s.next;
  assert.equal(choose('higher'), false);
  tick(799);
  assert.equal(choose('lower'), false);
  tick(1);
  assert.equal(s.rank, next);
  assert.equal(s.next, null);
  assert.equal(s.phase, 'ready');
  tick(29199);
  assert.equal(s.remaining, 1);
  assert.equal(s.result, null);
  tick(1);
  assert.equal(s.phase, 'finished');
  assert.equal(s.result.boost, 0);
  assert.equal(choose('higher'), false);
});

test('first to three wins, with one final reveal even at the last instant', () => {
  for (const [calls, boost] of [
    [['higher', 'higher', 'lower'], 20],
    [['lower', 'lower', 'higher'], 0],
  ]) {
    const { state: s, choose, tick } = createMatch(0);
    for (const call of calls.slice(0, 2)) {
      assert.ok(choose(call));
      tick(900);
    }
    tick(s.remaining - 1);
    assert.equal(s.remaining, 1);
    assert.ok(choose(calls[2]));
    tick(799);
    assert.equal(s.result, null);
    tick(1);
    assert.equal(s.result.boost, boost);
    assert.equal(s.player, boost ? 3 : 0);
    assert.equal(s.governor, boost ? 0 : 3);
    const done = structuredClone(s);
    tick(15000);
    assert.equal(choose('higher'), false);
    assert.deepEqual(s, done);
  }
});

test('the deal has no ties or impossible guesses and ends within five turns', () => {
  const firstCards = new Set();
  let longest = 0,
    wins = 0;
  for (let seed = 0; seed < 2048; seed++) {
    const { state: s, choose, tick } = createMatch((seed * 7919) >>> 0);
    firstCards.add(s.rank);
    while (!s.result) {
      if (s.rank === 1) assert.equal(choose('lower'), false);
      if (s.rank === 10) assert.equal(choose('higher'), false);
      const higher = s.rank <= 5;
      assert.ok(choose(higher ? 'higher' : 'lower'));
      assert.ok(s.next >= 1 && s.next <= 10);
      assert.notEqual(s.rank, s.next);
      assert.equal(s.correct, higher ? s.next > s.rank : s.next < s.rank);
      assert.ok(s.player + s.governor <= 5);
      tick(1000);
    }
    longest = Math.max(longest, s.player + s.governor);
    if (s.result.boost) wins++;
  }
  assert.equal(firstCards.size, 10);
  assert.equal(longest, 5);
  assert.ok(wins > 1024 && wins < 2048);
});

test('fictional governors stay consistent across visits and include no imported markup', () => {
  const portrait = governorPortrait('MEX');
  assert.equal(governorPortrait('MEX'), portrait);
  assert.notEqual(governorPortrait('FRA'), portrait);
  assert.match(portrait, /^<svg /);
  assert.doesNotMatch(governorPortrait('<script>'), /<script>|href=|url\(/i);
});
