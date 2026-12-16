// Reuse exact, ordered Natural Earth segments to light up a contested
// boundary. A path is computed once per pair, including on custom maps.
const seams = new WeakMap();
function sharedBorder(a, b) {
  let cache = seams.get(a);
  if (!cache) {
    cache = new Map();
    seams.set(a, cache);
  }
  if (cache.has(b)) return cache.get(b);
  const outline = new Path2D();
  const visit = (n, fn) => {
    for (const ring of n.path.split('M')) {
      const points = ring.match(/[0-9.]+,[0-9.]+/g);
      if (!points) continue;
      let prev = points.at(-1),
        connected = false;
      for (const p of points) {
        const key = p < prev ? p + ' ' + prev : prev + ' ' + p;
        connected = fn(key, prev, p, connected);
        prev = p;
      }
    }
  };
  const edges = new Set();
  visit(a, (key) => edges.add(key));
  visit(b, (key, prev, p, connected) => {
    if (!edges.has(key)) return false;
    if (!connected) outline.moveTo(...prev.split(',').map(Number));
    outline.lineTo(...p.split(',').map(Number));
    return true;
  });
  cache.set(b, outline);
  return outline;
}
export function frontLines(g, data, visible, lands, paths, scale) {
  const { s, layer, target, moving } = data;
  if (!s || !['Political', 'Defense'].includes(layer)) return;
  if (scale < 2.85 && layer === 'Political') {
    // Let connected territories read as a single empire from far away.
    // A fine internal line preserves each country's original boundary.
    g.save();
    g.lineCap = 'round';
    for (const n of visible) {
      const id = n.id,
        owner = s.owners[id];
      if (owner < 0 || s.countries[id].rebels) continue;
      for (const adjacent of n.neighbors) {
        if (
          adjacent <= id ||
          s.owners[adjacent] !== owner ||
          n.seaNeighbors.includes(adjacent) ||
          s.countries[adjacent].rebels
        )
          continue;
        const boundary = sharedBorder(n, lands[adjacent]);
        g.strokeStyle = s.factions[owner].color;
        g.lineWidth = 3.5 / scale;
        g.stroke(boundary);
        g.strokeStyle = '#1a15285c';
        g.lineWidth = 0.66 / scale;
        g.stroke(boundary);
      }
    }
    g.restore();
  }
  if (scale < 2.3) return;
  const threats = new Set(s.warnings.map((w) => w.target));
  const attacks = new Set(s.attacks.map((a) => a.to));
  g.save();
  g.lineCap = 'round';
  for (const n of visible) {
    const id = n.id;
    if (!s.owners[id]) continue;
    for (const own of n.neighbors) {
      if (s.owners[own] !== 0 || n.seaNeighbors.includes(own)) continue;
      const danger = threats.has(own);
      const planned = id === target || attacks.has(id);
      const contested = danger || planned;
      if (!(contested || moving || layer === 'Defense' || s.owners[id] > 0 || id === data.selected)) continue;
      const border = sharedBorder(n, lands[own]);
      const edge = (width, tint) => {
        g.lineWidth = width / scale;
        g.strokeStyle = tint;
        g.stroke(border);
      };
      edge(contested ? 9 : 4, '#221d2dd1');
      g.save();
      g.clip(paths[own], 'evenodd');
      const tone = danger ? '#ff654a' : moving ? '#53ffe4' : '#ffbe45';
      edge(contested ? 10 : 5.5, tone);
      if (contested) {
        // Square teeth mark the player's side of the frontier.
        g.lineCap = 'butt';
        g.setLineDash([2.1 / scale, 4.8 / scale]);
        edge(18, '#222132d1');
        edge(15, tone);
        g.setLineDash([]);
        edge(6.5, danger ? '#ffffbc' : moving ? '#cdfff5' : '#fff1ab');
      }
      g.restore();
      edge(1.47, '#222132');
    }
  }
  g.restore();
}

export function routeArc(p, q) {
  const dx = q[0] - p[0],
    dy = q[1] - p[1],
    len = Math.hypot(dx, dy);
  const height = Math.min(len * 0.115, 72) * (dx >= 0 ? 1 : -1);
  const bow = height / Math.max(1, len);
  const point = (t, off = 0) => {
    const bend = t * (1 - t) * 4 * bow;
    const slope = (1 - 2 * t) * 4 * bow;
    const x = dx + slope * dy,
      y = dy - slope * dx;
    const m = off / Math.max(1, Math.hypot(x, y));
    return [p[0] + dx * t + dy * bend - m * y, p[1] + dy * t - dx * bend + m * x];
  };
  return { len, point };
}

