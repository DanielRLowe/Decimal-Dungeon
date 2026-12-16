// Place records reference the existing political atlas. They never create new
// ownership IDs or change the strategy graph.
const countries = new Map(DungeonCampaign.NATIONS.map((n) => [n.code, n]));
export const clean = (t) =>
  t
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
const pathCache = new Map();
export const regionPath = (region) => {
  if (!pathCache.has(region)) pathCache.set(region, new Path2D(region.path));
  return pathCache.get(region);
};
export const places = [];
const byCountry = new Map();
for (const [kind, data] of [
  ['city', AtlasRegions.cities],
  ['region', AtlasRegions.regions],
]) {
  for (const a of data) {
    const country = countries.get(a.code);
    if (!country) continue;
    const p = {
      ...a,
      kind,
      id: places.length,
      country: country.id,
      key: clean(a.name),
      label: a.region ? a.region + ' · ' + country.name : country.name,
      keyLong: clean(a.name + (a.region || '') + country.name),
    };
    places.push(p);
    if (!byCountry.has(country.id)) byCountry.set(country.id, { regions: [], cities: [] });
    byCountry.get(country.id)[kind === 'city' ? 'cities' : 'regions'].push(p);
  }
}
export const knox = places.find((p) => p.name === 'Knoxville' && (p.originalCode || p.code) === 'USA');
export const placesIn = (id) => byCountry.get(id) ?? { cities: [], regions: [] };
export function regionFor(p) {
  if (!p || p.kind === 'region') return p;
  return placesIn(p.country).regions.find((r) => r.name === p.region);
}
export function placeMatches(q) {
  if (!q) return [];
  const matches = [];
  for (const p of places) if (p.key.includes(q) || p.keyLong.startsWith(q)) matches.push(p);
  return matches
    .sort(
      (a, b) =>
        Number(b.key === q) - Number(a.key === q) ||
        Number(b.key.startsWith(q)) - Number(a.key.startsWith(q)) ||
        (a.rank ?? 3) - (b.rank ?? 3),
    )
    .slice(0, 40);
}
export function paintPlaces(g, visible, paths, rect, k, data) {
  if (data.bordersOnly) return [];
  const atlas = data.layer === 'Regions';
  const [x, y, w, h] = rect;
  const candidates = [];
  if (k < 6 && !atlas) return candidates;
  const selected = regionFor(data.spot);
  for (const n of visible) {
    const { cities, regions } = placesIn(n.id);
    const focus = n.id === data.selected;
    if (!atlas && !focus && k < 16) continue;
    if (k < 4 && !focus) continue;
    g.save();
    g.clip(paths[n.id], 'evenodd');
    g.lineWidth = (atlas ? 1.3 : 0.85) / k;
    g.lineJoin = 'round';
    g.strokeStyle = atlas ? '#14293d9e' : '#1a314065';
    g.setLineDash([3 / k, 1.5 / k]);
    for (const p of regions) {
      if (k >= 7 || atlas) {
        const outline = regionPath(p);
        if (atlas) {
          g.fillStyle = ['#fff8d425', '#2d596f18', '#5f917229', '#f5c49323', '#253b4a21'][p.id % 5];
          g.fill(outline, 'evenodd');
        }
        g.stroke(outline);
      }
    }
    if (selected?.country === n.id) {
      g.setLineDash([]);
      g.fillStyle = '#ffdd8d48';
      g.strokeStyle = '#fff0a8';
      g.lineWidth = 2.7 / k;
      g.fill(regionPath(selected), 'evenodd');
      g.stroke(regionPath(selected));
    }
    g.restore();
    for (const p of [...regions, ...cities]) {
      if (p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h) candidates.push(p);
    }
  }
  // Draw major towns first when the map is crowded.
  return candidates.sort((a, b) => priority(a) - priority(b));
  function priority(p) {
    if (p === data.spot) return -10;
    if (p === knox) return -8;
    if (p === selected) return -6;
    return (p.rank ?? (atlas ? 2 : 4)) + (p.country === data.selected ? 0 : 2);
  }
}
export function paintNames(map, draw, fits, busy) {
  const { layer, spot } = map.data;
  const { w, h, scale: k } = map.v;
  const atlas = layer === 'Regions',
    g = map.ctx;
  map.pins = [];
  if (map.data.bordersOnly) return;
  for (const p of map.localPlaces || []) {
    const active = p === spot,
      area = p.kind === 'region',
      featured = p === knox;
    if (!active && !featured) {
      if (area && k < (atlas ? 5 : 22)) continue;
      if (!area && (p.rank > Math.floor(k / (atlas ? 2.8 : 6.5)) || (!atlas && k < 13))) continue;
      if (!area && p.name === map.cap(p.country).name && (k < 30 || map.capLabels?.has(p.country))) continue;
    }
    const [x, y] = map.screen(p.x, p.y);
    if (x < 0 || x > w || y < 0 || y > h) continue;
    const text = area ? p.name.toUpperCase() : p.name;
    const size = active ? 15 : featured ? 14 : area ? 12 : 11.5;
    const font = (area ? '750 ' : '700 ') + size + 'px Manrope, system-ui';
    g.font = font;
    const half = g.measureText(text).width / 2 + 6;
    let dy = area ? 0 : -13;
    if (!fits(x, y + dy, half, 10)) {
      if (!area && fits(x, y + 17, half, 10)) dy = 17;
      else if (!active) continue;
    }
    if (!area) {
      g.beginPath();
      g.arc(x, y, active || featured ? 5 : 3.1, 0, Math.PI * 2);
      g.fillStyle = active || featured ? '#ffce63' : '#fff5d8';
      g.fill();
      g.lineWidth = 1.6;
      g.strokeStyle = '#172534';
      g.stroke();
    }
    draw(
      text,
      x,
      y + dy + 4,
      font,
      active || featured ? '#ffe194' : area ? '#f5efda' : '#f9ffff',
      area ? '#132c3ca9' : '#152639e6',
      area ? 3 : 3.3,
    );
    busy.push([x, y + dy, half, 11]);
    map.pins.push([p, x - half, Math.min(y - 5, y + dy - 10), x + half, Math.max(y + 6, y + dy + 10)]);
  }
}
