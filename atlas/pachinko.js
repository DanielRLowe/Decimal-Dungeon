import { disc, polygon, backdrop } from './pachinko-scenery.mjs';
import { courses, placePegs, nextCourse, visitCourse, getTour, saveTour } from './pachinko-boards.mjs';

// Royal Pachinko. The aim guide and live board use the same fixed-step physics.
const width = 450,
  height = 454,
  top = 29,
  radius = 9;
const gravity = 710,
  speed = 490,
  limit = Math.PI * 0.45;
const bucketY = 417,
  bucketWidth = 90;
const stars = 10,
  turns = 7,
  step = 1 / 180;

export function newBoard(seed = 0, course = (seed >>> 0) % courses.length) {
  return { course, pegs: placePegs(course, seed), balls: turns, hits: 0, ball: null, time: 0, done: false };
}

export function aimAt(x, y) {
  // Invert the low arc so clicking an unobstructed star aims at its center.
  const dx = x - width / 2,
    dy = Math.max(5, y - top);
  const k = gravity / (2 * speed ** 2);
  const h = dy - k * dx ** 2;
  const angle = Math.atan2(dx, (2 * h) / (1 + Math.sqrt(1 + 4 * k * h)));
  return Math.max(-limit, Math.min(limit, angle));
}

export function launch(board, angle) {
  if (board.ball || board.done || !board.balls) return false;
  board.balls--;
  board.ball = { x: width / 2, y: top, vx: speed * Math.sin(angle), vy: speed * Math.cos(angle) };
  return true;
}

const bucketX = (time) => width / 2 + (width / 2 - bucketWidth / 2 - 14) * Math.sin(time * 1.48);
export const boost = (hits) => Math.round((50 * hits) / stars);

export function tick(board) {
  if (board.done) return;
  board.time += step;
  const ball = board.ball;
  if (!ball) return;
  ball.vy += gravity * step;
  ball.x += ball.vx * step;
  ball.y += ball.vy * step;
  const wall = radius + 7;
  if (ball.x < wall || ball.x > width - wall) {
    ball.x = Math.min(width - wall, Math.max(wall, ball.x));
    ball.vx *= -0.86;
  }
  if (ball.y < wall) {
    ball.y = wall;
    ball.vy = Math.abs(ball.vy) * 0.8;
  }
  for (const peg of board.pegs) {
    if (peg.hit) continue;
    const dx = ball.x - peg.x,
      dy = ball.y - peg.y;
    const rr = radius + peg.r;
    if (dx * dx + dy * dy > rr * rr) continue;
    const distance = Math.hypot(dx, dy);
    const nx = dx / distance,
      ny = dy / distance;
    const impulse = 1.74 * (ball.vx * nx + ball.vy * ny);
    ball.vx -= impulse * nx;
    ball.vy -= impulse * ny;
    ball.x = peg.x + nx * rr;
    ball.y = peg.y + ny * rr;
    peg.hit = true;
    if (peg.star && ++board.hits === stars) {
      board.done = true;
      board.ball = null;
    }
    return { peg };
  }
  if (ball.y >= bucketY) {
    const caught = Math.abs(ball.x - bucketX(board.time)) <= bucketWidth / 2;
    if (caught) board.balls++;
    board.ball = null;
    board.done = !board.balls;
    return { caught };
  }
}

function guide(board, angle) {
  const copy = { ...board, pegs: board.pegs.map((p) => ({ ...p })) };
  launch(copy, angle);
  const dots = [];
  let bounce = null;
  for (let i = 0; i < 130; i++) {
    const hit = tick(copy);
    if (hit?.peg) {
      if (bounce) break;
      bounce = hit.peg;
    }
    if (!copy.ball) break;
    if (i % 5 === 0) dots.push({ x: copy.ball.x, y: copy.ball.y, bounced: !!bounce });
  }
  return { dots, bounce };
}

