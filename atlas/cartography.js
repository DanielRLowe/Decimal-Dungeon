// Schematic label baselines in the atlas projection. The two endpoints
// describe the continental sweep of the name, not political borders. The
// last value bows the type as a fraction of the label's screen width.
const baselines = {
  USA: [-122.8, 40.5, -77.6, 38, 0.023],
  CAN: [-133, 62, -67, 54, 0.07],
  MEX: [-109.2, 29.6, -100.9, 22.4, 0.01],
  CUB: [-84, 22.9, -74.6, 20, 0.06],
  GTM: [-91.7, 15.5, -89.3, 15.4, 0],
  HND: [-89, 14.7, -84, 15.4, 0.03],
  NIC: [-86.7, 13.9, -83.8, 12.2, -0.03],
  PAN: [-82.5, 8.25, -78, 8.4, 0.05],
  BRA: [-65, -6.2, -42, -14, 0.017],
  ARG: [-68.9, -45, -61, -25.6, 0.033],
  BOL: [-68, -15.8, -59.9, -18.1, 0.023],
  PER: [-78, -5, -71, -15, -0.04],
  COL: [-76.5, 7.65, -68.7, 3.6, 0.035],
  VEN: [-70, 8.1, -61.65, 7, 0.04],
  CHL: [-73, -43.4, -69.6, -19, 0.009],
  PRY: [-61, -21, -55.9, -25, 0.02],
  ECU: [-80, -1.6, -76, -1.7, 0.03],
  URY: [-57.8, -32.8, -54, -32.8, 0],
  RUS: [37, 58.5, 157, 63, 0.044],
  KAZ: [52, 48, 83.4, 49, 0.046],
  MNG: [90, 47.6, 117, 47.6, -0.04],
  CHN: [85.5, 37.6, 119.8, 35, -0.067],
  IND: [72.8, 26.4, 83.1, 19.2, -0.03],
  PAK: [64, 28, 75, 34.8, 0.012],
  AFG: [61.8, 32.3, 69.9, 35.7, 0.04],
  BGD: [88.9, 24.5, 91.9, 23.9, 0.04],
  THA: [98.8, 17, 104.1, 16, 0.034],
  VNM: [105.9, 20.7, 108, 11, -0.04],
  MMR: [94, 18, 97.65, 26, 0.014],
  JPN: [131, 33.1, 142.8, 42.6, -0.1],
  KOR: [126.7, 35, 129.2, 37.4, 0.03],
  PRK: [125, 39.3, 129.6, 41.5, 0],
  IDN: [100, -1, 129, -4, -0.041],
  PHL: [122, 16, 125, 7, 0.03],
  MYS: [110.8, 1.5, 117.8, 5.4, -0.08],
  AUS: [115, -25.7, 149, -26.9, 0.05],
  NZL: [167, -46, 177, -37.5, 0.031],
  PNG: [141.7, -5.4, 150.2, -7.2, 0.01],
  ISL: [-23.3, 65, -14.2, 64.9, 0.055],
  NOR: [5.9, 59.2, 18, 68.9, 0.1],
  SWE: [13.2, 57, 19.7, 66.7, -0.035],
  FIN: [23.5, 61, 27.7, 68, 0.009],
  GBR: [-4.65, 57.25, -0.92, 52.43, -0.042],
  IRL: [-9.8, 52.8, -7, 54.1, 0.02],
  FRA: [-2.46, 46.98, 5.87, 46.17, 0.025],
  ESP: [-7.17, 39.05, 0.24, 39.28, 0.014],
  PRT: [-8.4, 37.6, -7.9, 41.7, 0.008],
  DEU: [7.4, 50.75, 13.15, 51.13, 0.02],
  ITA: [9.03, 45.75, 16.17, 40.57, -0.045],
  CHE: [6.75, 46.71, 9.99, 46.91, 0.025],
  AUT: [10.3, 47.14, 16.48, 48, 0.04],
  POL: [15.1, 52.45, 23.49, 51.56, 0.039],
  CZE: [12.9, 50.1, 17.9, 49.38, 0.015],
  UKR: [23.6, 49.25, 39, 48.78, 0.04],
  BLR: [24.89, 53.25, 31.53, 53.45, 0.068],
  ROU: [21.68, 46.18, 28.47, 45.2, 0.027],
  BGR: [22.85, 42.8, 27.6, 42.79, 0.035],
  GRC: [20.8, 39.6, 23.66, 37.88, -0.02],
  TUR: [27.3, 39.1, 43.4, 39.12, 0.01],
  HUN: [16.9, 46.95, 21.9, 47.69, 0.03],
  IRN: [45.83, 34.78, 60.7, 29.32, -0.04],
  IRQ: [40.45, 34.67, 46.59, 31.07, 0.03],
  SAU: [37.87, 27.81, 52.37, 18.6, -0.026],
  YEM: [43.4, 14.7, 51.8, 17.1, 0.02],
  SYR: [36.6, 34.7, 41.3, 36.2, 0.04],
  MAR: [-11.8, 29.42, -2.8, 33.7, 0.037],
  DZA: [-6.46, 28.7, 8.18, 27.28, 0.009],
  EGY: [25.98, 26.65, 33.47, 26.5, 0.027],
  LBY: [10.9, 27.3, 23.97, 27.71, 0.032],
  SDN: [22.87, 15.71, 36, 15, 0.051],
  NER: [2.95, 14.59, 14.49, 19.27, -0.035],
  MLI: [-10.8, 13.68, 1.97, 19.3, -0.073],
  MRT: [-15, 18.77, -6.36, 21.11, 0.025],
  NGA: [3.58, 9.59, 13.45, 10.09, 0.02],
  ETH: [34.52, 10.65, 44.77, 7.8, 0.03],
  TCD: [16.87, 10.44, 19.24, 21.08, -0.03],
  COD: [13.1, -5.58, 29, -3.62, 0.052],
  TZA: [30.5, -5.91, 39.25, -7.46, 0.045],
  AGO: [12.82, -11.54, 21.85, -13, 0.032],
  ZAF: [18.75, -31.74, 30.1, -26.13, 0.029],
  NAM: [13.88, -19.88, 19.29, -26, 0.02],
  ZMB: [23.17, -14.47, 31.24, -13.71, -0.034],
  MDG: [44.54, -23.64, 49, -14.34, 0.06],
  MOZ: [33, -24, 38, -12, 0.04],
};

