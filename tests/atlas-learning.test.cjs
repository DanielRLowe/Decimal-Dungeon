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

test('Adaptive briefings interleave even after a hint, then level up within skills and revisit mastered ones', () => {
  const s = journal.fresh();
  const loop = ['place-value', 'whole-multiply', 'decimal-compare', 'expressions-order', 'powers-of-ten'];
  const mixed = journal.fresh();
  for (let i = 0; i < 10; i++) assert.equal(solve(mixed, { hints: 1 }).lessonId, loop[i % 5]);
  for (let i = 0; i < 5; i++) solve(mixed, { hints: 1 });
  assert.ok(!loop.includes(mixed.history.at(-1).lessonId));
  for (let i = 0; i < 15; i++) {
    const e = solve(s);
    assert.equal(e.lessonId, loop[i % 5]);
    assert.equal(e.difficulty, i < 10 ? 2 : 3);
  }
  assert.equal(journal.progress(s).mastered, 5);
  for (let i = 15; i < 155; i++) {
    const prior = s.history.slice(-4).map((e) => e.lessonId);
    const suggestion = journal.suggestion(s);
    if (i === 19) assert.match(suggestion.reason, /Review a mastered skill/);
    assert.equal(prior.includes(solve(s).lessonId), false);
  }
  assert.equal(journal.progress(s).mastered, 37);
  assert.equal(journal.suggestion(s).difficulty, 3);
  assert.equal(journal.valid(s), true);
});

test('Old unfinished place-value drafts stay on the original generator', () => {
  const s = journal.fresh();
  delete s.practiceSet;
  for (let i = 0; i < 4; i++) {
    const old = (s.briefing = journal.question(s, { lessonId: 'place-value', difficulty: 2 }));
    delete old.variant;
    assert.equal(journal.valid(s), true);
    assert.equal(journal.exercise(old).steps.at(-1).answer, '1/10');
    solve(s, { hints: 1 });
  }
  assert.equal(journal.suggestion(s).lessonId, 'whole-multiply');
  assert.equal(new Set(Array.from({ length: 5 }, () => solve(s).lessonId)).size, 5);
});

test('Hints and retries allow progress, change the next level, and never remove prior marks', () => {
  const s = journal.fresh();
  s.settings.lessonId = 'place-value';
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
  assert.equal(journal.suggestion(s).lessonId, 'whole-multiply');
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

test('Answer only has one check for each of the 37 skills, including fraction, plot, and remainder cases', () => {
  const board = require('../web/lesson-board.js');
  for (const item of lessons.list)
    for (const difficulty of [1, 2, 3])
      for (let index = 0; index < 8; index++) {
        const q = { lessonId: item.id, difficulty, index, seed: 45 + index, variant: 1 };
        const short = journal.answerProblem(q);
        assert.equal(short.steps.length, 1);
        assert.ok(short.prompt && short.steps[0].prompt, item.id);
        const step = short.steps[0];
        const answer = [step.answer].flat()[0];
        assert.notEqual(answer, undefined);
        assert.ok(board.matches(step, answer), item.id);
        assert.equal(board.matches(step, 'invalid'), false);
        if (step.choices) assert.ok(step.choices.includes(answer), item.id);
        if (item.id === 'fraction-add') {
          const [n, d = '1'] = answer.split('/');
          assert.ok(board.matches(step, 2 * n + '/' + 2 * d));
        }
        if (item.id === 'whole-divide') assert.match(answer, /^\d+ R \d+$/);
        if (item.id === 'decimal-pairs') assert.equal(answer, math.analyze(journal.exercise(q)).answer);
        if (item.id === 'unit-cubes') assert.equal(+answer, short.model.l * short.model.h * short.model.w);
        if (item.id === 'whole-divide-fraction' || item.id === 'fraction-of-quantity')
          assert.equal(step.format, 'fraction');
        if (item.id === 'coordinate-stories') assert.equal(step.plot, true);
      }
});

test('Counted sets survive reloads, stop at the goal, and keep the map and mastery separate', () => {
  let s = journal.fresh();
  const q = (s.briefing = journal.question(s, journal.suggestion(s)));
  s.practice = journal.question(s, { lessonId: 'fraction-area', difficulty: 2 });
  const original = journal.suggestion(s);
  const opts = { goal: 10, lessonId: null, difficulty: null, answerOnly: true };
  for (const goal of [0, 1.5, 101]) assert.throws(() => journal.startSet(s, { ...opts, goal }));
  journal.startSet(s, opts);
  const success = { fullyWorked: true, independent: true, answer: '1', errors: {}, hints: 0 };
  for (let i = 0; i < 10; i++) {
    s = JSON.parse(JSON.stringify(s));
    assert.equal(journal.valid(s), true);
    const current = s.practiceSet.current;
    assert.ok(!s.history.slice(-4).some((e) => e.lessonId === current.lessonId));
    assert.equal(journal.finishInSet(s, current, { ...success, fullyWorked: false }), false);
    assert.equal(journal.finishInSet(s, current, success).operationId, null);
    assert.equal(journal.finishInSet(s, current, success), false);
  }
  assert.equal(s.history.length, 10);
  assert.equal(s.practiceSet.current, null);
  assert.equal(journal.valid(s), true);
  assert.deepEqual(s.briefing, q);
  assert.equal(s.practice.lessonId, 'fraction-area');
  assert.deepEqual(journal.suggestion(s), original);
  assert.equal(
    journal.progress(s).lessons.some((item) => item.completed),
    false,
  );
  const full = journal.startSet(s, { ...opts, lessonId: 'fraction-add', goal: 3, answerOnly: false });
  for (let i = 0; i < 3; i++) {
    assert.equal(full.current.difficulty, i === 2 ? 3 : 2);
    journal.finishInSet(s, full.current, success);
  }
  assert.equal(journal.progress(s).mastered, 1);
  assert.equal(journal.valid(s), true);
});
