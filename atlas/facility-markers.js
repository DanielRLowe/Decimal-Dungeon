import { facilityImage } from './facilities.js';

// Both projections share the same list, painting order, and screen-space
// targets. Build it on simulation or filter changes, not on each frame.
export function facilityRows({ s, layer, buildingFilter, selected }) {
  if (!s || layer === 'Regions') return [];
  const filter = layer === 'Buildings' && buildingFilter;
  const all = Object.keys(AtlasStrategy.BUILDINGS);
  const rows = [];
  for (const [id, country] of s.countries.entries()) {
    const plan = !filter && s.owners[id] === 0 && (id === selected || layer === 'Buildings');
    const projects = AtlasStrategy.projects(country).filter((p) => !filter || p.key === filter);
    if (!plan && !country.built.length && !projects.length) continue;
    const existing = all.filter(
      (key) =>
        (!filter || filter === key) && (projects.some((p) => p.key === key) || country.built.includes(key)),
    );
    if (plan || existing.length) rows.push({ id, keys: plan ? all : existing, existing, projects });
  }
  return rows.sort(
    (a, b) =>
      Number(b.id === selected) - Number(a.id === selected) ||
      b.projects.length - a.projects.length ||
      Number(!!b.existing.length) - Number(!!a.existing.length) ||
      Number(s.owners[b.id] === 0) - Number(s.owners[a.id] === 0) ||
      b.existing.length - a.existing.length,
  );
}

// Saturation blending also works in Safari versions without canvas filters.
// Keep the plus bright so an unbuilt project still looks clickable.
function unbuilt(g, x, y, size) {
  g.save();
  g.beginPath();
  g.roundRect(x, y, size, size, size * 0.23);
  g.globalCompositeOperation = 'saturation';
  g.fillStyle = '#888';
  g.fill();
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#0000002e';
  g.fill();
  const r = Math.max(5, size * 0.21);
  const cx = x + size - r * 0.7,
    cy = y + r * 0.7;
  g.beginPath();
  g.arc(cx, cy, r, 0, 2 * Math.PI);
  g.fillStyle = '#152937';
  g.fill();
  g.lineWidth = 1.2;
  g.strokeStyle = '#d0e2eb';
  g.stroke();
  g.beginPath();
  g.moveTo(cx - r * 0.54, cy);
  g.lineTo(cx + r * 0.54, cy);
  g.moveTo(cx, cy - r * 0.54);
  g.lineTo(cx, cy + r * 0.54);
  g.lineWidth = 1.7;
  g.strokeStyle = '#fff';
  g.stroke();
  g.restore();
}

function clock(g, queue, x, y, size) {
  const r = Math.max(5.5, size * 0.23),
    cx = x + size - r * 0.63,
    cy = y + r * 0.7;
  const progress = 1 - queue.days / (queue.duration || AtlasStrategy.BUILDINGS[queue.key].days);
  g.beginPath();
  g.arc(cx, cy, r, 0, 2 * Math.PI);
  g.fillStyle = '#ffda88';
  g.fill();
  g.strokeStyle = '#102536';
  g.lineWidth = 1.6;
  g.stroke();
  g.beginPath();
  g.moveTo(cx, cy - r * 0.55);
  g.lineTo(cx, cy);
  g.lineTo(cx + r * 0.39, cy + r * 0.2);
  g.stroke();
  g.fillStyle = '#020e19';
  g.fillRect(x, y + size + 1, size, 3);
  g.fillStyle = '#ffce69';
  g.fillRect(x, y + size + 1, size * Math.max(0, progress), 3);
}

// Reserve the buildings' silhouettes, then try clear open space to the
// sides. Never paint a card across a troop, deadline, or another card.
function position(x, y, hw, hh, gap, fits) {
  const dx = gap + hw,
    dy = gap + hh;
  for (const [a, b] of [
    [0, -dy],
    [-dx, 0],
    [dx, 0],
    [0, dy],
    [-dx, -dy],
    [dx, -dy],
    [-dx, dy],
    [dx, dy],
  ]) {
    const cx = x + a,
      cy = y + b;
    if (fits(cx, cy, hw + 3, hh + 3)) return [cx, cy];
  }
}

// A short stem lets a badge sit beside its models. The shaded edge keeps
// the icons legible on pale terrain and when the globe turns toward night.
function backdrop(g, x, y, cx, cy, w, h, active, inset) {
  const anchor = Math.min(0.6, inset / Math.hypot(cx - x, cy - y));
  const ax = x + anchor * (cx - x),
    ay = y + anchor * (cy - y);
  g.beginPath();
  g.moveTo(ax, ay);
  g.lineTo(cx, cy);
  g.strokeStyle = '#0a2032c9';
  g.lineWidth = 3.3;
  g.stroke();
  g.lineWidth = 1.4;
  g.strokeStyle = active ? '#ffd783' : '#c4e0e8';
  g.stroke();
  g.beginPath();
  g.arc(ax, ay, 3.3, 0, 2 * Math.PI);
  g.fillStyle = g.strokeStyle;
  g.fill();
  g.strokeStyle = '#102235';
  g.stroke();
  g.beginPath();
  g.roundRect(cx - w / 2, cy - h / 2, w, h, 8);
  g.fillStyle = '#0d2434fa';
  g.shadowColor = '#03132294';
  g.shadowBlur = 6;
  g.shadowOffsetY = 2;
  g.fill();
  g.shadowBlur = g.shadowOffsetY = 0;
  g.strokeStyle = active ? '#ffd783' : '#c4e0e8';
  g.stroke();
}

