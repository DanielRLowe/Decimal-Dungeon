const { make } = require('../web/atlas-place-value.js');
const { matches } = require('../web/lesson-board.js');
const test = require('node:test'),
  assert = require('node:assert/strict');
test('Seven place value formats vary both the reasoning and final answer, including inverse problems', () => {
  for (const level of [1, 2, 3]) {
    for (const draw of [0, 0.2, 0.54, 0.89, 0.999]) {
      const questions = Array.from({ length: 7 }, (_, i) => make(level, i, () => draw));
      const final = questions.map((q) => q.steps.at(-1));
      assert.equal(new Set(questions.map((q) => q.prompt)).size, 7);
      assert.ok(new Set(final.map((s) => s.answer)).size >= 5);
      for (const q of questions) for (const step of q.steps) assert.ok(matches(step, step.answer));
      assert.equal(matches(final[3], '.10'), false);
      const distances = questions[3].prompt.match(/\d+\.\d+/g).map(Number);
      assert.equal(matches(final[3], (distances[1] / distances[0]).toFixed(1)), true);
      const original = questions[6].prompt.match(/\d+\.\d+/)[0].replace('.', '');
      assert.equal(
        Number(final[6].answer),
        Number(original.slice(0, -2) + original.at(-1) + original.at(-2)) / 10 ** level,
      );
      assert.equal(Number(final[1].answer), Number(final[5].answer));
    }
  }
});
