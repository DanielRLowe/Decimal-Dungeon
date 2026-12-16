import { shortestX, wrapX } from './projections.mjs';

// An illustrative line between the actual capitals. Draw the same quadratic
// on the terrain that the train and its camera use, even at the date line.
export function railLine(points) {
  const segments = [];
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const dx = shortestX(b.x - a.x),
      dy = b.y - a.y;
    const size = Math.hypot(dx, dy);
    if (size < 0.001) continue;
    const bend = Math.min(0.185, 4 / size);
    segments.push({ x: a.x, y: a.y, dx, dy, ax: -dy * bend, ay: dx * bend, start: length, size });
    length += size;
  }
  function raw(at) {
    const p = segments.find((u) => u.start + u.size > at) ?? segments.at(-1);
    const r = Math.min(1, Math.max(0, (at - p.start) / p.size));
    const curve = 2 * (1 - r) * r,
      slope = 2 - 4 * r;
    return {
      x: wrapX(p.x + p.dx * r + curve * p.ax),
      y: p.y + p.dy * r + curve * p.ay,
      angle: Math.atan2(p.dy + p.ay * slope, p.dx + p.ax * slope),
    };
  }
  if (!length) return null;
  // Round the junction at the middle station. A sharp corner can leave a
  // carriage on the previous leg facing into the front of the engine.
  const mid = segments[0].size;
  const radius = Math.min(mid * 0.55, (length - mid) * 0.55, 6);
  const a = raw(mid - radius),
    b = raw(mid),
    c = raw(mid + radius);
  const dx1 = shortestX(b.x - a.x),
    dx2 = shortestX(c.x - b.x);
  function point(t) {
    if (!radius || Math.abs(t - mid) >= radius) return raw(t);
    const u = (t - mid + radius) / (radius * 2),
      v = 1 - u;
    return {
      x: wrapX(a.x + dx1 * (1 - v * v) + dx2 * u * u),
      y: v * v * a.y + 2 * v * u * b.y + u * u * c.y,
      angle: Math.atan2(v * (b.y - a.y) + u * (c.y - b.y), v * dx1 + u * dx2),
    };
  }
  const vertices = [];
  const count = Math.min(640, Math.max(60, Math.ceil(length * 2)));
  let x = points[0].x;
  for (let i = 0; i <= count; i++) {
    const p = point((i * length) / count);
    x += shortestX(p.x - x);
    vertices.push([x, p.y]);
  }
  return { vertices, length, point };
}

export function track(g, line, k) {
  g.save();
  const px = Math.min(1 / k, 0.235);
  g.lineJoin = 'round';
  for (const offset of [-1000, 0, 1000]) {
    if (line.vertices.every(([x]) => x + offset < 0) || line.vertices.every(([x]) => x + offset > 1000))
      continue;
    g.beginPath();
    for (const [x, y] of line.vertices) g.lineTo(x + offset, y);
    const stroke = (width, color) => {
      g.strokeStyle = color;
      g.lineWidth = width * px;
      g.stroke();
    };
    stroke(8, '#2a1f1aa1');
    g.setLineDash([1.74 * px, 3.5 * px]);
    stroke(8, '#f4af61');
    g.setLineDash([]);
    stroke(5, '#ffe4a8');
    stroke(2.45, '#16232c');
  }
  g.restore();
}

export function ride(line, t, k) {
  const length = line.length;
  const period = Math.max(18, Math.min(56, length / 3.25));
  const phase = (t / period + 0.235) % 2;
  const dir = phase < 1 ? 1 : -1;
  const r = dir === 1 ? phase : 2 - phase;
  const size = Math.min(length * 0.14, Math.min(85, Math.max(25, k * 2.84)) / k);
  const at = (length - 2.4 * size) * r + size * 1.2;
  const frame = (d) => {
    const p = line.point(at + d * size * dir);
    if (dir === -1) p.angle += Math.PI;
    return p;
  };
  const engine = frame(0);
  let gap = 0.986,
    car = frame(-gap);
  for (let i = 0; i < 12; i++) {
    const separation = Math.hypot(shortestX(engine.x - car.x), engine.y - car.y);
    if (separation >= size * 0.984) break;
    gap += Math.max(0.04, 0.98 - separation / size);
    car = frame(-gap);
  }
  return { frame, size, engine, car };
}

export function locomotive(map, train, time) {
  const { engine, car, size } = train;
  const k = map.v.scale,
    px = size * k;
  if (px < 7) return;
  const g = map.ctx;
  for (const [key, p] of [
    ['carriage', car],
    ['express', engine],
  ]) {
    if (map.table?.models) map.piece(key, p.x, p.y, px, -p.angle, '', 0, 1);
    else {
      const [x, y] = map.screen(p.x, p.y);
      g.save();
      g.translate(x, y);
      g.rotate(p.angle);
      g.scale(px, px);
      g.lineWidth = 0.045;
      g.strokeStyle = '#203343';
      g.fillStyle = key === 'express' ? '#234667' : '#d3462c';
      g.fillRect(-0.43, -0.146, 0.868, 0.292);
      g.strokeRect(-0.43, -0.146, 0.868, 0.292);
      g.fillStyle = '#ffd989';
      for (let i = -0.335; i <= 0.34; i += 0.216) g.fillRect(i, -0.123, 0.073, 0.24);
      if (key === 'express') {
        g.fillStyle = '#992e21';
        g.fillRect(-0.458, -0.16, 0.29, 0.32);
        g.fillStyle = '#fcf3c7';
        g.fillRect(0.379, -0.07, 0.094, 0.14);
      }
      g.restore();
    }
  }
  // A few puffs rise from the stack in screen space, trailing the engine.
  if (!map.table?.models) return;
  g.save();
  for (let i = 0; i < 6; i++) {
    const u = (time * 0.71 + i / 6) % 1;
    const p = train.frame(0.258 - 1.63 * u);
    const [x, y] = map.screen(p.x, p.y, map.height(p.x, p.y) + size * (0.57 + u * 0.58));
    const radius = px * (0.055 + 0.105 * u);
    g.fillStyle = 'rgba(250,246,224,' + 0.75 * (1 - u) + ')';
    g.beginPath();
    g.arc(x + u * px * 0.071, y - u * px * 0.27, radius, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}
