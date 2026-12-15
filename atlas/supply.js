// Supply Drop. The board owns a separate random stream so a festival never
// changes the outcome of a pending campaign order.
const size = 6;
const count = size * size;
export const supplyGoal = 300;
export const supplySeconds = 45;
const column = (i) => i % size;
const row = (i) => Math.floor(i / size);
const neighbors = (a, b) =>
  Number.isInteger(a) &&
  Number.isInteger(b) &&
  a >= 0 &&
  b >= 0 &&
  a < count &&
  b < count &&
  Math.abs(row(a) - row(b)) + Math.abs(column(a) - column(b)) === 1;

export function supplyMatches(cells) {
  const hits = new Set();
  function check(i, step) {
    if (cells[i] !== cells[i + step] || cells[i] !== cells[i + 2 * step]) return;
    hits
      .add(i)
      .add(i + step)
      .add(i + 2 * step);
  }
  for (let i = 0; i < count; i++) {
    if (column(i) < size - 2) check(i, 1);
    if (row(i) < size - 2) check(i, size);
  }
  return hits;
}

function swapped(cells, a, b) {
  const next = cells.slice();
  next[a] = cells[b];
  next[b] = cells[a];
  return next;
}

// Give a useful hint without looking ahead at drops that haven't happened.
export function supplyHint(cells) {
  let best = null,
    cleared = 0;
  for (let a = 0; a < count; a++) {
    for (const b of [a + 1, a + size]) {
      if (!neighbors(a, b) || cells[a] === cells[b]) continue;
      const hits = supplyMatches(swapped(cells, a, b)).size;
      if (hits > cleared) {
        best = [a, b];
        cleared = hits;
      }
    }
  }
  return best;
}

function freshBoard(pick) {
  const cells = [];
  for (let i = 0; i < count; i++) {
    const choices = items
      .map((_, index) => index)
      .filter(
        (tile) =>
          !(column(i) >= 2 && cells[i - 1] === tile && cells[i - 2] === tile) &&
          !(row(i) >= 2 && cells[i - size] === tile && cells[i - 2 * size] === tile),
      );
    cells.push(choices[pick(choices.length)]);
  }
  // A rare dead board gets a guaranteed opening. No new match can be made
  // by the rest of the row or column because we rebuild the whole board.
  return supplyHint(cells)
    ? cells
    : Array.from({ length: count }, (_, i) =>
        i === 2 || i === size + 1 ? 0 : (row(i) + column(i)) % items.length,
      );
}

function gravity(cells, hits, pick) {
  const next = cells.slice();
  const drop = Array(count).fill(0);
  for (let x = 0; x < size; x++) {
    let dest = count - size + x;
    for (let source = dest; source >= 0; source -= size) {
      if (hits.has(source)) continue;
      next[dest] = cells[source];
      drop[dest] = row(dest) - row(source);
      dest -= size;
    }
    const depth = row(dest) + 1;
    for (; dest >= 0; dest -= size) {
      next[dest] = pick(items.length);
      drop[dest] = depth;
    }
  }
  return { cells: next, drop };
}

export const supplyBoost = (score) => Math.min(30, Math.floor((30 * score) / supplyGoal));

export function supplyRound(seed) {
  let state = seed >>> 0;
  function pick(limit) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * limit);
  }
  let cells = freshBoard(pick);
  let score = 0;
  return {
    get cells() {
      return cells;
    },
    get score() {
      return score;
    },
    // Each wave is a snapshot so presentation can pause at every match.
    // A swap made just before time runs out gets credit for its entire chain.
    move(a, b) {
      if (score >= supplyGoal || !neighbors(a, b)) return null;
      let next = swapped(cells, a, b);
      const waves = [];
      while (score < supplyGoal) {
        const hits = supplyMatches(next);
        if (!hits.size) break;
        const chain = waves.length + 1;
        const points = 10 * hits.size * chain;
        score += points;
        const fall = gravity(next, hits, pick);
        waves.push({ hits, chain, points, bonus: chain === 1 ? 0 : 2, before: next, ...fall });
        next = fall.cells;
      }
      if (!waves.length) return null;
      const shuffle = score < supplyGoal && !supplyHint(next);
      cells = shuffle ? freshBoard(pick) : next;
      return { waves, shuffle };
    },
  };
}