export function drawFacilities(map, project, busy, fits, flags, globeRadius = 0) {
  const { s, layer, selected, moving, placing } = map.data;
  const named = new Set();
  if (!s || moving || placing || !map.facilities.length) return named;
  const g = map.ctx,
    v = map.v;
  const detailed = layer === 'Buildings';
  const close = globeRadius ? globeRadius >= 430 : v.scale >= 4;
  // Keep controls clear even when the user zooms right into the capital.
  const leftEdge = Math.max(4, 2 * map.handlers.offset() + 20);
  const fitsMap = (x, y, hw, hh) =>
    x - hw > leftEdge &&
    x + hw < v.w - 70 &&
    y - hh > 3 &&
    y + hh < v.h - 74 &&
    !(y - hh < 73 && Math.abs(x - v.w * 0.5) < hw + 178) &&
    !(v.w > 1100 && x + hw > v.w - 295 && y - hh < 140) &&
    !(x + hw > v.w - 210 && y + hh > v.h - 148 && !globeRadius) &&
    fits(x, y, hw, hh);
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '800 12px Manrope';
  for (const row of map.facilities) {
    const { id, existing, projects } = row;
    const active = id === selected;
    // The six planning targets are always available in Buildings. On the
    // political map leave an undeveloped capital free for the player's units.
    if (!detailed && map.data.minimalPins && !existing.length) continue;
    if (!active && !detailed && !close && layer !== 'Economy') continue;
    // At world scale give space to real facilities first. Zoom or select a
    // country to reveal a full set of planning shortcuts.
    const crowded = !active && !close && map.facilities.length > 4;
    if (crowded && !existing.length) continue;
    const [x, y, z = 1] = project(map.cap(id));
    if (z < 0.06 || x < 0 || x > v.w || y < 0 || y > v.h) continue;
    const title = map.name(id);
    const titleWidth = Math.min(164, g.measureText(title).width + 24);
    // At close range the rendered buildings surround the city center.
    // Start beyond the roofline. Compress only in crowded areas.
    const px =
      globeRadius || v.scale < 4 ? 0 : Math.min(v.scale * 3.1, active ? 125 : 86) * (active ? 1.38 : 1);
    const gap = Math.max(13, px * 1.65 + 8);
    const size = detailed ? (active ? 35 : close ? 29 : 23) : active ? 24 : 19;
    let placed;
    for (const compact of [false, true]) {
      const keys =
        (!detailed && map.data.minimalPins) || crowded || (compact && !active && existing.length)
          ? existing
          : row.keys;
      const tile = compact ? 17 : size;
      const heading = detailed && !compact ? 19 : 0;
      const padding = heading ? 6 : 4;
      const run = keys.length * (tile + 3) - 3;
      const w = Math.max(run, heading ? titleWidth : 0) + padding * 2;
      const h = tile + heading + padding * 2 + (projects.length ? 4 : 0);
      const pos =
        position(x, y, w / 2, h / 2, gap, fitsMap) ??
        (px && position(x, y, w / 2, h / 2, Math.max(12, gap * 0.72), fitsMap));
      if (!pos) continue;
      placed = { keys, tile, heading, padding, run, w, h, pos };
      break;
    }
    if (!placed) continue;
    const {
      keys,
      tile,
      heading,
      padding,
      run,
      w,
      h,
      pos: [cx, cy],
    } = placed;
    const l = cx - w / 2,
      t = cy - h / 2;
    backdrop(g, x, y, cx, cy, w, h, active, px);
    if (heading) {
      const left = cx - titleWidth / 2;
      if (flags[id]?.naturalWidth) g.drawImage(flags[id], left, t + padding + 1, 17, 12);
      g.fillStyle = active ? '#ffe1a5' : '#f2f9fa';
      g.fillText(title, cx + 11, t + padding + 7, titleWidth - 22);
      named.add(id);
    }
    map.markers.push([id, l, t, l + w, t + h]);
    const top = t + padding + heading;
    for (const [i, key] of keys.entries()) {
      const left = cx - run / 2 + i * (tile + 3);
      const icon = facilityImage(key);
      if (icon?.complete && icon.naturalWidth > 0) g.drawImage(icon, left, top, tile, tile);
      else map.sprite(key === 'harbor' ? 'port' : key, left + tile / 2, top + tile / 2, tile);
      const queue = projects.find((p) => p.key === key);
      const missing = !existing.includes(key);
      if (queue) clock(g, queue, left, top, tile);
      else if (missing) unbuilt(g, left, top, tile);
      map.facilityPins.push({
        id,
        key,
        missing,
        left: left - 1.5,
        top: top - 2,
        right: left + tile + 1.5,
        bottom: top + tile + 4,
      });
    }
    busy.push([cx, cy, w / 2 + 3, h / 2 + 3]);
  }
  g.restore();
  return named;
}

export function facilityHint(map, { id, key }) {
  const { s } = map.data;
  const country = s.countries[id];
  const queue = AtlasStrategy.projects(country).find((p) => p.key === key);
  const item = AtlasStrategy.BUILDINGS[key];
  let status = 'Complete';
  if (queue) status = queue.days + (queue.days === 1 ? ' day left' : ' days left');
  else if (!country.built.includes(key)) {
    const check = AtlasStrategy.canBuild(s, id, key);
    status = check.ok
      ? `Build · ${item.cost} points · ${item.materials} materials · ${check.days} days`
      : 'Plan · ' + check.reason;
  }
  const name = map.name(id),
    faction = s.factions[s.owners[id]]?.name;
  return {
    name: item.name + ' · ' + name,
    label: (faction && faction !== name ? faction + ' · ' : '') + status,
  };
}
