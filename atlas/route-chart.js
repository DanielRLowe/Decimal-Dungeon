import { extent } from './navigation.mjs';
import { shortestX } from './projections.mjs';

const S = AtlasStrategy;
let outlines;
// Center the drawn route using the same wrapped longitude as the big map.
function chart(canvas, s, id, was, trip) {
  outlines ??= DungeonCampaign.NATIONS.map((n) => new Path2D(n.path));
  const from = S.capital(s, id);
  const caps = (path) => [from, ...path.map((to) => S.capital(s, to))];
  const past = was ? caps(was.path) : [],
    next = caps(trip.path);
  const { x, y, w, h } = extent([...past, ...next].map((c) => [c.x, c.y]));
  const rect = canvas.getBoundingClientRect();
  const W = rect.width,
    H = rect.height,
    scale = Math.min((W - 98) / Math.max(w, 10), (H - 67) / Math.max(h, 8));
  const r = Math.min(2, devicePixelRatio);
  canvas.width = W * r;
  canvas.height = H * r;
  const c = canvas.getContext('2d');
  c.scale(r, r);
  c.fillStyle = '#172e44';
  c.fillRect(0, 0, W, H);
  c.save();
  c.translate(W * 0.5, H * 0.5);
  c.scale(scale, scale);
  c.translate(-x, -y);
  c.lineJoin = 'round';
  c.lineWidth = 0.95 / scale;
  c.strokeStyle = '#101b29';
  for (const dx of [-1000, 0, 1000]) {
    if (dx > x + W / (2 * scale) || dx + 1000 < x - W / (2 * scale)) continue;
    c.save();
    c.translate(dx, 0);
    for (let i = 0; i < outlines.length; i++) {
      c.fillStyle = s.owners[i] === 0 ? '#41796e' : s.owners[i] > 0 ? '#875551' : '#646b67';
      c.fill(outlines[i]);
      c.stroke(outlines[i]);
    }
    c.restore();
  }
  c.restore();
  c.strokeStyle = '#d5edff11';
  c.lineWidth = 1;
  c.beginPath();
  for (let a = 0; a < W; a += 32) {
    c.moveTo(a, 0);
    c.lineTo(a, H);
  }
  for (let a = 0; a < H; a += 32) {
    c.moveTo(0, a);
    c.lineTo(W, a);
  }
  c.stroke();
  const point = (cap) => [W * 0.5 + shortestX(cap.x - x) * scale, H * 0.5 + (cap.y - y) * scale];
  const dot = (cx, cy, fill, size) => {
    c.fillStyle = fill;
    c.strokeStyle = '#172332';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(cx, cy, size, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  };
  function line(caps, old) {
    const color = old ? '#f6dcc1' : '#9ffff1';
    const route = new Path2D();
    let [a, b] = point(caps[0]);
    route.moveTo(a, b);
    for (const cap of caps.slice(1)) {
      const [x2, y2] = point(cap);
      const len = Math.max(1, Math.hypot(x2 - a, y2 - b)),
        bend = ((old ? 1 : -1) * Math.min(30, len * 0.21)) / len;
      route.quadraticCurveTo((a + x2) / 2 + (b - y2) * bend, (b + y2) / 2 + (x2 - a) * bend, x2, y2);
      a = x2;
      b = y2;
    }
    c.lineWidth = 5;
    c.strokeStyle = '#081b2c99';
    c.stroke(route);
    if (old) c.setLineDash([4, 4]);
    c.lineWidth = old ? 2 : 3;
    c.strokeStyle = color;
    c.stroke(route);
    c.setLineDash([]);
    for (const cap of caps.slice(1, -1)) dot(...point(cap), color, 4);
  }
  if (was) line(past, true);
  line(next, false);
  const a = point(from),
    b = point(next.at(-1));
  dot(...a, '#ffce77', 6);
  dot(...b, '#97f7e7', 7);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '800 12px Manrope,sans-serif';
  function label(text, [cx, cy], sign) {
    const size = Math.min(W * 0.43, c.measureText(text).width) + 14;
    cx = Math.max(size * 0.5 + 2, Math.min(W - size * 0.5 - 2, cx));
    cy += sign * 19;
    c.fillStyle = '#0b1826e6';
    c.fillRect(cx - size / 2, cy - 10, size, 20);
    c.fillStyle = '#f8edda';
    c.fillText(text, cx, cy, size - 12);
  }
  const order = a[1] > b[1] ? 1 : -1;
  label(S.name(s, id), a, order);
  label(S.name(s, trip.path.at(-1)), b, -order);
}

export function routeChart({ s, id, body, show, icon, labels }, comparison, back) {
  const { rows, key } = comparison;
  const day = (n) => n + (n === 1 ? ' day' : ' days');
  const root = body.querySelector('.base-picks');
  root.classList.add('base-chart');
  const noun = key === 'airport' ? 'By jet' : 'With ' + labels[key].toLowerCase();
  root.innerHTML = `<div class="route-options">
    <button class="secondary" type="button">${icon('ArrowLeft')} Projects</button>
    <select aria-label="Compare a destination">${rows
      .map(
        ({ to, was, trip, due }, i) =>
          '<option value="' +
          i +
          '">' +
          (due ? '⚠ ' : '') +
          show(to) +
          ' · ' +
          (was ? day(was.days) : 'No route') +
          ' → ' +
          day(trip.days) +
          '</option>',
      )
      .join('')}</select>
    </div>
    <canvas role="img" aria-label="Old and new routes"></canvas>
    <div class="route-outcome" aria-live="polite"></div>`;
  const sel = root.querySelector('select');
  const draw = () => {
    const { was, trip, due, arrival, inTime } = rows[Number(sel.value)];
    const note = due
      ? 'Border warning on day ' +
        due +
        '. ' +
        (arrival == null
          ? 'Check the build cost.'
          : inTime
            ? 'Arrive by day ' + arrival + ' if you start now.'
            : 'Day ' + arrival + ' is too late. Send help now!')
      : arrival == null
        ? 'Compare travel time after construction.'
        : 'Start now and arrive on day ' + arrival + ', including construction.';
    root.querySelector('.route-outcome').innerHTML = `<div>
      <span>On foot <b>${was ? day(was.days) : 'No route'}</b></span>
      <span>${noun} <b>${day(trip.days)}</b></span>
      </div><small class="${due ? 'gold' : ''}">${note}</small>`;
    chart(root.querySelector('canvas'), s, id, was, trip);
  };
  root.querySelector('button').onclick = back;
  sel.onchange = draw;
  draw();
  sel.focus({ preventScroll: true });
}