// Original small illustrations. Shape and color both identify a tile.
const items = [
  {
    name: 'Fireworks',
    art: `<g fill="none" stroke-linecap="round">
      <path d="M24 4v10m0 20v10M4 24h10m20 0h10M10 10l7 7m14 14 7 7M10 38l7-7m14-14 7-7" stroke="#ffad97" stroke-width="3.6"/>
      <path d="M16 6l2 5m20 7 4-2M6 32l5-2m19 8 2 4M6 16l5 2m27 12 4 2M16 42l2-4M30 10l2-4" stroke="#ff6887" stroke-width="3"/>
      <path d="M24 10l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#fff5bd" stroke="#ffd261" stroke-linejoin="round"/>
    </g>`,
  },
  {
    name: 'Gold coin',
    art: `<circle cx="24" cy="26" r="18.5" fill="#b3631b"/>
      <circle cx="24" cy="23" r="18" fill="#ffd65e" stroke="#fff5b5" stroke-width="1.6"/>
      <circle cx="24" cy="23" r="14" fill="#ed9826" stroke="#bb6720" stroke-width="1.4"/>
      <path fill="#ffb92f" d="M12 30q12 11 24 0t-1-13q-12 2-23 13Z"/>
      <path fill="#fff3a6" stroke="#a8561c" stroke-width="1.1" stroke-linejoin="round" d="m24 11 3.6 7.6 8.4 1.2-6 5.8 1.4 8.4-7.4-4-7.4 4 1.4-8.4-6-5.8 8.4-1.2z"/>
      <path fill="#fff" d="M11 5l1.4 5L18 12l-5.6 1.4L11 19l-1.6-5.6L4 12l5.4-2Z"/>`,
  },
  {
    name: 'Music notes',
    art: `<path d="M16 35V13L38 7v23" fill="none" stroke="#99efff" stroke-width="5" stroke-linejoin="round"/>
      <path fill="#b6f7ff" d="M14 13l26-7v9l-26 7z"/>
      <g fill="#75e5ff" stroke="#dbffff" stroke-width="1.5" transform="rotate(-18 24 24)">
        <ellipse cx="9" cy="32" rx="7.5" ry="6"/><ellipse cx="31" cy="33" rx="7.5" ry="6"/>
      </g>
      <path fill="#fff6af" d="m7 5 1.6 4.4L13 11l-4.4 1.6L7 17l-1.6-4.4L1 11l4.4-1.6Z"/>`,
  },
  {
    name: 'Cupcake',
    art: `<path fill="#ff9eb5" stroke="#6b2e69" stroke-width="1.6" d="M8 24h32l-4 17q-12 4-24 0Z"/>
      <path fill="none" stroke="#d95390" stroke-width="2.8" d="m15 26 2.5 15M24 26v16m9-16-2.5 15"/>
      <path fill="#fff0cb" stroke="#812e69" stroke-width="1.5" d="M10 31q-7-1-5-7 1-4 6-5-1-6 7-8 5 0 7-5 9 4 8 11 7 1 9 7 2 7-5 7-4 0-6-3-2 4-6 4-5 0-7-4-2 3-8 3Z"/>
      <path fill="none" stroke="#e7a064" stroke-width="2" stroke-linecap="round" d="M11 19q10 1 14-4m-4 9q10 0 12-7"/>
      <circle cx="24" cy="9" r="5" fill="#fe485e" stroke="#953242"/>
      <circle cx="22" cy="8" r="1.7" fill="#ffd0c7"/>`,
  },
  {
    name: 'Gift',
    art: `<path stroke="#004849" stroke-width="1.5" fill="#6fefae" d="M8 19h32v22H8z"/>
      <path fill="#39ba95" d="M8 21h32v5H8zm0 20 32-13v13Z"/>
      <path stroke="#004849" stroke-width="1.2" fill="#a2ffd8" d="M5 14h38v9H5z"/>
      <path fill="#ffe287" d="M20 14h8v27h-8z"/>
      <path stroke="#98501e" stroke-width="1.2" fill="#ffd259" fill-rule="evenodd"
        d="M24 15C14-9 1 14 18 15h12c17-1 4-24-6 0ZM19 12c-8-1-4-7 0 0Zm10 0c8-1 4-7 0 0Z"/>
    `,
  },
];
const pictures = items.map(({ art }) => `<svg viewBox="0 0 48 48" aria-hidden="true">${art}</svg>`);