// The outline, moving chevrons and miniatures use the same curve. Keep a
// little room at both capitals for a flag or an army counter.
export function drawArrow(g, p, q, t, color, planned) {
  const { len, point } = routeArc(p, q);
  if (len < 13) return;
  const weight = Math.max(2.25, Math.min(planned ? 7.5 : 8.8, len * 0.035));
  const tip = 1 - Math.min(0.18, 18 / len);
  const tail = Math.min(0.14, 18 / len);
  const throat = tip - Math.min(0.24, (weight * 3.9) / len);
  g.save();
  g.lineJoin = 'round';
  const trace = (dir) => {
    for (let j = 0; j <= 25; j++) {
      const f = dir > 0 ? j / 25 : 1 - j / 25;
      const xy = point(tail + (throat - tail) * f, dir * weight * (0.32 + 0.65 * f));
      if (!j && dir > 0) g.moveTo(...xy);
      else g.lineTo(...xy);
    }
  };
  g.beginPath();
  trace(1);
  g.lineTo(...point(throat - 0.012, weight * 1.87));
  g.lineTo(...point(tip));
  g.lineTo(...point(throat - 0.012, -weight * 1.87));
  trace(-1);
  g.closePath();
  g.strokeStyle = '#0e1725ec';
  g.lineWidth = 4.2;
  g.shadowColor = '#11152180';
  g.shadowBlur = 5;
  g.shadowOffsetY = 2;
  g.stroke();
  g.shadowColor = 'transparent';
  g.shadowOffsetY = 0;
  const ribbon = g.createLinearGradient(...p, ...q);
  ribbon.addColorStop(0, planned ? '#bafff1' : '#fff2c2');
  ribbon.addColorStop(0.25, color);
  ribbon.addColorStop(0.78, color);
  ribbon.addColorStop(1, planned ? '#30bcb4' : '#fa9f49');
  g.globalAlpha = 0.94;
  g.fillStyle = ribbon;
  g.fill();
  g.lineWidth = 1.35;
  g.strokeStyle = planned ? '#afffee' : '#ffdd91';
  g.stroke();
  g.clip();
  const count = Math.ceil(len / 39);
  g.lineWidth = 2;
  g.strokeStyle = '#fffbe4cc';
  for (let i = 0; i < count; i++) {
    const a = (i + ((t * 1.3) % 1)) / count;
    g.beginPath();
    g.moveTo(...point(a - 6 / len, weight * 0.87));
    g.lineTo(...point(a, 0));
    g.lineTo(...point(a - 6 / len, -weight * 0.87));
    g.stroke();
  }
  g.restore();
}

export function armyBadge(map, unit, stack, x, y, busy, flag) {
  const {
    ctx: g,
    data: { s },
  } = map;
  const f = s.factions[unit.owner],
    tint = f.color;
  const isOurs = !unit.owner;
  const moving = unit.move;
  const count =
    stack.selected && stack.selected < stack.count ? stack.selected + '/' + stack.count : stack.count;
  const extra = moving ? ' · ' + (moving.end - s.day) + 'd' : '';
  const label = count + extra;
  g.save();
  g.font = '900 13px Manrope,system-ui';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const hw = Math.ceil((g.measureText(label).width + 39) / 2),
    hh = 12;
  x = Math.round(x);
  y = Math.round(y);
  const bg = g.createLinearGradient(x, y - hh, x, y + hh);
  bg.addColorStop(0, isOurs ? '#375060' : '#484451');
  bg.addColorStop(0.46, isOurs ? '#203446' : '#222433');
  bg.addColorStop(1, '#0e1620');
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(x - hw, y - hh, hw * 2, hh * 2, 3.5);
  g.shadowColor = '#06111bd4';
  g.shadowBlur = 3;
  g.shadowOffsetY = 2;
  g.lineWidth = 3.8;
  g.strokeStyle = '#050c15';
  g.stroke();
  g.fill();
  g.shadowColor = 'transparent';
  g.shadowOffsetY = 0;
  g.lineWidth = 1.6;
  g.strokeStyle = stack.selected ? '#76fff0' : tint;
  g.stroke();
  g.fillStyle = '#f4e6ca';
  g.fillRect(x - hw + 4, y - 7, 20, 14);
  if (flag?.naturalWidth) g.drawImage(flag, x - hw + 5, y - 6, 18, 12);
  g.fillStyle = stack.selected ? '#84ffee' : '#fff8eb';
  g.fillText(label, x + 12, y - 0.5);
  if (isOurs) {
    g.beginPath();
    g.moveTo(x - 4.6, y + hh);
    g.lineTo(x, y + hh + 5.3);
    g.lineTo(x + 4.6, y + hh);
    g.fillStyle = stack.selected ? '#76fff0' : '#fff0c4';
    g.fill();
  }
  if (stack.assigned) {
    g.fillStyle = '#5af6d2';
    g.beginPath();
    g.arc(x - hw + 4, y - hh + 2, 4, 0, 2 * Math.PI);
    g.fill();
    g.strokeStyle = '#13252b';
    g.lineWidth = 1.4;
    g.stroke();
  }
  g.restore();
  const hit = isOurs && !moving && !unit.transit ? map.bars : map.unitTags;
  for (let dx = -hw + 12; dx < hw; dx += 14) hit.push([unit.id, x + dx, y, 15, stack]);
  if (!moving && !map.data.moving) map.markers.push([unit.country, x - hw, y - hh, x + hw, y + hh]);
  busy.push([x, y, hw + 3, hh + 3]);
}

