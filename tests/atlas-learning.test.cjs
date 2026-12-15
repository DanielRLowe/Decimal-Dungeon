const test = require('node:test');
const assert = require('node:assert/strict');
const journal = require('../web/atlas-learning.js');
const lessons = require('../web/lessons.js');
const game = require('../web/adventure.js');
const math = require('../web/math.js');

function solve(s, changes = {}, id = 'op' + s.history.length) {
  const slot = id === null ? 'practice' : 'briefing';
  const q = (s[slot] ??= journal.question(s, journal.suggestion(s)));
  const p = journal.exercise(q);
  const answer = p.kind === 'lesson' ? [p.steps.at(-1).answer].flat()[0] : math.analyze(p).answer;
  const result = { fullyWorked: true, independent: true, hints: 0, errors: {}, answer, ...changes };
  return journal.complete(s, slot, q, result, id);
}

test('Adaptive briefings progress within a skill, advance, then revisit a mastered skill', () => {
  const s = journal.fresh();
  assert.equal(journal.suggestion(s).lessonId, 'place-value');
  assert.equal(solve(s).difficulty, 2);
  assert.equal(solve(s).difficulty, 2);
  assert.equal(solve(s).difficulty, 3);
  assert.equal(journal.progress(s).mastered, 1);
  assert.equal(solve(s).lessonId, 'powers-of-ten');
  assert.equal(solve(s).lessonId, 'place-value');
  assert.equal(journal.suggestion(s).lessonId, 'powers-of-ten');
  for (let i = 0; i < 150; i++) solve(s);
  assert.equal(journal.progress(s).mastered, 37);
  assert.equal(journal.suggestion(s).difficulty, 3);
  assert.equal(journal.valid(s), true);
});

test('Hints and retries allow progress, change the next level, and never remove prior marks', () => {
  const s = journal.fresh();
  solve(s);
  assert.equal(solve(s, { hints: 1 }).independent, false);
  assert.equal(solve(s, { errors: { reasoning: 2 } }).independent, false);
  assert.equal(journal.solved(s, 'op2'), true);
  assert.equal(solve(s).difficulty, 1);
  assert.equal(solve(s).difficulty, 1);
  const track = journal.progress(s).lessons.find((e) => e.lessonId === 'place-value');
  assert.equal(track.qualifying, 1);
  assert.equal(journal.suggestion(s).difficulty, 2);
  assert.equal(solve(s).difficulty, 2);
  assert.equal(solve(s).difficulty, 2);
  assert.equal(journal.progress(s).mastered, 1);
});

test('A pending briefing survives settings changes and a reload. A repeated operation earns no new credit', () => {
  let s = journal.fresh();
  const q = (s.briefing = journal.question(s, journal.suggestion(s)));
  const before = journal.exercise(q);
  s.settings = { lessonId: 'fraction-add', difficulty: 3, mode: 'guided' };
  s = JSON.parse(JSON.stringify(s));
  assert.equal(journal.valid(s), true);
  assert.deepEqual(journal.exercise(s.briefing), before);
  assert.equal(journal.suggestion(s).lessonId, 'place-value');
  assert.equal(solve(s, {}, 'pacific').difficulty, 2);
  assert.equal(solve(s, {}, 'pacific'), false);
  assert.equal(s.history.length, 1);
  assert.equal(journal.suggestion(s).lessonId, 'fraction-add');
  assert.equal(journal.suggestion(s).difficulty, 3);
  assert.equal(solve(s, {}, 'atlantic').lessonId, 'fraction-add');
  assert.equal(solve(s, {}, null).operationId, null);
  assert.equal(s.history.length, 3);
});

test('Every skill and level reproduces its exact original work on resume', () => {
  for (const item of lessons.list)
    for (const difficulty of [1, 2, 3]) {
      const s = journal.fresh();
      s.practice = journal.question(s, { lessonId: item.id, difficulty });
      const q = JSON.parse(JSON.stringify(s.practice));
      assert.deepEqual(journal.exercise(q), journal.exercise(s.practice), item.id);
      assert.equal(journal.valid(s), true);
    }
});

test('Legacy migration keeps marks, PIN and support settings, merges repeat imports and leaves the original untouched', async () => {
  const source = game.open(null);
  source.setting('mode', 'standard');
  await source.setPin('1028');
  source.chooseCapital(2);
  for (let i = 0; i < 3; i++) {
    source.invade(source.campaignView().frontier[0]);
    const r = source.startRound(math.makeProblem);
    source.finishRound(r.id, {
      damage: 35,
      fullyWorked: true,
      independent: true,
      errors: {},
      hints: 0,
      answer: '1/10',
    });
    source.leaveCampaign();
  }
  const raw = JSON.stringify(source.state);
  const s = journal.importLegacy(journal.fresh(), JSON.parse(raw));
  assert.equal(JSON.stringify(source.state), raw);
  assert.equal(journal.progress(s).mastered, 1);
  assert.equal(journal.suggestion(s).lessonId, 'powers-of-ten');
  assert.equal(s.settings.mode, 'standard');
  assert.deepEqual(s.pin, source.state.pin);
  assert.equal(s.campaign, undefined);
  solve(s);
  const again = journal.importLegacy(s, JSON.parse(raw));
  assert.equal(again.history.length, 4);
  assert.equal(again.history.filter((e) => e.operationId).length, 1);
  assert.ok(journal.valid(again));
  assert.equal(journal.valid({ ...again, history: [null] }), false);
  assert.equal(
    journal.valid({
      ...again,
      briefing: {
        lessonId: 'decimal-three',
        difficulty: 3,
        index: 2,
        seed: 1,
        reason: '',
        draft: { stage: 'unknown' },
      },
    }),
    false,
  );
  assert.throws(() => journal.importLegacy(s, { version: 1, lessonBook: { runs: [{}] } }));
});
