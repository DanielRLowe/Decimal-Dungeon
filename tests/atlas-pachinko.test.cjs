const test = require('node:test');
const assert = require('node:assert/strict');
let P;
test.before(async () => {
  P = await import('../atlas/pachinko.js');
});

test('every carnival board starts with seven balls and ten accessible Festival stars', () => {
  for (let seed = 0; seed < 8; seed++) {
    const b = P.newBoard(seed);
    assert.deepEqual(b, P.newBoard(seed));
    assert.equal(b.balls, 7);
    assert.equal(b.hits, 0);
    assert.equal(b.pegs.filter((p) => p.star).length, 10);
    for (const p of b.pegs) {
      assert.ok(p.x > p.r && p.x + p.r < 450);
      assert.ok(p.y > p.r && p.y + p.r < 417);
      for (const q of b.pegs) {
        if (p !== q) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > p.r + q.r);
      }
    }
  }
});

test('only one ball can fly at a time and the bucket can rescue the very last ball', () => {
  const b = P.newBoard();
  b.balls = 1;
  assert.equal(P.launch(b, 0), true);
  assert.equal(P.launch(b, 0), false);
  assert.equal(b.balls, 0);
  b.ball.y = 416;
  assert.equal(P.tick(b).caught, true);
  assert.equal(b.balls, 1);
  assert.equal(b.done, false);
  // Wait as the bucket moves away from the center of the board.
  for (let i = 0; i < 180; i++) P.tick(b);
  assert.equal(P.launch(b, 0), true);
  b.ball.y = 416;
  assert.equal(P.tick(b).caught, false);
  assert.equal(b.balls, 0);
  assert.equal(b.done, true);
  assert.equal(P.launch(b, 0), false);
});

function play(seed, aim) {
  const b = P.newBoard(seed);
  const cleared = new Set();
  let shots = 0;
  while (!b.done) {
    assert.ok(++shots < 30, 'round should conclude');
    const first = b.pegs.find((p) => p.star && !p.hit);
    assert.ok(P.launch(b, aim ? P.aimAt(first.x, first.y) : 0));
    assert.equal(P.launch(b, 0), false);
    let frames = 0;
    while (b.ball) {
      assert.ok(++frames < 3600, 'ball should not get stuck');
      assert.ok(Number.isFinite(b.ball.y) && b.ball.x >= 0 && b.ball.x <= 450);
      const peg = P.tick(b)?.peg;
      if (peg) {
        assert.equal(cleared.has(peg), false);
        cleared.add(peg);
        assert.equal(b.hits, [...cleared].filter((p) => p.star).length);
      }
    }
  }
  assert.ok(b.hits === 10 || b.balls === 0);
  assert.equal(P.launch(b, 0), false);
  return b;
}

test('aimed shots can trigger Fever early, each other star cleared earns five points', () => {
  const fever = play(0, true);
  assert.ok(fever.balls > 0);
  assert.equal(P.boost(fever.hits), 50);
  const partial = play(2, false);
  assert.ok(partial.hits > 0 && partial.hits < 10);
  assert.equal(P.boost(partial.hits), partial.hits * 5);
  assert.equal(P.boost(play(0, false).hits), 0);
});

test('a full round can be replayed exactly from its seed and shot sequence', () => {
  for (let seed = 0; seed < 8; seed++) assert.deepEqual(play(seed, true), play(seed, true));
});