export function mount(root, { finish, sound = () => {}, motion = true, country, flag, seed }) {
  const game = supplyRound(seed);
  const events = new AbortController();
  const listen = (node, type, fn) => node.addEventListener(type, fn, { signal: events.signal });
  const reduced = !motion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.classList.toggle('sd-motion', !reduced);
  root.innerHTML = `
    <div class="sd-machine"><div class="sd-booth">
      <div class="sd-awning" aria-hidden="true"></div>
      <div class="sd-board" role="group" aria-label="Supply tiles. Use arrows to move and Enter to pick two neighbors.">
        ${game.cells.map((_, i) => `<button type="button" class="sd-tile" data-supply="${i}" tabindex="${i ? -1 : 0}"></button>`).join('')}
      </div>
      <div class="sd-banner" hidden></div>
    </div>
    <div class="sd-info">
      <div class="sd-host">${flag}<b></b></div>
      <div class="sd-clock">
        <div class="sd-ring"><b class="sd-time" role="timer">${supplySeconds}s</b></div>
        <div><b>Time left</b><small>Chain matches<br>for 2 extra seconds!</small></div>
      </div>
      <div class="sd-score">
        <div><b><span>0</span> / ${supplyGoal}</b><small>points</small></div>
        <div class="sd-meter" role="progressbar" aria-label="Festival points" aria-valuemin="0" aria-valuemax="${supplyGoal}" aria-valuenow="0"><i></i></div>
        <div><b class="sd-reward">+0%</b><small>happiness · max +30%</small></div>
      </div>
      <div class="sd-rules">Swap two neighbors to line up <b>3 or more</b> of a kind across or down.</div>
      <div class="sd-feedback" role="status">Your first swap starts the clock.</div>
      <button type="button" class="secondary sd-hint">
        <svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round">
          <path d="M9 17h6c0-4 4-4 4-9a7 7 0 0 0-14 0c0 5 4 5 4 9ZM10 21h4M12 13V9m-2-2 2 2 2-2"/>
        </svg>Show a swap
      </button>
    </div></div>`;
  const el = (selector) => root.querySelector(selector);
  el('.sd-host b').textContent = country;
  const board = el('.sd-board');
  const tiles = [...board.children];
  const hint = el('.sd-hint');
  const note = el('.sd-feedback');
  const timer = el('.sd-time');
  const meter = el('.sd-meter');
  const banner = el('.sd-banner');
  let selected = -1;
  let drag = null;
  let swiped = false;
  let clock = supplySeconds * 1000;
  let started = false;
  let ended = false;
  let previous = null;
  let frame;
  let idle = 0;
  let wait = 0;
  const queue = [];

  function updateBoard(cells) {
    tiles.forEach((tile, i) => {
      const kind = cells[i];
      if (tile.dataset.item === String(kind)) return;
      tile.dataset.item = kind;
      tile.innerHTML = pictures[kind];
      tile.setAttribute('aria-label', `${items[kind].name}, row ${row(i) + 1}, column ${column(i) + 1}`);
    });
  }
  function showScore(value) {
    el('.sd-score span').textContent = value;
    el('.sd-reward').textContent = '+' + supplyBoost(value) + '%';
    meter.setAttribute('aria-valuenow', Math.min(supplyGoal, value));
    meter.firstElementChild.style.width = Math.min(100, (100 * value) / supplyGoal) + '%';
  }
  function showTime() {
    const seconds = Math.ceil(clock / 1000);
    if (timer.textContent === seconds + 's') return;
    timer.textContent = seconds + 's';
    timer.parentNode.style.setProperty('--time', Math.min(100, (100 * seconds) / supplySeconds) + '%');
    timer.parentNode.classList.toggle('sd-low', seconds <= 8);
  }

  function choose(i) {
    selected = i;
    tiles.forEach((tile, index) => tile.setAttribute('aria-pressed', String(index === i)));
  }
  function clearHint() {
    for (const tile of tiles) tile.classList.remove('sd-hinted');
  }
  function showHint(explicit = false) {
    if (ended || hint.disabled) return;
    choose(-1);
    clearHint();
    const [a, b] = supplyHint(game.cells);
    tiles[a].classList.add('sd-hinted');
    tiles[b].classList.add('sd-hinted');
    if (explicit) focusTile(a);
    note.textContent = 'Swap the marked pair ' + (a + 1 === b ? 'across.' : 'up and down.');
    idle = 0;
  }
  function animate(tile, frames, duration) {
    if (!reduced) tile.animate(frames, { duration, easing: 'ease-out' });
  }
  function slide(a, b, back) {
    const dx = tiles[b].offsetLeft - tiles[a].offsetLeft;
    const dy = tiles[b].offsetTop - tiles[a].offsetTop;
    for (const [index, direction] of [
      [a, 1],
      [b, -1],
    ]) {
      const frames = [
        { transform: 'none' },
        { transform: `translate(${direction * dx}px,${direction * dy}px)` },
      ];
      animate(tiles[index], back ? frames.reverse() : frames, 135);
    }
  }
  function complete() {
    ended = true;
    hint.disabled = true;
    drag = null;
    clearHint();
    const won = game.score >= supplyGoal;
    banner.hidden = false;
    banner.textContent = won ? 'Festival ready!' : 'Time’s up!';
    note.textContent = won ? 'The party can begin!' : 'Thanks for helping!';
    sound(won ? 988 : 392);
    wait = 830;
  }

  function cleanup() {
    events.abort();
    cancelAnimationFrame(frame);
    for (const tile of tiles) tile.getAnimations().forEach((animation) => animation.cancel());
    drag = null;
    queue.length = 0;
  }

  // Exactly one animation frame loop controls both input lockout and time.
  // A hidden tab suspends that loop without losing an in-progress combo.
  function tick(now) {
    if (events.signal.aborted || document.hidden) return;
    if (!root.isConnected) return cleanup();
    const elapsed = previous == null ? 0 : Math.max(0, now - previous);
    previous = now;
    if (!ended) {
      clock = Math.max(0, clock - elapsed);
      showTime();
    }
    wait -= elapsed;
    if (wait <= 0) {
      if (ended) {
        const boost = supplyBoost(game.score);
        cleanup();
        const praise =
          boost === 30
            ? 'You filled the festival wagon!'
            : boost
              ? 'Every match helped the festival.'
              : 'Try “Show a swap” for a hint!';
        finish({ boost, summary: `${game.score} points. ${praise}` });
        return;
      }
      if (queue.length) {
        const { run, duration } = queue.shift();
        run();
        wait = reduced ? Math.min(70, duration) : duration;
      } else if (game.score >= supplyGoal || !clock) complete();
      else {
        hint.disabled = false;
        idle += elapsed;
        if (idle >= 5400 && selected < 0) showHint();
      }
    }
    frame = requestAnimationFrame(tick);
  }
  function swap(a, b) {
    if (hint.disabled || ended || !neighbors(a, b)) return;
    if (!started) {
      started = true;
      frame = requestAnimationFrame(tick);
    }
    idle = 0;
    hint.disabled = true;
    choose(-1);
    clearHint();
    let score = game.score;
    const result = game.move(a, b);
    slide(a, b, false);
    wait = 130;
    if (!result) {
      queue.push({
        duration: 140,
        run() {
          slide(a, b, true);
          note.textContent = 'Try another pair to make a line.';
          sound(220);
        },
      });
      return;
    }
    for (const wave of result.waves) {
      queue.push({
        duration: 170,
        run() {
          updateBoard(wave.before);
          for (const i of wave.hits) {
            tiles[i].classList.add('sd-hit');
            animate(
              tiles[i],
              [{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(.35)' }],
              170,
            );
          }
          score += wave.points;
          clock += 1000 * wave.bonus;
          showScore(score);
          showTime();
          note.textContent = wave.bonus
            ? `Combo ×${wave.chain} · +${wave.points} points · +2s`
            : `+${wave.points} points!`;
          sound(Math.min(1250, 523 * 1.25 ** (wave.chain - 1)));
        },
      });
      queue.push({
        duration: 205,
        run() {
          updateBoard(wave.cells);
          tiles.forEach((tile, index) => {
            tile.classList.remove('sd-hit');
            if (wave.drop[index])
              animate(
                tile,
                [
                  { transform: 'translateY(-' + 105 * wave.drop[index] + '%)' },
                  { transform: 'translateY(0)' },
                ],
                200,
              );
          });
        },
      });
    }
    if (result.shuffle)
      queue.push({
        duration: 250,
        run() {
          updateBoard(game.cells);
          note.textContent = 'New supplies! Try this board.';
        },
      });
  }
  function pick(i) {
    if (hint.disabled || ended) return;
    idle = 0;
    if (selected === i) {
      choose(-1);
      note.textContent = 'Choose a tile to swap.';
    } else if (neighbors(i, selected)) swap(selected, i);
    else {
      choose(i);
      note.textContent = 'Pick a neighbor above, below or beside it.';
      sound(392);
    }
  }
  function focusTile(i) {
    for (const [index, tile] of tiles.entries()) tile.tabIndex = i === index ? 0 : -1;
    tiles[i].focus({ preventScroll: true });
  }
  listen(hint, 'click', () => showHint(true));
  listen(board, 'keydown', (event) => {
    const i = Number(event.target.dataset.supply);
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -size, ArrowDown: size }[event.key];
    if (!step) return;
    event.preventDefault();
    if (neighbors(i, i + step)) focusTile(i + step);
  });
  listen(board, 'pointerdown', (event) => {
    if (!event.isPrimary || event.button || hint.disabled) return;
    const tile = event.target.closest('[data-supply]');
    if (!tile) return;
    const i = Number(tile.dataset.supply);
    swiped = false;
    drag = { i, x: event.clientX, y: event.clientY };
    if (event.isTrusted) tile.setPointerCapture(event.pointerId);
  });
  listen(board, 'pointercancel', () => {
    drag = null;
  });
  listen(board, 'pointerup', (event) => {
    if (!drag || !event.isPrimary) return;
    const { i, x, y } = drag;
    drag = null;
    const dx = event.clientX - x,
      dy = event.clientY - y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < tiles[i].offsetWidth * 0.32) return;
    swiped = true;
    const to = i + (Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : Math.sign(dy) * size);
    if (neighbors(i, to)) swap(i, to);
  });
  listen(board, 'click', (event) => {
    if (swiped && event.detail) return;
    const tile = event.target.closest('[data-supply]');
    if (!tile || hint.disabled) return;
    const i = Number(tile.dataset.supply);
    focusTile(i);
    pick(i);
  });
  listen(document, 'visibilitychange', () => {
    cancelAnimationFrame(frame);
    previous = null;
    drag = null;
    if (started && !document.hidden) frame = requestAnimationFrame(tick);
  });
  updateBoard(game.cells);
  choose(-1);
  return cleanup;
}