const tau = Math.PI * 2;
function star(ctx, x, y, r, fill) {
  const points = [];
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    const len = i % 2 ? r * 0.5 : r;
    points.push(x + Math.sin(a) * len, y - Math.cos(a) * len);
  }
  polygon(ctx, points, fill);
}
function paint(ctx, x, y, text, size, color) {
  ctx.font = '900 ' + size + 'px Manrope, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#161a38';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
function canvas(w, h) {
  const result = document.createElement('canvas');
  result.width = w * 2;
  result.height = h * 2;
  const ctx = result.getContext('2d');
  ctx.scale(2, 2);
  return ctx;
}

function fairground(course) {
  const ctx = canvas(width, height);
  backdrop(ctx, courses[course]);
  ctx.fillStyle = '#241935';
  ctx.fillRect(0, bucketY, width, height - bucketY);
  for (let i = 0; i < width; i += 18) disc(ctx, i, 424, 2, '#ebb674');
  for (const x of [0, width - 7]) {
    ctx.fillStyle = '#0a152d';
    ctx.fillRect(x, 0, 7, height);
    for (let i = 9; i < height; i += 15) disc(ctx, x + 3.5, i, 1.6, '#ffcb70');
  }
  const ribbons = ['#ff7769', '#f8cf68', '#40d5c2', '#ef8bdb'];
  const line = (i) => 4 + Math.abs(Math.sin((i * Math.PI) / 10)) * 18;
  for (let i = 0; i < 20; i++) {
    const x = (i * width) / 20;
    polygon(ctx, [x, line(i), x + 22, line(i + 1), x + 11, line(i + 0.5) + 18], ribbons[i % 4]);
    disc(ctx, x, line(i), 2.4, '#ffeda5');
  }
  return ctx.canvas;
}

function pegSprite(gold) {
  const ctx = canvas(64, 64);
  const r = gold ? 14 : 9;
  if (gold) {
    const light = ctx.createRadialGradient(32, 32, 10, 32, 32, 32);
    light.addColorStop(0, '#ffbf5580');
    light.addColorStop(1, '#ff803600');
    disc(ctx, 32, 32, 32, light);
  }
  disc(ctx, 32, 35, r + 1, gold ? '#9e471f' : '#0d1a43');
  disc(ctx, 32, 32, r + 0.5, gold ? '#fff8b6' : '#abfff8');
  const sheen = ctx.createLinearGradient(32, 32 - r, 32, 32 + r);
  sheen.addColorStop(0, gold ? '#fff6a4' : '#b1ffed');
  sheen.addColorStop(0.46, gold ? '#ffc838' : '#37d9d4');
  sheen.addColorStop(1, gold ? '#e9781c' : '#1773a5');
  disc(ctx, 32, 32, r - 1, sheen);
  if (gold) {
    star(ctx, 32, 33.5, 11, '#fff2aa');
    star(ctx, 32, 32, 11, '#8b3e14');
  } else disc(ctx, 29, 29, 2, '#ffffffcb');
  return ctx.canvas;
}

function pearl(ctx, x, y) {
  disc(ctx, x, y + 1, radius + 1, '#0e193e');
  disc(ctx, x, y, radius, '#9dbae4');
  disc(ctx, x - 1, y - 1, radius - 1.5, '#f6ffff');
  disc(ctx, x - 3, y - 3, 3, '#fff');
}
function drawBucket(ctx, time) {
  const x = bucketX(time),
    half = bucketWidth / 2;
  ctx.save();
  ctx.translate(x, bucketY);
  polygon(ctx, [-half, 0, half, 0, half - 10, 32, 10 - half, 32], '#ffc569');
  polygon(ctx, [3 - half, 0, half - 3, 0, half - 12, 29, 12 - half, 29], '#ae376d');
  ctx.fillStyle = '#ffed9e';
  ctx.beginPath();
  ctx.roundRect(-half - 3, -3, bucketWidth + 6, 7, 3);
  ctx.fill();
  paint(ctx, 0, 17, '+1 ball', 15, '#fff5c3');
  ctx.restore();
}

export function mount(root, { finish, sound, motion, seed }) {
  const tour = getTour();
  let board, sky;
  let streak = 0,
    newCrown = false;
  root.innerHTML = `
    <div class="pk-machine">
      <canvas width="900" height="908" tabindex="0" aria-label="Festival board. Aim with the arrow keys and press Space to launch."></canvas>
      <div class="pk-side">
        <div class="pk-tour">
          <div class="pk-label"><span>Choose a board</span><b></b></div>
          <select aria-label="Choose a board before the first launch"></select>
        </div>
        <div class="pk-score">
          <div class="pk-label">Festival stars <b class="pk-stars"></b></div>
          <div class="pk-meter"><i></i></div>
          <div class="pk-prize"><b></b> happiness</div>
        </div>
        <div class="pk-stock">
          <div class="pk-label">Balls left <b></b></div>
          <div class="pk-balls" aria-hidden="true"></div>
        </div>
        <div class="pk-help">
          <div><i>★</i>Hit all 10 stars for a crown and +50% happiness.</div>
          <div><i>+1</i>Catch a ball in the moving bucket to keep it.</div>
        </div>
        <div class="pk-actions">
          <div class="pk-message" role="status"></div>
          <button type="button" class="primary pk-launch">Launch ball</button>
          <small>← → Aim · Space to fire</small>
        </div>
      </div>
    </div>`;
  const el = (selector) => root.querySelector(selector);
  const field = el('canvas');
  const picker = el('.pk-tour select');
  const button = el('.pk-launch');
  const ctx = field.getContext('2d');
  ctx.scale(2, 2);
  const gold = pegSprite(true),
    blue = pegSprite(false);
  let angle = 0;
  let preview;
  let pointer;
  let prev = null,
    remainder = 0;
  let frame,
    stopped = false,
    ending = 0;
  const particles = [];
  const trail = [];
  const controller = new AbortController();
  const signal = controller.signal;
  const on = (target, event, fn) => target.addEventListener(event, fn, { signal });

  function showCrowns(crowns) {
    const counter = el('.pk-tour b');
    counter.textContent = '♛ ' + crowns.length + '/' + courses.length;
    counter.setAttribute('aria-label', crowns.length + ' of ' + courses.length + ' crowns won');
    picker.innerHTML = courses
      .map(
        ({ name }, i) => '<option value="' + i + '">' + (crowns.includes(i) ? '♛ ' : '') + name + '</option>',
      )
      .join('');
    picker.value = String(board.course);
  }
  function start(course) {
    board = newBoard(seed, course);
    sky = fairground(course);
    // Only the last course picked counts, even if you preview all eight.
    const crowns = getTour().crowns;
    saveTour(visitCourse(tour.visited, course), crowns);
    showCrowns(crowns);
    for (const peg of board.pegs) {
      if (!peg.star) continue;
      aim(aimAt(peg.x, peg.y));
      if (preview.bounce?.star) break;
    }
    update('Tap a star to launch.');
    draw(0);
  }
  on(picker, 'change', () => {
    if (!picker.disabled) start(Number(picker.value));
  });
  function update(message) {
    el('.pk-stars').textContent = board.hits + ' / ' + stars;
    el('.pk-prize b').textContent = '+' + boost(board.hits) + '%';
    el('.pk-meter i').style.width = (100 * board.hits) / stars + '%';
    el('.pk-stock b').textContent = board.balls;
    el('.pk-balls').innerHTML =
      '<i></i>'.repeat(board.balls) + '<i class="pk-used"></i>'.repeat(turns - board.balls);
    el('.pk-message').textContent = message;
    button.disabled = !!board.ball || board.done;
    button.textContent = board.done ? 'Round over' : board.ball ? 'In play' : 'Launch ball';
  }
  function aim(next) {
    angle = Math.max(-limit, Math.min(limit, next));
    preview = guide(board, angle);
  }
  function shoot() {
    if (document.hidden || stopped || !launch(board, angle)) return;
    streak = 0;
    picker.disabled = true;
    el('.pk-tour span').textContent = 'Your board';
    field.focus({ preventScroll: true });
    sound(345);
    update('Watch it bounce!');
  }
  function point(e) {
    const rect = field.getBoundingClientRect();
    aim(
      aimAt(((e.clientX - rect.left) * width) / rect.width, ((e.clientY - rect.top) * height) / rect.height),
    );
  }
  on(field, 'pointerdown', (e) => {
    if (board.ball || board.done || e.button !== 0 || pointer != null) return;
    if (e.isTrusted) field.setPointerCapture(e.pointerId);
    pointer = e.pointerId;
    point(e);
  });
  on(field, 'pointermove', (e) => {
    if (
      !board.ball &&
      !board.done &&
      (pointer === e.pointerId || (pointer == null && e.pointerType === 'mouse'))
    )
      point(e);
  });
  on(field, 'pointerup', (e) => {
    if (pointer !== e.pointerId) return;
    pointer = null;
    const rect = field.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
      return;
    point(e);
    shoot();
  });
  function cancelPointer(e) {
    if (e.pointerId === pointer) pointer = null;
  }
  on(field, 'lostpointercapture', cancelPointer);
  on(field, 'pointercancel', cancelPointer);
  on(button, 'click', shoot);
  on(root, 'keydown', (e) => {
    if (e.target === picker) return;
    if (!['ArrowLeft', 'ArrowRight', ' ', 'Enter'].includes(e.key)) return;
    e.preventDefault();
    if (board.ball || board.done) return;
    if (e.key.startsWith('Arrow')) aim(angle + ((e.key === 'ArrowLeft' ? -1 : 1) * Math.PI) / 90);
    else if (!e.repeat) shoot();
  });

  function burst(x, y, hot) {
    if (!motion) return;
    for (let i = 0; i < (hot ? 16 : 5); i++) {
      const a = (i * tau) / (hot ? 16 : 5);
      const v = 60 + (i % 3) * 52;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 70,
        ttl: 0.45,
        color: hot ? ['#ffc561', '#fff59c', '#ff6da4'][i % 3] : '#91fdfc',
      });
    }
  }
  function react(event) {
    const { peg, caught } = event;
    if (peg) {
      burst(peg.x, peg.y, peg.star);
      if (peg.star) {
        streak++;
        sound(460 + board.hits * 50);
        update(streak > 1 ? streak + ' stars in one shot!' : 'Festival star! +5%');
      } else sound(250 + board.hits * 20);
    }
    if (board.done) {
      const fever = board.hits === stars;
      if (fever) {
        for (let i = 0; i < 7; i++) burst(45 + i * 60, 145 + (i % 2) * 160, true);
        const latest = getTour();
        if (!latest.crowns.includes(board.course)) {
          newCrown = true;
          const crowns = [...latest.crowns, board.course];
          saveTour(latest.visited, crowns);
          showCrowns(crowns);
        }
      }
      sound(fever ? 1290 : 510);
      update(fever ? 'Festival Fever!' : 'Festival complete!');
    } else if (!peg) {
      aim(angle);
      if (caught) {
        sound(1130);
        burst(bucketX(board.time), bucketY, true);
      }
      update(caught ? 'Free ball! Aim again.' : 'Tap a star to launch.');
    }
  }
  function draw(dt) {
    ctx.drawImage(sky, 0, 0, width, height);
    const aiming = !board.ball && !board.done;
    if (aiming) {
      for (const dot of preview.dots)
        disc(ctx, dot.x, dot.y, dot.bounced ? 1.8 : 2.7, dot.bounced ? '#a8fff1b3' : '#fff');
      if (preview.bounce) {
        ctx.beginPath();
        ctx.arc(preview.bounce.x, preview.bounce.y, preview.bounce.r + 5, 0, tau);
        ctx.strokeStyle = '#fff5cd';
        ctx.lineWidth = 1.7;
        ctx.stroke();
      }
    }
    for (const peg of board.pegs)
      if (!peg.hit) ctx.drawImage(peg.star ? gold : blue, peg.x - 32, peg.y - 32, 64, 64);

    ctx.save();
    ctx.translate(width / 2, top);
    ctx.rotate(-angle);
    ctx.fillStyle = '#ffc767';
    ctx.beginPath();
    ctx.roundRect(-12, 0, 24, 28, 5);
    ctx.fill();
    ctx.fillStyle = '#c56936';
    ctx.fillRect(-12, 19, 24, 4);
    disc(ctx, 0, 0, 19, '#ffcf73');
    disc(ctx, 0, 0, 15, '#29305d');
    if (aiming) pearl(ctx, 0, 0);
    ctx.restore();
    if (board.ball) {
      if (motion) {
        trail.push([board.ball.x, board.ball.y]);
        if (trail.length > 8) trail.shift();
        for (let i = 0; i < trail.length - 1; i++)
          disc(ctx, trail[i][0], trail[i][1], 1 + i * 0.77, streak > 1 ? '#ffbf69a0' : '#e9fcff66');
      }
      pearl(ctx, board.ball.x, board.ball.y);
    } else trail.length = 0;
    drawBucket(ctx, board.time);
    if (board.done) {
      const fever = board.hits === stars;
      ctx.fillStyle = '#141532a8';
      ctx.fillRect(0, 0, width, height);
      paint(ctx, width / 2, 213, fever ? 'Festival Fever!' : 'Festival complete!', 35, '#ffda7e');
      paint(ctx, width / 2, 256, '+' + boost(board.hits) + '% happiness', 23, '#fff4df');
      if (newCrown) paint(ctx, width / 2, 158, '♛ ' + courses[board.course].name, 23, '#ffda7e');
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.ttl -= dt;
      if (p.ttl <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 330 * dt;
      disc(ctx, p.x, p.y, p.ttl * 7, p.color);
    }
  }

  function cleanup() {
    stopped = true;
    controller.abort();
    cancelAnimationFrame(frame);
  }
  function loop(now) {
    if (stopped || !root.isConnected) return cleanup();
    const elapsed = prev === null ? 0 : Math.max(0, Math.min(0.1, (now - prev) / 1000));
    prev = now;
    if (!document.hidden) {
      remainder += elapsed;
      while (remainder >= step && !board.done) {
        const hit = tick(board);
        if (hit) react(hit);
        remainder -= step;
      }
      draw(elapsed);
      if (board.done) {
        ending += elapsed;
        if (ending >= (motion ? 1.45 : 0.7)) {
          cleanup();
          finish({
            boost: boost(board.hits),
            summary:
              (board.hits === stars ? 'Festival Fever! ' : '') +
              courses[board.course].name +
              ' · ' +
              board.hits +
              ' of 10 stars cleared.' +
              (newCrown ? ' You won a new crown!' : ''),
          });
          return;
        }
      }
    }
    frame = requestAnimationFrame(loop);
  }
  on(document, 'visibilitychange', () => {
    prev = null;
    pointer = null;
  });
  start(nextCourse(tour.visited, seed));
  field.focus({ preventScroll: true });
  frame = requestAnimationFrame(loop);
  return cleanup;
}
