import { Table } from './scene.js';
const { NATIONS: lands, landPath } = DungeonCampaign,
  S = AtlasStrategy,
  C = DungeonCapitals;
import waterways from './rivers.txt';
const rivers = new Path2D(waterways);
const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
const colors = [
  '#87ad8b',
  '#cba46c',
  '#7dacca',
  '#b695ae',
  '#d19676',
  '#95b497',
  '#7bbdb5',
  '#c9bd8c',
  '#9ba2c9',
  '#dfb882',
  '#91b49c',
  '#b9908a',
  '#9abfcc',
];
const countryColors = {
  FRA: '#5997cb',
  ESP: '#dfad59',
  ITA: '#76aa81',
  DEU: '#b17c79',
  GBR: '#c8818a',
  POL: '#be98b7',
  CHE: '#bf7864',
  BEL: '#beab7c',
  PRT: '#78aba1',
  IRL: '#92be75',
  AUT: '#c9ac80',
  USA: '#709bce',
  CAN: '#c67969',
  MEX: '#88b787',
  RUS: '#98aba4',
};
const waters = [
  ['NORTH ATLANTIC', 386, 130],
  ['NORTH SEA', 507, 101],
  ['BAY OF BISCAY', 484, 139],
  ['MEDITERRANEAN SEA', 530, 175],
  ['BLACK SEA', 596, 149],
  ['BALTIC SEA', 553, 101],
  ['INDIAN OCEAN', 708, 371],
  ['GULF OF MEXICO', 248, 213],
  ['PACIFIC OCEAN', 117, 228],
  ['PACIFIC OCEAN', 941, 293],
  ['SOUTH ATLANTIC', 451, 387],
  ['ARABIAN SEA', 680, 249],
];
const lakes = new Path2D(C.lakePath),
  other = new Path2D(landPath);
const paths = lands.map((n) => new Path2D(n.path));
const shapes = lands.map((n) => {
  const coords = n.path.match(/[0-9.]+,[0-9.]+/g);
  let l = 1000,
    r = 0,
    t = 540,
    b = 0;
  for (const pair of coords) {
    const [x, y] = pair.split(',').map(Number);
    l = Math.min(l, x);
    r = Math.max(r, x);
    t = Math.min(t, y);
    b = Math.max(b, y);
  }
  const size = n.path.split('M').reduce((best, ring) => {
    const points = ring.match(/[0-9.]+,[0-9.]+/g)?.map((p) => p.split(',').map(Number));
    if (!points) return best;
    let area = 0,
      prev = points.at(-1);
    for (const p of points) {
      area += p[0] * prev[1] - prev[0] * p[1];
      prev = p;
    }
    return Math.max(best, Math.sqrt(Math.abs(area) / 2));
  }, 0);
  return { l, r, t, b, size };
});
const order = lands.slice().sort((a, b) => shapes[b.id].size - shapes[a.id].size);
const rand = (i) => Math.abs((Math.sin(i * 71.02) * 14124.375) % 1);
const img = (src) => Object.assign(new Image(), { src });
const flags = lands.map((n) => img(AtlasArt.flags[n.iso2]));
const earth = img(AtlasArt.earth),
  heights = img(AtlasArt.heights);
const canvas = () => document.createElement('canvas');
const hit = canvas().getContext('2d');
const off = (x, y, w, h, p = 48) => x < -p || x > w + p || y < -p || y > h + p;
const sea = '#102f43';