const paints = {
  USA: '#4c73a0',
  CAN: '#aa6168',
  MEX: '#52795f',
  BRA: '#407f68',
  ARG: '#849abb',
  CHL: '#b56953',
  COL: '#c1a453',
  VEN: '#af8364',
  CUB: '#b98e65',
  PER: '#a44c53',
  BOL: '#948364',
  GTM: '#7ca7bc',
  RUS: '#765d74',
  MNG: '#8d6654',
  CHN: '#cab45b',
  KAZ: '#7d9270',
  IND: '#bc7751',
  PAK: '#608371',
  FRA: '#4e79ae',
  ESP: '#c79c4f',
  DEU: '#777987',
  AUT: '#bd806f',
  CHE: '#a84b53',
  BEL: '#c7aa65',
  NLD: '#c57a48',
  GBR: '#9f505e',
  IRL: '#6c925d',
  POL: '#bb748a',
  PRT: '#648c81',
  ITA: '#66895f',
  CZE: '#988b65',
  SWE: '#5379a1',
  FIN: '#98b6c6',
  NOR: '#a66c69',
  UKR: '#b9a259',
  BLR: '#788755',
  JPN: '#c1887c',
  KOR: '#8e9fbb',
  PRK: '#a96481',
  AUS: '#97885a',
  NZL: '#8399bf',
  DZA: '#63846c',
  MAR: '#a95d52',
  SAU: '#4f7864',
  EGY: '#c09750',
  IRN: '#987d63',
  TUR: '#af5759',
  COD: '#697ba1',
  ZAF: '#957187',
  TZA: '#7f9457',
  SDN: '#926663',
  NGA: '#46826d',
  ETH: '#9a784c',
  IDN: '#a85b52',
};
const palette = [
  '#7c946a',
  '#b47c58',
  '#577398',
  '#97729a',
  '#b67563',
  '#8d9e97',
  '#46877f',
  '#bfa466',
  '#6e739b',
  '#ba875b',
  '#759579',
  '#ac6666',
  '#6491a2',
  '#a7a372',
];

