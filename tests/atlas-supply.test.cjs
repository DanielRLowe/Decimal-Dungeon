const test = require('node:test');
const assert = require('node:assert/strict');
let G;
test.before(async () => {
  G = await import('../atlas/supply.js');
});

const patterned = () => Array.from({ length: 36 }, (_, i) => (Math.floor(i / 6) + (i % 6)) % 5);

test('Supply Drop awards partial happiness and caps the payout at +30', () => {
  assert.equal(G.supplySeconds, 45);
  assert.equal(G.supplyGoal, 300);
  for (const [score, expected] of [
    [0, 0],
    [30, 3],
    [120, 12],
    [299, 29],
    [300, 30],
    [500, 30],
  ]) {
    assert.equal(G.supplyBoost(score), expected);
  }
});

test('matches count a crossing once, include long lines and stop at the edge', () => {
  const cells = patterned();
  assert.equal(G.supplyHint(cells), null);
  cells[4] = cells[5] = cells[6] = 0;
  assert.equal(G.supplyMatches(cells).size, 0);
  const cross = patterned();
  const line = new Set([12, 13, 14, 15, 16, 2, 8, 20, 26, 32]);
  for (const i of line) cross[i] = 0;
  assert.deepEqual(G.supplyMatches(cross), line);
});

test('invalid swaps and hints leave the score, board and subsequent refills unchanged', () => {
  const game = G.supplyRound(9);
  const replay = G.supplyRound(9);
  const hint = G.supplyHint(game.cells);
  const wrong = game.cells.findIndex((kind, i) => {
    if (i % 6 === 5 || kind === game.cells[i + 1]) return false;
    const copy = game.cells.slice();
    [copy[i], copy[i + 1]] = [copy[i + 1], copy[i]];
    return !G.supplyMatches(copy).size;
  });
  assert.ok(wrong >= 0);
  for (const [a, b] of [
    [0, 0],
    [5, 6],
    [0, 7],
    [-1, 0],
    [35, 36],
    [wrong, wrong + 1],
  ]) {
    assert.equal(game.move(a, b), null);
    assert.equal(game.score, 0);
    assert.deepEqual(game.cells, replay.cells);
    assert.deepEqual(G.supplyHint(game.cells), hint);
  }
  assert.deepEqual(game.move(...hint), replay.move(...hint));
});

test('each board admits a swap, gravity preserves tile order and cascades add points and time', () => {
  let combos = 0;
  for (let seed = 0; seed < 100; seed++) {
    const game = G.supplyRound(seed);
    let tally = 0,
      turns = 0;
    while (game.score < G.supplyGoal) {
      assert.equal(game.cells.length, 36);
      assert.equal(G.supplyMatches(game.cells).size, 0);
      const hint = G.supplyHint(game.cells);
      assert.ok(hint);
      const { waves } = game.move(...hint);
      assert.ok(++turns <= 10);
      assert.ok(waves.length);
      waves.forEach(({ before, hits, chain, points, bonus, cells, drop }, i) => {
        assert.deepEqual(G.supplyMatches(before), hits);
        assert.equal(chain, i + 1);
        assert.equal(points, 10 * hits.size * chain);
        assert.equal(bonus, i ? 2 : 0);
        if (i) {
          assert.deepEqual(before, waves[i - 1].cells);
          combos++;
        }
        for (let col = 0; col < 6; col++) {
          let dest = 30 + col;
          for (let source = dest; source >= 0; source -= 6) {
            if (hits.has(source)) continue;
            assert.equal(cells[dest], before[source]);
            assert.equal(drop[dest], (dest - source) / 6);
            dest -= 6;
          }
        }
        assert.ok(cells.every((item) => Number.isInteger(item) && item >= 0 && item < 5));
        tally += points;
      });
      assert.equal(game.score, tally);
    }
    assert.equal(game.move(0, 1), null);
    assert.equal(game.score, tally);
  }
  assert.ok(combos > 0);
});

test('a dead board after a cascade gets a fresh playable layout at no cost', () => {
  const game = G.supplyRound(833);
  let result;
  for (const pair of [
    [20, 26],
    [3, 4],
    [2, 8],
    [4, 5],
    [14, 15],
    [14, 15],
  ]) {
    result = game.move(...pair);
  }
  assert.equal(result.shuffle, true);
  assert.equal(G.supplyHint(result.waves.at(-1).cells), null);
  assert.equal(G.supplyMatches(game.cells).size, 0);
  assert.ok(G.supplyHint(game.cells));
});