export class AtlasMap {
  constructor(host, mini, handlers) {
    this.host = host;
    this.mini = mini;
    this.handlers = handlers;
    this.base = host.querySelector('#surface');
    this.top = host.querySelector('#details');
    this.paint = canvas();
    this.ctx = this.top.getContext('2d');
    this.flat = host.querySelector('#flat').getContext('2d');
    this.v = { x: 500, y: 130, az: 0, tilt: 0.57, scale: 11, lift: 0 };
    this.sheet = img('atlas-ui/pieces.png');
    this.markers = [];
    this.setupControls();
    this.resize();
    this.ready = this.setup();
  }
  async setup() {
    await Promise.all([earth.decode(), heights.decode()]);
    const c = canvas();
    c.width = 2160;
    c.height = 1080;
    const g = c.getContext('2d');
    g.drawImage(heights, 0, 0);
    this.elevation = g.getImageData(0, 30, 2160, 912).data;
    const heightCrop = canvas();
    heightCrop.width = 2160;
    heightCrop.height = 912;
    heightCrop.getContext('2d').drawImage(heights, 0, -30);
    try {
      this.table = new Table(this.base, earth, heightCrop, this.paint);
      this.base.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.fallback();
      });
    } catch (e) {
      console.warn('Switching to flat map', e);
      this.fallback();
    }
    this.resize();
    this.loaded = true;
  }
  fallback() {
    this.table = null;
    this.base.hidden = true;
    this.flat.canvas.hidden = false;
    this.v.tilt = 0;
    this.v.az = 0;
    this.dirty = true;
    this.handlers.fallback();
  }
  resize() {
    const { width: w, height: h } = this.host.getBoundingClientRect();
    const q = this.data?.quality || 'balanced',
      dpr = Math.min(devicePixelRatio, q === 'high' ? 2 : q === 'low' ? 1 : 1.4);
    Object.assign(this.v, { w, h, dpr });
    this.min = Math.min(w / 1000, h / 540) * 0.93;
    this.v.scale = clamp(this.v.scale, this.min, 80);
    for (const c of [this.top, this.flat.canvas]) {
      c.width = w * dpr;
      c.height = h * dpr;
      c.getContext('2d').scale(dpr, dpr);
    }
    this.table?.resize(w, h, dpr, q);
    this.dirty = true;
  }
  update(data) {
    const old = this.data;
    this.data = data;
    if (old?.quality !== data.quality) this.resize();
    const key = [
      data.layer,
      data.selected,
      data.route.join(),
      data.front.join(),
      data.s?.owners.join(),
      data.s?.factions[0].color,
      JSON.stringify(data.s?.pacts),
      data.s?.countries.map((c) => c.built.length + JSON.stringify(c.site)).join(''),
    ].join('|');
    if (key !== this.key) {
      this.dirty = true;
      this.key = key;
    }
  }
  cap(id) {
    return this.data.s ? S.capital(this.data.s, id) : C.get(id);
  }
  name(id) {
    return this.data.s ? S.name(this.data.s, id) : lands[id].name;
  }
  color(n) {
    const { s, layer } = this.data,
      f = s?.factions[s.owners[n.id]];
    if (s && layer === 'Economy')
      return ['#a2a789', '#78baa4', '#5ba28f', '#409988', '#2b8080', '#267877', '#1e6977'][
        s.countries[n.id].built.length
      ];
    if (s && layer === 'Diplomacy')
      return (
        { trade: '#dcb570', peace: '#7eb8da', alliance: '#52c8a0' }[S.relation(s, n.id)] ||
        (!f ? '#9ba5a0' : f.id === 0 ? f.color : '#c17970')
      );
    return f?.color || countryColors[n.code] || colors[n.tint % colors.length];
  }
  height(x, y) {
    if (!this.elevation || !this.table || off(x, y, 1000, 540, 0)) return 0;
    const i = x * 2.16 - 0.5,
      j = (y * 912) / 540 - 0.5,
      l = Math.floor(i),
      t = Math.floor(j);
    const p = (t * 2160 + l) * 4,
      a = i - l,
      b = j - t,
      d = this.elevation;
    return (
      (this.v.lift *
        ((d[p] * (1 - a) + d[p + 4] * a) * (1 - b) + (d[p + 8640] * (1 - a) + d[p + 8644] * a) * b)) /
        255 || 0
    );
  }
  screen(x, y, z = this.height(x, y)) {
    const v = this.v,
      c = Math.cos(v.az),
      s = Math.sin(v.az);
    return [
      v.w / 2 + ((x - v.x) * c - (y - v.y) * s) * v.scale,
      v.h / 2 + (((x - v.x) * s + (y - v.y) * c) * Math.cos(v.tilt) - z * Math.sin(v.tilt)) * v.scale,
    ];
  }
  world(a, b, terrain = true) {
    const v = this.v,
      c = Math.cos(v.az),
      s = Math.sin(v.az),
      u = (a - v.w / 2) / v.scale;
    let h = 0,
      x,
      y;
    for (let i = 0; i < (terrain ? 3 : 1); i++) {
      const d = ((b - v.h / 2) / v.scale + h * Math.sin(v.tilt)) / Math.cos(v.tilt);
      x = v.x + c * u + s * d;
      y = v.y - s * u + c * d;
      h = this.height(x, y);
    }
    return [x, y];
  }
  locate(a, b) {
    const [x, y] = this.world(a, b);
    if (!this.data.placing) {
      const m = this.markers.find(([i, l, t, r, d]) => a >= l && a <= r && b >= t && b <= d);
      if (m) return m[0];
    }
    if (hit.isPointInPath(lakes, x, y, 'evenodd')) return -1;
    return shapes.findIndex(
      ({ l, t, r, b }, i) =>
        x >= l && x <= r && y >= t && y <= b && hit.isPointInPath(paths[i], x, y, 'evenodd'),
    );
  }
  focus(id, zoom = 'normal') {
    const n = lands[id],
      v = this.v;
    const close = zoom === 'city',
      size = shapes[id].size;
    const scale = close
      ? Math.max(34, v.scale)
      : zoom === 'start'
        ? clamp(v.h / 65, 7, 13)
        : zoom === 'same'
          ? v.scale
          : clamp(v.h / (size * 2.4), 3, 20);
    const center = close ? this.cap(id) : n;
    this.center(center.x, center.y, scale);
  }
  center(x, y, scale = this.v.scale) {
    const v = this.v;
    const offset = this.handlers.offset() / scale;
    v.scale = scale;
    v.x = x - offset * Math.cos(v.az);
    v.y = y + offset * Math.sin(v.az);
    this.limit();
  }
  limit() {
    const v = this.v;
    v.x = clamp(v.x, 0, 1000);
    v.y = clamp(v.y, 0, 540);
    this.changed = true;
  }
  zoom(f, x = this.v.w / 2, y = this.v.h / 2) {
    const a = this.world(x, y, false);
    this.v.scale = clamp(this.v.scale * f, this.min, 80);
    const b = this.world(x, y, false);
    this.v.x += a[0] - b[0];
    this.v.y += a[1] - b[1];
    this.limit();
  }
  control(k) {
    const v = this.v;
    if (k === 'plus') this.zoom(1.4);
    if (k === 'minus') this.zoom(1 / 1.4);
    if (k === 'world') Object.assign(v, { x: 500, y: 270, scale: this.min, az: 0, tilt: 0 });
    if (k === 'north') v.az = 0;
    if (this.table) {
      if (k === 'left') v.az += Math.PI / 8;
      if (k === 'right') v.az -= Math.PI / 8;
      if (k === 'tilt') v.tilt = v.tilt < 0.2 ? 0.57 : v.tilt < 0.8 ? 0.99 : 0;
    }
    this.limit();
  }
  setupControls() {
    const el = this.top,
      v = this.v;
    const pos = (e) => {
      const r = el.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    let drag = null,
      gestureScale = 1;
    // Safari sends trackpad pinch as a WebKit gesture instead of ctrl-wheel.
    el.addEventListener(
      'gesturestart',
      (e) => {
        e.preventDefault();
        gestureScale = 1;
      },
      { passive: false },
    );
    el.addEventListener(
      'gesturechange',
      (e) => {
        e.preventDefault();
        if (e.scale > 0) {
          this.zoom(e.scale / gestureScale, ...pos(e));
          gestureScale = e.scale;
        }
      },
      { passive: false },
    );
    el.onwheel = (e) => {
      e.preventDefault();
      this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0025)), ...pos(e));
    };
    el.oncontextmenu = (e) => e.preventDefault();
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      drag = { start: pos(e), prev: pos(e), rotate: e.button === 2 || e.shiftKey, moved: false };
      el.style.cursor = 'grabbing';
    };
    el.onpointermove = (e) => {
      const [x, y] = pos(e);
      if (!drag) {
        const id = this.locate(x, y);
        el.style.cursor = id >= 0 ? 'pointer' : 'grab';
        this.handlers.hover(id, x, y);
        return;
      }
      this.handlers.hover(-1);
      if (Math.hypot(x - drag.start[0], y - drag.start[1]) < 4 && !drag.moved) return;
      drag.moved = true;
      if (drag.rotate && this.table) {
        v.az += (x - drag.prev[0]) * 0.008;
        v.tilt = clamp(v.tilt - (y - drag.prev[1]) * 0.005, 0, 1.06);
      } else {
        const a = this.world(...drag.prev, false),
          b = this.world(x, y, false);
        v.x += a[0] - b[0];
        v.y += a[1] - b[1];
      }
      drag.prev = [x, y];
      this.limit();
    };
    el.onpointerup = (e) => {
      const xy = pos(e);
      if (drag && !drag.moved && !drag.rotate) {
        const marker = this.groups?.find(([unit, a, b, r]) => Math.hypot(a - xy[0], b - xy[1]) < r);
        if (!marker || !this.handlers.unit(marker[0]))
          this.handlers.select(this.locate(...xy), ...this.world(...xy));
      }
      drag = null;
      el.style.cursor = 'grab';
    };
    el.onpointercancel = () => {
      drag = null;
    };
    el.onpointerleave = () => this.handlers.hover(-1);
    el.ondblclick = (e) => this.zoom(1.7, ...pos(e));
    this.mini.onclick = (e) => {
      const r = this.mini.getBoundingClientRect();
      this.center((1000 * (e.clientX - r.left)) / r.width, (540 * (e.clientY - r.top)) / r.height);
    };
    new ResizeObserver(() => this.resize()).observe(this.host);
  }
  repaint(now) {
    const { w, h, scale } = this.v;
    const corners = [
      [0, 0],
      [w, 0],
      [0, h],
      [w, h],
    ].map((p) => this.world(...p, false));
    const xs = corners.map((p) => p[0]),
      ys = corners.map((p) => p[1]);
    const minX = Math.min(...xs),
      maxX = Math.max(...xs),
      minY = Math.min(...ys),
      maxY = Math.max(...ys);
    const last = this.rect;
    if (
      !this.dirty &&
      last &&
      Math.abs(Math.log(scale / this.painted)) < 0.27 &&
      Math.max(minX, 0) >= last[0] - 1 &&
      Math.min(maxX, 1000) <= last[0] + last[2] + 1 &&
      Math.max(minY, 0) >= last[1] - 1 &&
      Math.min(maxY, 540) <= last[1] + last[3] + 1
    )
      return;
    const pad = 0.17,
      dx = (maxX - minX) * pad,
      dy = (maxY - minY) * pad;
    const x = clamp(minX - dx, 0, 999),
      y = clamp(minY - dy, 0, 539),
      rw = clamp(maxX + dx, 1, 1000) - x,
      rh = clamp(maxY + dy, 1, 540) - y;
    this.rect = [x, y, rw, rh];
    this.painted = scale;
    this.dirty = false;
    const { s, layer, selected, route, front, quality } = this.data;
    const max = quality === 'high' ? 4096 : quality === 'low' ? 1280 : 2560;
    const res = Math.min(max / Math.max(rw, rh), scale * 1.7);
    const p = this.paint;
    p.width = Math.ceil(rw * res);
    p.height = Math.ceil(rh * res);
    const g = p.getContext('2d');
    g.setTransform(p.width / rw, 0, 0, p.height / rh, (-x * p.width) / rw, (-y * p.height) / rh);
    g.fillStyle = '#879786';
    g.fill(other, 'evenodd');
    const visible = lands.filter((n) => {
      let a = shapes[n.id];
      return a.r >= x && a.l <= x + rw && a.b >= y && a.t <= y + rh;
    });
    this.visible = visible;
    for (const n of visible) {
      const path = paths[n.id];
      g.fillStyle = this.color(n);
      g.fill(path, 'evenodd');
      g.lineWidth = 1.35 / scale;
      g.strokeStyle = '#182a36';
      g.stroke(path);
    }
    g.lineJoin = 'round';
    g.globalCompositeOperation = 'source-atop';
    if (scale > 3) {
      g.lineWidth = (scale >= 12 ? 1.8 : 1.05) / scale;
      g.strokeStyle = '#326583a5';
      g.stroke(rivers);
    }
    // Draw illustrative land connections between nearby capitals. Flying and
    // island connections are separate from these roads.
    if (scale > 5) {
      for (const n of visible) {
        const cap = this.cap(n.id);
        for (const id of n.neighbors) {
          if (id < n.id || n.seaNeighbors.includes(id)) continue;
          const b = this.cap(id),
            l = Math.hypot(cap.x - b.x, cap.y - b.y);
          if (
            l > 57 ||
            l < 3 ||
            (!hit.isPointInPath(paths[n.id], (cap.x * 2 + b.x) / 3, (cap.y * 2 + b.y) / 3, 'evenodd') && l > 26)
          )
            continue;
          g.beginPath();
          g.moveTo(cap.x, cap.y);
          g.bezierCurveTo(
            (cap.x * 2 + b.x) / 3 + 1,
            (cap.y * 2 + b.y) / 3 - 1,
            (cap.x + b.x * 2) / 3 - 1,
            (cap.y + b.y * 2) / 3 + 1,
            b.x,
            b.y,
          );
          const railway =
            s &&
            s.owners[id] === 0 &&
            s.owners[n.id] === 0 &&
            [id, n.id].some((i) => s.countries[i].built.includes('rail'));
          g.lineWidth = (railway ? 3.4 : 1.9) / scale;
          g.strokeStyle = railway ? '#192734' : '#4c463a74';
          g.stroke();
          if (railway) g.setLineDash([4 / scale, 4 / scale]);
          g.lineWidth = (railway ? 2 : 1) / scale;
          g.strokeStyle = railway ? '#eed393' : '#ffedb983';
          g.stroke();
          g.setLineDash([]);
        }
      }
    }
    g.globalCompositeOperation = 'source-over';
    for (const n of visible) {
      const id = n.id,
        active = id === selected,
        planned = route.includes(id),
        next = front.includes(id);
      if (active || planned || next) {
        g.lineWidth = (active ? 5 : 3) / scale;
        g.strokeStyle = '#38200699';
        g.stroke(paths[id]);
        g.lineWidth = (active ? 3.2 : 1.8) / scale;
        g.strokeStyle = planned ? '#73ffda' : active ? '#ffdf7c' : '#f8e6ab';
        g.stroke(paths[id]);
        if (active || planned) {
          g.fillStyle = planned ? '#65f3d35c' : '#ffeb912a';
          g.fill(paths[id], 'evenodd');
        }
      }
    }
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = 'black';
    g.fill(lakes, 'evenodd');
    this.table?.paint(this.rect, layer === 'Terrain');
    this.groves = [];
    if (scale >= 5 && quality !== 'low') {
      for (const n of visible) {
        const id = n.id,
          cap = this.cap(id);
        for (let i = 0; i < (quality === 'high' ? 60 : 32); i++) {
          const a = rand(id * 51 + i) * Math.PI * 2,
            r = 3 + rand(id * 68 + i) * 15;
          const u = cap.x + Math.cos(a) * r,
            b = cap.y + Math.sin(a) * r;
          if (u >= x && u < x + rw && b >= y && b < y + rh && hit.isPointInPath(paths[id], u, b, 'evenodd'))
            this.groves.push([u, b, a]);
        }
      }
    }
    const m = this.mini.getContext('2d', { willReadFrequently: true });
    m.setTransform(0.32, 0, 0, 0.32, 0, 0);
    m.fillStyle = '#0a2031';
    m.fillRect(0, 0, 1000, 540);
    for (const n of lands) {
      m.fillStyle = s && s.owners[n.id] >= 0 ? this.color(n) : '#709095';
      m.fill(paths[n.id], 'evenodd');
    }
    this.miniBase = m.getImageData(0, 0, 320, 173);
  }
  miniView() {
    const m = this.mini.getContext('2d', { willReadFrequently: true }),
      { w, h } = this.v;
    m.putImageData(this.miniBase, 0, 0);
    m.strokeStyle = '#ffe19d';
    m.lineWidth = 6;
    m.beginPath();
    for (const point of [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ])
      m.lineTo(...this.world(...point, false));
    m.closePath();
    m.stroke();
  }
  drawFlat() {
    const { scale, w, h, x, y } = this.v,
      g = this.flat;
    g.fillStyle = sea;
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(w / 2 - x * scale, h / 2 - y * scale);
    g.scale(scale, scale);
    if (this.data.layer === 'Terrain') g.drawImage(earth, 0, 0, 1000, 540);
    g.globalAlpha = this.data.layer === 'Terrain' ? 0.27 : 1;
    g.drawImage(this.paint, ...this.rect);
    g.restore();
  }
  piece(model, x, y, px, rotation, team, phase = 0, fly = 0) {
    const v = this.v,
      size = px / v.scale,
      z = this.height(x, y);
    const [a, b] = this.screen(x, y, z);
    if (off(a, b, v.w, v.h, px * 2)) return;
    if (this.table?.models) {
      this.table.add('shadow', x + size * 0.09, z + 0.6 / v.scale, y + size * 0.04, size, rotation);
      this.table.add(model, x, z + (0.65 + fly) / v.scale, y, size, rotation, team, phase);
    } else if (this.sheet.complete && this.sheet.naturalWidth) {
      const i =
          'soldier tank jet ship helicopter truck city industry rail airport port university tree rock flag landmark'
            .split(' ')
            .indexOf(model),
        w = this.sheet.naturalWidth / 4;
      this.ctx.drawImage(
        this.sheet,
        (i % 4) * w,
        Math.floor(i / 4) * w,
        w,
        w,
        a - px / 2,
        b - px * 0.73 - fly,
        px,
        px,
      );
    }
  }
  route(start, end, color, t, number) {
    const g = this.ctx,
      p = this.screen(start.x, start.y),
      q = this.screen(end.x, end.y);
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const mx = (p[0] + q[0]) / 2,
      my = (p[1] + q[1]) / 2 - Math.min(len * 0.18, 90);
    g.save();
    g.beginPath();
    g.moveTo(...p);
    g.quadraticCurveTo(mx, my, ...q);
    g.setLineDash([6, 5]);
    g.lineDashOffset = -t * 12;
    g.strokeStyle = color;
    g.lineWidth = number ? 3 : 1.6;
    g.shadowBlur = 3;
    g.shadowColor = '#000';
    g.stroke();
    g.restore();
    if (number) {
      g.fillStyle = '#103b43';
      g.strokeStyle = color;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(...q, 13, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = 'white';
      g.font = 'bold 14px Manrope';
      g.fillText(number, q[0], q[1] + 5);
    }
  }
  render(time, part) {
    if (!this.loaded || !this.data) return;
    const { s, selected, route, layer, motion, quality } = this.data,
      v = this.v,
      g = this.ctx;
    const { scale: k, w, h, az } = v;
    v.lift = this.table ? Math.min(6, 77 / k) : 0;
    if (!motion) time = 0;
    if (this.dirty || this.changed || !this.rect) {
      this.repaint(time);
      this.miniView();
      this.changed = false;
    }
    if (!this.table) this.drawFlat();
    g.clearRect(0, 0, w, h);
    g.textAlign = 'center';
    const busy = [];
    const fits = (x, y, l, d) =>
      !busy.some((a) => Math.abs(a[0] - x) < l + a[2] && Math.abs(a[1] - y) < d + a[3]);
    const write = (text, x, y, font, color, stroke = '#192633', lw = 3) => {
      g.font = font;
      g.fillStyle = color;
      g.lineWidth = lw;
      g.lineJoin = 'round';
      g.strokeStyle = stroke;
      if (lw) g.strokeText(text, x, y);
      g.fillText(text, x, y);
    };
    this.markers = [];
    this.groups = [];
    if (k >= 7)
      for (const [u, b, a] of this.groves) {
        if (off(...this.screen(u, b), w, h)) continue;
        const high = this.height(u, b) > v.lift * 0.19 && v.lift;
        this.piece(high ? 'rock' : 'tree', u, b, clamp(k * 1.12, 8, 22), a, '');
        if (!high) this.piece('tree', u + 0.48, b + 0.38, clamp(k * 0.88, 7, 16), a + 1, '');
      }
    const ordered = [lands[selected], ...order.filter((n) => n.id !== selected)];
    // Large labels take priority. Capital pins keep microstates selectable.
    for (const n of ordered) {
      const id = n.id,
        cap = this.cap(id),
        [x, y] = this.screen(cap.x, cap.y),
        active = id === selected;
      const size = shapes[id].size * k,
        owner = s?.factions[s.owners[id]],
        big = active || owner;
      if (off(x, y, w, h, 120)) continue;
      const px = clamp(k * 3.1, 17, active ? 125 : 86) * (active ? 1.38 : 1);
      if (k >= 4 && (size > 94 || big)) {
        const tint = owner?.color || this.color(n);
        this.piece('city', cap.x, cap.y, px, -0.55 + az, tint);
        if (active && k > 7 && !this.data.s?.countries[id].built.length)
          this.piece('landmark', cap.x - (px * 0.65) / k, cap.y + (px * 0.06) / k, px * 0.7, -0.45 + az, tint);
        const built = s?.countries[id].built || [];
        built.forEach((key, i) => {
          const r = (i * Math.PI) / 3 + 0.2;
          this.piece(
            key === 'harbor' ? 'port' : key,
            cap.x + (Math.cos(r) * px * 1.23) / k,
            cap.y + (Math.sin(r) * px * 1.23) / k,
            px * 0.8,
            az - 0.45,
            tint,
          );
        });
        if (built.includes('airport')) {
          const a = time * 0.6;
          this.piece(
            'helicopter',
            cap.x + (Math.cos(a) * 3 * px) / k,
            cap.y + (Math.sin(a) * 2 * px) / k,
            px * 0.92,
            -a,
            tint,
            time,
            38,
          );
        }
        if (s?.countries[id].queue) {
          // Show the construction vehicle in the slot the finished project will occupy.
          const r = (built.length * Math.PI) / 3 + 0.2;
          const distance = ((1.16 + Math.sin(time * 0.8) * 0.16) * px) / k;
          this.piece(
            'truck',
            cap.x + Math.cos(r) * distance,
            cap.y + Math.sin(r) * distance,
            px * 0.61,
            Math.PI / 2 - r,
            tint,
          );
        }
        if (s && owner && k >= 9) {
          // A few amber lights on city windows and an animated beacon.
          g.save();
          g.fillStyle = '#ffdf82';
          g.shadowBlur = 6;
          g.shadowColor = '#ffbe55';
          g.globalAlpha = 0.7 + 0.28 * Math.sin(time * 2.5 + id);
          for (let i = 0; i < 4; i++) g.fillRect(x + px * (i - 2) * 0.1, y - px * 0.21, 2, 2);
          g.restore();
        }
        if (!s && active) {
          this.piece('tank', cap.x + 6, cap.y + 3, clamp(4 * k, 27, 68), az + 0.87, '#c6a254');
          this.piece(
            'jet',
            cap.x - 6 + Math.sin(time * 0.27) * 2,
            cap.y + 6 + Math.cos(time * 0.27),
            clamp(4.7 * k, 28, 79),
            az + 1.33 + Math.sin(time * 0.27) * 0.1,
            tint,
            0,
            26,
          );
        }
      }
      const flag = active || owner?.home === id || (k > 23 && size > 60);
      const pinH = k >= 4 && (size > 94 || big) ? px * 0.65 : 0;
      const ty = y - pinH;
      if (
        (!active && !big && (k < 4 || (size < 23 && k < 10))) ||
        (!active && !fits(x, ty, flag ? 20 : 7, flag ? 17 : 8))
      )
        continue;
      if (flag) {
        const fw = active ? 35 : 23,
          fh = fw * 0.67;
        g.save();
        g.shadowColor = '#081929';
        g.shadowBlur = 5;
        g.strokeStyle = '#ffe3a2';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x, ty);
        g.lineTo(x, ty - fh - 10);
        g.stroke();
        g.fillStyle = '#ffedc1';
        g.fillRect(x - 1, ty - fh - 11, fw + 2, fh + 2);
        if (flags[id].naturalWidth) g.drawImage(flags[id], x, ty - fh - 10, fw, fh);
        g.restore();
        this.markers.push([id, x - 14, ty - fh - 15, x + fw + 4, y + 10]);
        busy.push([x + fw / 2, ty - 16, fw / 2 + 4, 16]);
      }
      if (!pinH) {
        g.beginPath();
        g.arc(x, y, big ? 5 : 3, 0, Math.PI * 2);
        g.fillStyle = big ? '#ffd585' : '#ffeed1';
        g.fill();
        g.lineWidth = 1.6;
        g.strokeStyle = '#243642';
        g.stroke();
      }
      this.markers.push([id, x - 8, y - 9, x + 8, y + 9]);
      if ((active || size > 135 || k > 15) && k >= 3) {
        const tw = cap.name.length * 3.6 + 6;
        if (active || fits(x, y + 12, tw, 9)) {
          write(cap.name, x, y + 16, '750 12px Manrope', '#fff9dc');
          busy.push([x, y + 12, tw, 10]);
        }
      }
    }
    if (s) {
      const counts = {};
      for (const u of s.units) {
        const a = this.cap(u.country),
          m = u.move;
        const count = (counts[u.country] = (counts[u.country] || 0) + 1);
        let x = a.x,
          y = a.y,
          rot = 0.66 + az;
        if (m) {
          const b = this.cap(m.to),
            t = clamp((s.day + part - m.start) / (m.end - m.start), 0, 1);
          x += (b.x - x) * t;
          y += (b.y - y) * t;
          rot = Math.atan2(b.x - a.x, b.y - a.y);
          this.route(a, b, '#fff1a8', time, 0);
        }
        if (k < 3 && !m) continue;
        const sz = clamp(k * 2.9, 22, 132),
          angle = ((count - 1) * Math.PI) / 3 + 0.68;
        if (!m) {
          const city = s.countries[u.country];
          const developed = city.built.length || city.queue;
          const spacing =
            (developed ? (u.country === selected ? 3.05 : 2.18) : 1.87) + Math.floor((count - 1) / 6);
          x += (Math.cos(angle) * sz * spacing) / k;
          y += (Math.sin(angle) * sz * spacing) / k;
        }
        this.piece(
          u.type === 'infantry' ? 'soldier' : u.type,
          x,
          y,
          sz,
          rot,
          s.factions[u.owner].color,
          m ? time * 5 : 0,
          u.type === 'jet' ? 23 : 0,
        );
        const [a1, b1] = this.screen(x, y);
        if (!off(a1, b1, w, h)) {
          if (!u.owner && !m && !u.transit) {
            this.groups.push([u.id, a1, b1 - sz * 0.23, sz * 0.48]);
            if (this.data.moving === u.id) {
              g.strokeStyle = '#ffdf8a';
              g.lineWidth = 2;
              g.beginPath();
              g.ellipse(a1, b1, sz * 0.63, sz * 0.24, 0, 0, Math.PI * 2);
              g.stroke();
            }
          }
          busy.push([a1, b1 - sz * 0.25, sz * 0.49, sz * 0.54]);
          if (!m && !route.length && !this.data.moving)
            this.markers.push([u.country, a1 - sz / 2, b1 - sz * 0.8, a1 + sz / 2, b1 + sz * 0.25]);
        }
      }
      const plan = S.preview(s, route);
      if (this.data.moving) {
        for (const id of this.data.front) {
          const b = this.cap(id),
            [x, y] = this.screen(b.x, b.y);
          g.strokeStyle = '#9fffd9';
          g.lineWidth = 2;
          g.beginPath();
          g.arc(x, y, 18, 0, Math.PI * 2);
          g.stroke();
        }
      }
      if (plan.ok)
        plan.paths.forEach(([a, b], i) => this.route(this.cap(a), this.cap(b), '#72ffde', time, i + 1));
    }
    const base = lands[selected];
    if (k >= 2 && !route.length)
      for (const n of base.seaNeighbors) {
        const start = this.cap(selected),
          end = this.cap(n);
        this.route(start, end, '#c4ecf3aa', time, 0);
        if (k >= 5) {
          const f = 0.52 + Math.sin(time * 0.19) * 0.16;
          const x = start.x + (end.x - start.x) * f,
            y = start.y + (end.y - start.y) * f;
          if (!this.visible.some((l) => hit.isPointInPath(paths[l.id], x, y, 'evenodd')))
            this.piece(
              'ship',
              x,
              y,
              clamp(k * 2.7, 23, 56),
              Math.atan2(end.x - start.x, end.y - start.y),
              this.color(base),
            );
        }
      }
    for (const n of ordered) {
      const id = n.id,
        size = shapes[id].size * k,
        active = id === selected,
        [x, y] = this.screen(n.x, n.y);
      if (off(x, y, w, h, 65) || (size < 44 && !active)) continue;
      const text = this.name(id).toUpperCase(),
        font = clamp(size * 0.089, 11, active ? 22 : 18);
      const tw = font * text.length * 0.39 + 4;
      if (!active && tw * 1.3 > size) continue;
      for (const d of [0, font * 1.45, -font * 1.45, font * 2.9, -font * 2.9]) {
        const mid = y + d;
        if (!fits(x, mid, tw, font * 0.72)) continue;
        g.letterSpacing = font * 0.105 + 'px';
        write(
          text,
          x,
          mid + font * 0.34,
          '700 ' + font + 'px Cinzel, Georgia',
          active ? '#ffecaf' : '#fff9e3',
          '#102331bc',
          3.5,
        );
        g.letterSpacing = '0px';
        busy.push([x, mid, tw, font * 0.7]);
        this.markers.push([id, x - tw, mid - font * 0.65, x + tw, mid + font * 0.65]);
        break;
      }
    }
    for (const [name, u, b] of waters) {
      const [x, y] = this.screen(u, b, 0);
      if (k < 2 || off(x, y, w, h) || !fits(x, y, name.length * 5, 11)) continue;
      g.letterSpacing = '2px';
      write(name, x, y, 'italic 13px Georgia', '#c0e8f4b3', '#0b354480', 2);
      g.letterSpacing = '0px';
    }
    if (this.table) this.table.render(v, time);
    if (quality !== 'low' && motion && k >= 4) {
      g.save();
      g.scale(1, 0.36);
      for (let i = 0; i < 8; i++) {
        const x = ((rand(i) * w + time * 4 * (1 + rand(i))) % (w + 300)) - 150,
          y = (rand(i + 41) * h) / 0.36;
        const a = g.createRadialGradient(x, y, 0, x, y, 138);
        a.addColorStop(0, '#fff9eb24');
        a.addColorStop(1, '#f5ffff00');
        g.fillStyle = a;
        g.fillRect(x - 140, y - 140, 280, 280);
      }
      g.restore();
    }
  }
}