export function politicalColor(n) {
  return n.custom ? n.color : paints[n.code] || palette[n.tint % palette.length];
}
const project = (lon, lat) => [((lon + 180) * 1000) / 360, ((85 - lat) * 540) / 152];
const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
const centers = new Map();

function baseline(n, shape) {
  if (centers.has(n)) return centers.get(n);
  const guide = baselines[n.code];
  let points;
  if (guide) {
    const [a, b, c, d, k] = guide;
    points = [project(a, b), project(c, d), k];
  } else {
    const half = Math.min((shape.r - shape.l) * 0.43, shape.size * 0.7);
    points = [[n.x - half, n.y], [n.x + half, n.y], 0.023];
  }
  centers.set(n, points);
  return points;
}

// Measure once per name, then draw each glyph tangent to the arc. Accurate
// collision boxes keep the ends of a diagonal label off capital markers.
const metrics = new Map();
function measure(g, text) {
  if (!metrics.has(text)) {
    g.font = '850 100px Manrope, system-ui';
    const glyphs = Array.from(text, (ch) => ({ ch, em: g.measureText(ch).width / 100 }));
    const total = glyphs.reduce((a, b) => a + b.em, 0);
    metrics.set(text, { glyphs, total });
  }
  return metrics.get(text);
}
export function clearTypeCache() {
  metrics.clear();
}

