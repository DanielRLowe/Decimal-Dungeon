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

test('the festival tour rotates through every layout once before reshuffling', async () => {
  const { courses, visitCourse, nextCourse } = await import('../atlas/pachinko-boards.mjs');
  const count = courses.length;
  assert.equal(count, 8);
  assert.equal(new Set(courses.map((c) => c.name)).size, count);
  const layouts = courses.map((_, i) => JSON.stringify(P.newBoard(11, i).pegs.map(({ x, y }) => [x, y])));
  assert.equal(new Set(layouts).size, count);
  for (const seed of [0, 1, 7, 1234, 0xffffffff]) {
    let visited = [];
    for (let i = 0; i < 3 * count; i++) {
      const course = nextCourse(visited, seed);
      assert.notEqual(course, visited.at(-1), 'immediate repeat, even across laps');
      visited = visitCourse(visited, course);
      assert.equal(new Set(visited).size, (i % count) + 1);
    }
  }
  const picked = visitCourse([3, 1, 2], 1);
  assert.equal(picked.at(-1), 1);
  assert.equal(picked.length, 3);
  assert.ok(!picked.includes(nextCourse(picked, 0)));
});

test('each course varies its targets and includes an unobstructed first star', () => {
  for (let course = 0; course < 8; course++) {
    const patterns = new Set();
    for (let i = 0; i < 32; i++) {
      const seed = Math.imul(i, 1013904223) >>> 0;
      const b = P.newBoard(seed, course);
      const stars = b.pegs.filter((p) => p.star);
      patterns.add(JSON.stringify(stars));
      assert.equal(stars.length, 10);
      assert.equal(stars.filter((p) => p.x < 225).length, 5);
      for (const p of b.pegs) {
        assert.ok(p.x > p.r + 7 && p.x + p.r + 7 < 450 && p.y > 70 && p.y + p.r < 417);
        for (const q of b.pegs) if (q !== p) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > p.r + q.r);
      }
      const direct = stars.some((p) => {
        const trial = P.newBoard(seed, course);
        P.launch(trial, P.aimAt(p.x, p.y));
        while (trial.ball) {
          const first = P.tick(trial)?.peg;
          if (first) return first.star;
        }
        return false;
      });
      assert.ok(direct, 'first shot can score in course ' + course);
    }
    assert.ok(patterns.size >= 30, 'target placements should vary');
  }
});

test('a player aiming at visible stars can clear all ten on every board', () => {
  for (let course = 0; course < 8; course++) {
    const scores = Array.from({ length: 8 }, (_, i) => play(i * 8 + course, true).hits);
    assert.ok(scores.includes(10));
    assert.ok(Math.min(...scores) >= 5, 'a simple aiming plan still earns a good boost');
  }
});

function testStorage(t) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map();
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  return storage;
}

test('backup crowns merge without replacing local crowns or changing the next course', async (t) => {
  const storage = testStorage(t);
  const { saveTour, getTour, restoreCrowns, nextCourse } = await import('../atlas/pachinko-boards.mjs');
  const visited = [3, 1, 6];
  saveTour(visited, [1, 7]);
  const next = nextCourse(visited, 109);
  restoreCrowns([4, 1, 2, 2]);
  assert.deepEqual(getTour(), { visited, crowns: [1, 7, 4, 2] });
  assert.equal(nextCourse(getTour().visited, 109), next);
  restoreCrowns([2]);
  assert.deepEqual(getTour(), { visited, crowns: [1, 7, 4, 2] });
  assert.deepEqual(JSON.parse(storage.getItem('atlas-command.pachinko.v1')), getTour());
});

test('older backups and malformed crown imports leave the entire local tour alone', async (t) => {
  testStorage(t);
  const { saveTour, getTour, restoreCrowns } = await import('../atlas/pachinko-boards.mjs');
  saveTour([4, 5, 2], [7, 6]);
  for (const data of [
    undefined,
    null,
    {},
    'abc',
    [],
    9,
    [2, 8],
    [3, -1],
    ['5'],
    [false],
    [null],
    [2.5],
    [3, NaN],
    [3, {}],
    new Array(4),
    Array(9).fill(2),
  ]) {
    restoreCrowns(data);
    assert.deepEqual(getTour(), { visited: [4, 5, 2], crowns: [7, 6] });
  }
});

test('a full browser store still lets crowns and board rotation progress in memory', async (t) => {
  const storage = testStorage(t);
  const { saveTour, getTour, restoreCrowns } = await import('../atlas/pachinko-boards.mjs');
  saveTour([1], [1]);
  storage.setItem = () => {
    throw Error('Storage full');
  };
  saveTour([1, 3], [1, 3]);
  restoreCrowns([2]);
  assert.deepEqual(getTour(), { visited: [1, 3], crowns: [1, 3, 2] });
});
