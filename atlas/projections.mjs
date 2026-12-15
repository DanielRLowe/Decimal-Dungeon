// The source atlas is equirectangular and cropped at 85° N and 67° S.
// Keep hemisphere, date-line and polar math common to drawing and picking.
const radians = Math.PI / 180;
const across = (360 * radians) / 1000;
const down = (152 * radians) / 540;

export const wrapX = (x) => x - Math.floor(x / 1000) * 1000;
export const shortestX = (dx) => wrapX(dx + 500) - 500;
export function copies(left, right) {
  const offsets = [];
  for (let i = Math.floor(left / 1000); i < Math.ceil(right / 1000); i++) offsets.push(1000 * i);
  return offsets;
}

export function globeView(v, orbit, offset, campaign = false) {
  const lat = 85 * radians - orbit.y * down;
  const gap = Math.min(offset, v.w * 0.21);
  // Leave the time controls and layer picker outside the initial globe.
  const top = campaign ? 74 : 32,
    bottom = 74;
  return {
    cx: v.w / 2 + gap,
    cy: (v.h + top - bottom) / 2,
    r: Math.max(24, Math.min((v.w - 2 * gap) * 0.445, (v.h - top - bottom) / 2)) * orbit.zoom,
    lon: (orbit.x - 500) * across,
    lat,
    x: orbit.x,
    y: orbit.y,
    s: Math.sin(lat),
    c: Math.cos(lat),
  };
}

export function globePan(orbit, view, dx, dy) {
  orbit.x = wrapX(orbit.x + dx / (view.r * across * Math.max(0.28, view.c)));
  orbit.y = Math.min((175 * 540) / 152, Math.max((-5 * 540) / 152, orbit.y + dy / (view.r * down)));
}

export function globeScreen(v, x, y) {
  const phi = 85 * radians - y * down,
    theta = (x - v.x) * across;
  const sin = Math.sin(phi),
    cos = Math.cos(phi),
    dz = cos * Math.cos(theta);
  return [v.cx + v.r * cos * Math.sin(theta), v.cy - v.r * (v.c * sin - v.s * dz), v.c * dz + v.s * sin];
}

export function globeWorld(v, x, y) {
  const dx = (x - v.cx) / v.r,
    dy = (v.cy - y) / v.r;
  const z2 = 1 - dx * dx - dy * dy;
  if (z2 < -1e-10) return null;
  const z = Math.sqrt(Math.max(z2, 0));
  const lat = Math.asin(Math.min(1, Math.max(-1, dy * v.c + z * v.s)));
  return [wrapX(v.x + Math.atan2(dx, z * v.c - dy * v.s) / across), (85 * radians - lat) / down];
}

export function nearestMarker(markers, x, y) {
  let best,
    distance = Infinity;
  for (const m of markers || []) {
    const d = (x - m[1]) ** 2 + (y - m[2]) ** 2;
    if (d <= m[3] ** 2 && d < distance) {
      best = m;
      distance = d;
    }
  }
  return best;
}

// Units traveling on the same leg share a trail. Screen-space slots keep
// each model visible while it moves, even at low map magnification.
export function groupUnits(units) {
  const groups = new Map();
  for (const unit of units) {
    const m = unit.move;
    const key = m ? [unit.owner, m.from, m.to, m.start, m.end].join(',') : unit.country;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(unit);
  }
  return groups.values();
}
export function unitSlot(i, n, gap, cols = 5) {
  const row = Math.floor(i / cols);
  const width = Math.min(n - row * cols, cols);
  return [((i % cols) - (width - 1) / 2) * gap, (row - (Math.ceil(n / cols) - 1) / 2) * gap];
}