export function countryLabels(map, ordered, shapes, busy, avoid, g = map.ctx, domains = null) {
  const { v } = map;
  const { w, h, scale: k } = v;
  const { selected, s, layer, bordersOnly } = map.data;
  const political = layer === 'Political';
  const close = k > 10;
  const activeText = political || layer === 'Terrain';
  const focused = layer === 'Defense' || layer === 'Buildings';

  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const boxes = [];
  for (const n of ordered) {
    const id = n.id;
    const shape = shapes[id];
    const domain = domains?.get(id);
    if (domain && id !== (domain.members.has(selected) ? selected : domain.main)) continue;
    const size = (domain?.size ?? shape.size) * k;
    const focus = id === selected;
    if (size < (activeText ? 19 : 30) && !focus) continue;
    // On a short approach the ribbon and the destination flag have
    // priority. The order tray already names the destination.
    if (size < 208 && (id === map.data.target || map.contested.has(id))) continue;
    const [p1, p2, bow] = domain?.guide ?? baseline(n, shape);
    let a = map.screen(...p1, 0),
      b = map.screen(...p2, 0);
    if (
      Math.max(a[0], b[0]) < -40 ||
      Math.min(a[0], b[0]) > w + 40 ||
      Math.max(a[1], b[1]) < -40 ||
      Math.min(a[1], b[1]) > h + 40
    )
      continue;
    if (b[0] < a[0]) [a, b] = [b, a];
    let [cx, cy] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    cy -= 0.5 * map.height(n.x, n.y) * Math.sin(v.tilt) * k;
    const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (Math.abs(cx - w / 2) > w * 0.62 || Math.abs(cy - h / 2) > h * 0.65) continue;
    let angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const title = (domain ? s.factions[domain.owner].name : map.name(id)).toLocaleUpperCase('en-US');
    const short = { COD: 'DR CONGO', CAF: 'C.A.R.', GBR: 'U.K.' };
    const name = !domain && k < 3.6 && short[n.code] && !s?.countries[id].name ? short[n.code] : title;
    if (!name.length) continue;
    const { glyphs, total } = measure(g, name);
    const min = k < 2 ? 9.5 : 10.8;
    const limit = domain ? 46 : focused ? 16 : political ? (k < 2.4 ? 40 : close ? 35 : 38) : 27;
    let stretch = activeText ? 0.869 : 0.93;
    const maxSpan = Math.min(span * (k < 2 ? 1 : 0.95), w * 0.59, Math.max(53, size * 2.36));
    let font = Math.min(limit, maxSpan / (total * stretch + 0.084 * (glyphs.length - 1)), size * 0.176 + 6.8);
    if (font < min && !focus) {
      if (font < min * 0.72 || size < 23) continue;
      stretch = 0.765;
      font = min;
    }
    if (focus && (font < min || span < 46) && !domain) {
      angle = 0;
      stretch = 0.895;
      font = 13;
    }
    font = clamp(font, focus && !domain ? 13 : min, limit);
    if (Math.abs(angle) > 0.95 && Math.abs(angle) < 1.56 && !baselines[n.code]) angle = 0;
    const gap = clamp(
      (maxSpan - total * font * stretch) / Math.max(1, glyphs.length - 1),
      0.054 * font,
      Math.min(19, 0.419 * font),
    );
    const width = total * font * stretch + gap * (glyphs.length - 1);
    if (width > Math.max(92, size * 1.9) && !focus) continue;
    const bend = Math.abs(angle) > 1.4 ? 0 : bow * width;
    const c = Math.cos(angle),
      sine = Math.sin(angle);
    if (focus && width < 87 && k < 5 && !domain) cy += 16;
    if (
      (cx + (Math.abs(c) * width) / 2 < width * 0.24 || cx - (Math.abs(c) * width) / 2 > w - width * 0.24) &&
      !focus
    )
      continue;
    const point = (along, off) => {
      const sag = 4 * bend * (along / width) ** 2 + off;
      return [cx + along * c - sag * sine, cy + along * sine + sag * c];
    };
    const halfH = font * 0.476 + 1.9;
    const step = width / Math.max(2, Math.ceil(width / Math.max(font * 1.4, 16)));
    let offset = null;
    // Try a wider set of placements on small selected countries. On
    // diagonal baselines project both dimensions of the flag into the
    // label's own axes. A marker near the last letter can otherwise cut
    // right through it even though its center is beyond the end.
    const slots = focus ? [0, 0.48, -0.48, 0.95, -0.95, 1.45, -1.45, 1.92, -1.92] : [0, 0.36, -0.36];
    const ac = Math.abs(c),
      as = Math.abs(sine);
    for (const move of slots) {
      const off = move * (font + 5);
      const conflict = (x, y, r, d) => {
        const dx = x - cx,
          dy = y - cy;
        const along = dx * c + dy * sine;
        if (Math.abs(along) > width * 0.5 + ac * r + as * d) return false;
        const sag = 4 * bend * clamp(along / width, -0.5, 0.5) ** 2;
        return Math.abs(-dx * sine + dy * c - sag - off) < halfH + as * r + ac * d;
      };
      if (avoid.some((t) => conflict(...t)) || boxes.some((t) => conflict(...t))) continue;
      offset = off;
      break;
    }
    // When the capital fills a microstate, its flag, capital and the
    // open country panel identify it more clearly than overlapping text.
    if (offset === null) continue;
    g.font = '850 ' + font + 'px Manrope, system-ui';
    g.globalAlpha = focus ? 0.94 : focused ? 0.82 : clamp(0.88 - (k - 8) * 0.014, 0.74, 0.91);
    g.lineWidth = clamp(font * 0.113, 1.85, 3.98);
    const ink = focus ? '#261c1a' : '#111220',
      paper = focus ? '#ffe5aa' : domain ? '#fff7e7' : '#fbf2e7d3';
    g.fillStyle = ink;
    g.strokeStyle = paper;
    let cursor = -width / 2;
    for (const { ch, em } of glyphs) {
      const length = em * font * stretch;
      const u = cursor + length * 0.5;
      if (ch !== ' ') {
        const [x, y] = point(u, offset);
        g.save();
        g.translate(x, y);
        g.rotate(angle + Math.atan((8 * bend * u) / (width * width)));
        g.scale(stretch, 1);
        g.strokeText(ch, 0, font * 0.03);
        g.fillText(ch, 0, font * 0.03);
        g.restore();
      }
      cursor += length + gap;
    }
    for (let t = -width / 2 + step / 2; t < width / 2; t += step)
      boxes.push([...point(t, offset), step * 0.57, halfH]);
  }
  g.restore();
  busy.push(...boxes);
}
