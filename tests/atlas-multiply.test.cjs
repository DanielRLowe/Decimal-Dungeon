const test = require('node:test');
const assert = require('node:assert/strict');
const courses = require('../web/lessons.js');
const board = require('../web/lesson-board.js');
const journal = require('../web/atlas-learning.js');
const { sheet, migrate, retry, guided } = require('../web/atlas-multiply.js');
const q = {
  lessonId: 'whole-multiply',
  difficulty: 2,
  index: 0,
  seed: 3707,
  variant: 1,
  reason: 'Practice',
  draft: null,
};
const number = (row) => [...row].reverse().join('');

test('The 569 × 52 mosaic writes each digit, carries 4, shifts the tens row and adds in columns', () => {
  const p = journal.exercise(q);
  assert.deepEqual(p.factors, [569, 52]);
  const { model, steps } = p;
  assert.deepEqual(
    steps.slice(0, 3).map((s) => s.prompt),
    ['5 × 9 = ?', '5 × 6 + 4 = ?', '5 × 5 + 3 = ?'],
  );
  assert.deepEqual(
    steps.map((s) => s.answer),
    ['45', '34', '28', '18', '13', '11', '8', '8', '5', '9', '29588'],
  );
  assert.deepEqual(sheet(model, steps, 0).written, [[0], []]);
  assert.deepEqual(sheet(model, steps, 1).written, [[0, 5], []]);
  assert.equal(steps[1].carry, 4);
  assert.deepEqual(sheet(model, steps, 3).written, [[0, 5, 4, 8, 2], []]);
  assert.equal(steps[3].carry, 0);
  assert.deepEqual(sheet(model, steps, 6).written.map(number), ['28450', '1138']);
  assert.equal(number(sheet(model, steps, steps.length - 1).sum), '29588');
  assert.match(retry(steps[1], '30', board.matches), /carry of 4/);
  assert.match(retry(steps[0], '5', board.matches), /whole result/);
});

test('All three difficulties have short calculations and complete totals, including zeros and multiple leading digits', () => {
  for (let seed = 1; seed <= 2100; seed++) {
    const p = journal.exercise({ ...q, seed: seed * 114007, difficulty: 1 + (seed % 3) });
    const [a, b] = p.factors;
    const { model, steps } = p;
    for (const s of steps.slice(0, -1)) {
      assert.ok(+s.answer < 90);
      assert.ok(s.hint && s.detail);
      if (s.phase === 'multiply')
        assert.equal(+s.answer, model.top[s.col] * model.bottom[model.rows[s.row].shift] + s.carry);
      else
        assert.equal(
          +s.answer,
          model.rows.reduce((n, r) => n + (Math.floor((a * r.part) / 10 ** s.col) % 10), s.carry),
        );
    }
    const { written, sum } = sheet(model, steps, steps.length - 1);
    assert.deepEqual(
      written.map(number),
      model.rows.map((row) => String(row.part * a)),
    );
    assert.equal(number(sum.length ? sum : written[0]), String(a * b));
    assert.equal(p.solution, String(a * b));
  }
  const long = guided({ factors: [2507, 627], steps: [] });
  assert.equal(number(sheet(long.model, long.steps, long.steps.length - 1).sum), '1571889');
  const carry = guided({ factors: [6999, 689], steps: [] });
  assert.ok(carry.steps.some((s) => s.phase === 'add' && s.carry === 2));
});

test('An existing checked strip and scratch work resume on the next row, rejecting invalid credit', () => {
  const p = journal.exercise(q);
  const legacy = {
    identity: JSON.stringify([q.lessonId, p.prompt, ['28450', '1138', '29588']]),
    verified: ['28,450'],
    hints: 1,
    errors: 1,
    hinted: true,
    paper: { open: true, notes: 'tens row' },
  };
  const migrated = migrate(p, legacy, board.matches);
  assert.deepEqual(migrated.verified, ['45', '34', '28']);
  assert.equal(migrated.paper.notes, 'tens row');
  assert.equal(migrated.errors, 1);
  assert.equal(migrated.hints, 1);
  assert.equal(p.steps[migrated.verified.length].prompt, '2 × 9 = ?');
  assert.equal(migrate(p, { ...legacy, verified: ['1'] }, board.matches).verified.length, 0);
  assert.deepEqual(migrate(p, { ...legacy, identity: 'other' }, board.matches), {});
  const s = journal.fresh();
  s.briefing = { ...q, draft: migrated };
  assert.equal(journal.valid(JSON.parse(JSON.stringify(s))), true);
  assert.deepEqual(journal.exercise(s.briefing), p);
  assert.equal(courses.make(q.lessonId, 2).steps.length, 3);
});

test('Answer only still asks once for the total with no sheet or partial answers', () => {
  const p = journal.answerProblem(q);
  assert.equal(p.steps.length, 1);
  assert.equal(p.model, undefined);
  assert.equal(board.matches(p.steps[0], '29,588'), true);
  assert.equal(board.matches(p.steps[0], '45'), false);
});