// After an arrival, wash a band of light over the real country silhouette.
// The stage clock stops with the world while a battle is shown, so the
// player sees the map change even if they watched the entire replay.
export function claimGlow(map, id, path, size, p) {
  const { ctx: g, v } = map;
  const cap = map.cap(id);
  const [x, y] = map.screen(cap.x, cap.y);
  const span = Math.max(92, Math.min(size * v.scale * 1.25, Math.max(v.w, v.h) * 1.1));
  if (x < -span || y < -span || x > v.w + span || y > v.h + span) return;
  const reach = span * (1 - (1 - p) ** 2);
  const alpha = Math.min(1, p * 8, (1 - p) * 2.1);
  const tint = g.createRadialGradient(x, y, Math.max(0, reach - 79), x, y, reach + 7);
  tint.addColorStop(0, '#ffcb3d00');
  tint.addColorStop(0.69, '#ffeb8f6b');
  tint.addColorStop(0.89, '#fff7ce99');
  tint.addColorStop(1, '#fff2bf00');
  g.save();
  g.globalAlpha = alpha;
  // A shallow tilt keeps the outline aligned to the projected terrain.
  if (v.tilt < 0.64 && size * v.scale > 22) {
    g.save();
    g.translate(v.w * 0.5, v.h * 0.5);
    g.scale(v.scale, v.scale * Math.cos(v.tilt));
    g.rotate(v.az);
    g.translate((map.shift || 0) - v.x, -v.y);
    g.clip(path, 'evenodd');
    g.translate(v.x - (map.shift || 0), v.y);
    g.rotate(-v.az);
    g.scale(1 / v.scale, 1 / (v.scale * Math.cos(v.tilt)));
    g.translate(-v.w * 0.5, -v.h * 0.5);
    g.fillStyle = tint;
    g.fillRect(x - reach - 8, y - reach - 8, reach * 2 + 16, reach * 2 + 16);
    g.restore();
  }
  g.lineWidth = 2;
  g.strokeStyle = '#fff4bc';
  g.beginPath();
  g.ellipse(x, y, reach * 0.48, reach * 0.48 * Math.cos(v.tilt), 0, 0, Math.PI * 2);
  g.stroke();
  const n = map.data.quality === 'low' ? 9 : 22;
  const drift = Math.min(140, Math.max(66, span * 0.47));
  for (let i = 0; i < n; i++) {
    const a = i * 2.399;
    const d = drift * (0.64 + 0.33 * Math.sin(i * 51)) * (1 - (1 - p) ** 3);
    const sparkle = 1.65 + 1.35 * Math.cos(i * 2.95 + p * 15);
    const sx = x + Math.cos(a) * d,
      sy = y + Math.sin(a) * d * 0.8 - 77 * p * (1 - p);
    g.fillStyle = i % 3 ? '#fff9d8' : '#ffcf61';
    g.fillRect(sx - sparkle * 1.45, sy - 0.85, sparkle * 2.9, 1.7);
    g.fillRect(sx - 0.85, sy - sparkle * 1.45, 1.7, sparkle * 2.9);
  }
  g.restore();
}
