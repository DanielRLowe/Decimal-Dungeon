import { paintPlaces, paintNames, placesIn, regionPath } from './places.js';
import { Table } from './scene.js';
import { Globe } from './globe.js';
import { drawFacilities, facilityHint, facilityRows } from './facility-markers.js';
import {
  wrapX,
  shortestX,
  copies,
  globeView,
  globePan,
  globeWorld,
  nearestMarker,
  groupUnits,
  unitSlot,
} from './projections.mjs';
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
// The source closes cropped polygons at ±180°. Keep those edges for fills
// and hit tests, but don't draw a false border through Russia or Fiji.
const outlines = lands.map(({ id, path }) => {
  if (shapes[id].l > 0 && shapes[id].r < 1000) return paths[id];
  const outline = new Path2D();
  for (const ring of path.split('M')) {
    const pts = ring.match(/[0-9.]+,[0-9.]+/g)?.map((p) => p.split(',').map(Number));
    if (!pts) continue;
    outline.moveTo(...pts.at(-1));
    let prev = pts.at(-1)[0];
    for (const [x, y] of pts) {
      if (x === prev && (x === 0 || x === 1000)) outline.moveTo(x, y);
      else outline.lineTo(x, y);
      prev = x;
    }
  }
  return outline;
});
const order = lands.slice().sort((a, b) => shapes[b.id].size - shapes[a.id].size);
const rand = (i) => Math.abs((Math.sin(i * 71.02) * 14124.375) % 1);
const img = (src) => Object.assign(new Image(), { src });
const flags = lands.map((n) => img(n.flag || AtlasArt.flags[n.iso2]));
const earth = img(AtlasArt.earth),
  heights = img(AtlasArt.heights);
const canvas = () => document.createElement('canvas');
const hit = canvas().getContext('2d');
const off = (x, y, w, h, p = 48) => x < -p || x > w + p || y < -p || y > h + p;
const sea = '#102f43';
const coverage = {
  challenged: '#e2615a',
  guarded: '#36b69a',
  incoming: '#62ace9',
  exposed: '#ef993f',
  enclosed: '#ffe39a',
};
function borderColor({ guards, incoming, due }) {
  if (due != null) return coverage.challenged;
  if (guards) return coverage.guarded;
  return incoming ? coverage.incoming : coverage.exposed;
}
const sprites =
  'soldier tank jet ship helicopter truck city industry rail airport port university tree rock flag landmark'.split(
    ' ',
  );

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
    this.facilityPins = [];
    this.isGlobe = false;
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
    this.facilities = facilityRows(data);
    this.developed = new Set(this.facilities.filter((r) => r.existing.length).map((r) => r.id));
    this.construction = data.s?.countries.map((country) => S.projects(country).length);
    this.facilityPins = [];
    if (
      old?.bordersOnly !== data.bordersOnly ||
      old?.layer !== data.layer ||
      old?.buildingFilter !== data.buildingFilter
    ) {
      this.pins = [];
      if (old) this.handlers.hover(-1);
    }
    const defense = data.layer === 'Defense';
    this.duty = data.s ? S.guardDuty(data.s) : new Map();
    this.borders = new Map(defense ? (data.defense || []).map((b) => [b.id, b]) : []);
    this.enclosed = new Map(
      defense || (data.layer === 'Political' && !data.bordersOnly)
        ? (data.enclosures || []).map((e) => [e.id, e])
        : [],
    );
    // A countdown only changes the canvas overlay. Repaint the terrain
    // texture when a border actually changes category.
    const moods = (data.s?.countries ?? [])
      .flatMap((c, id) => {
        if (data.s.owners[id] !== 0) return [];
        if (c.rebels || c.unrest || c.happiness >= 80)
          return [{ id, rebels: c.rebels, unrest: c.unrest, golden: c.happiness >= 80 }];
        return [];
      })
      .sort(
        (a, b) =>
          Number(b.id === data.selected) - Number(a.id === data.selected) ||
          b.rebels - a.rebels ||
          a.unrest - b.unrest,
      );
    this.badges = [
      ...Array.from(this.borders.values()).filter((b) => b.due != null),
      ...moods.filter((c) => !c.golden),
      ...Array.from(this.enclosed.values()).filter((e) => e.eligible),
      ...moods.filter((c) => c.golden),
    ];
    this.order =
      data.moving?.length && data.target != null ? S.previewOrder(data.s, data.moving, data.target) : null;
    this.contested = new Set(data.s?.attacks?.map((a) => a.to));
    if (old?.quality !== data.quality) this.resize();
    const key = [
      data.layer,
      data.bordersOnly,
      data.layer === 'Buildings' && [...this.developed].join(),
      data.target,
      !!data.moving,
      [...this.contested].join(),
      data.selected,
      data.spot?.id,
      data.front.join(),
      data.s?.owners.join(),
      moods
        .filter((c) => c.rebels)
        .map((c) => c.id)
        .join(),
      data.s?.factions[0].color,
      defense && Array.from(this.borders, ([id, b]) => id + borderColor(b)).join(),
      defense && Array.from(this.enclosed.keys()).join(),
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
    if (s?.countries[n.id].rebels && ['Political', 'Defense'].includes(layer)) return '#cd536a';
    if (s && layer === 'Defense') {
      const border = this.borders.get(n.id);
      if (border) return borderColor(border);
      if (this.enclosed.has(n.id)) return coverage.enclosed;
      return f?.id === 0 ? f.color : f ? '#596e7e' : '#82969c';
    }
    if (s && layer === 'Buildings') {
      if (this.developed.has(n.id)) return f?.color || '#93d4c7';
      return f?.id === 0 ? '#809da2' : f ? '#536c7c' : '#6d8190';
    }
    if (s && layer === 'Economy')
      return ['#a2a789', '#78baa4', '#5ba28f', '#409988', '#2b8080', '#267877', '#1e6977'][
        s.countries[n.id].built.length
      ];
    if (s && layer === 'Diplomacy')
      return (
        { trade: '#dcb570', peace: '#7eb8da', alliance: '#52c8a0' }[S.relation(s, n.id)] ||
        (!f ? '#9ba5a0' : f.id === 0 ? f.color : '#c17970')
      );
    return f?.color || n.color || countryColors[n.code] || colors[n.tint % colors.length];
  }
  borderHint(id) {
    const c = this.data.s?.countries[id];
    if (c && (c.rebels || c.unrest || c.happiness >= 80)) {
      const text = c.rebels
        ? c.rebels + ' rebels · Click to reclaim'
        : c.unrest
          ? 'Unrest · ' + c.unrest + ' turns until rebellion'
          : 'Golden Age · +25% production';
      return { name: this.name(id) + ' · ' + c.happiness + '%', label: text };
    }
    const b = this.borders.get(id);
    const e = this.enclosed.get(id);
    if (b) {
      const guards = b.guards ? b.guards + (b.guards === 1 ? ' guard' : ' guards') : 'Unguarded';
      const arrival = b.incoming ? ' · ' + b.incoming + ' incoming' : '';
      const warning = b.due != null ? ' · Challenged until day ' + b.due : '';
      return { name: this.name(id), label: guards + arrival + warning };
    }
    if (e?.eligible) {
      const days = e.required - e.days;
      return {
        name: this.name(id),
        label: 'Joins in ' + days + (days === 1 ? ' day' : ' days') + ' if surrounded',
      };
    }
    if (e && this.data.layer === 'Defense') return { name: this.name(id), label: 'Surrounded' };
  }
  height(x, y) {
    if (!this.elevation || !this.table || y < 0 || y > 540) return 0;
    x = wrapX(x);
    const i = clamp(x * 2.16 - 0.5, 0, 2158.9999),
      j = clamp((y * 912) / 540 - 0.5, 0, 910.9999),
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
    x += this.shift || 0;
    const v = this.v,
      c = Math.cos(v.az),
      s = Math.sin(v.az);
    return [
      v.w / 2 + ((x - v.x) * c - (y - v.y) * s) * v.scale,
      v.h / 2 + (((x - v.x) * s + (y - v.y) * c) * Math.cos(v.tilt) - z * Math.sin(v.tilt)) * v.scale,
    ];
  }
  world(a, b, terrain = true) {
    if (this.isGlobe) return globeWorld(this.view(), a, b) || [NaN, NaN];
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
    // Camera movement needs the unwrapped coordinate so dragging and
    // pinch-to-zoom can cross the seam without the center jumping.
    return [terrain ? wrapX(x) : x, y];
  }
  placeAt(a, b) {
    if (this.data.bordersOnly || this.data.placing || this.data.moving) return;
    return this.pins?.find(([, l, t, r, d]) => a >= l && a <= r && b >= t && b <= d)?.[0];
  }
  regionAt(x, y, id) {
    if (
      id < 0 ||
      this.data.bordersOnly ||
      this.data.layer !== 'Regions' ||
      this.data.placing ||
      this.data.moving
    )
      return;
    // The region can still be under the pointer when its name is offscreen.
    return placesIn(id).regions.find((p) => hit.isPointInPath(regionPath(p), x, y, 'evenodd'));
  }
  locate(a, b) {
    const [x, y] = this.world(a, b);
    if (!this.data.placing) {
      const ring = nearestMarker(this.targets, a, b);
      if (ring) return ring[0];
      const m = this.markers.find(([i, l, t, r, d]) => a >= l && a <= r && b >= t && b <= d);
      if (m) return m[0];
    }
    if (!Number.isFinite(x) || hit.isPointInPath(lakes, x, y, 'evenodd')) return -1;
    return shapes.findIndex(
      ({ l, t, r, b }, i) =>
        x >= l && x <= r && y >= t && y <= b && hit.isPointInPath(paths[i], x, y, 'evenodd'),
    );
  }
  // Once an order is in progress an ordinary click chooses the destination.
  // Only Shift can modify the selected set, leaving Shift-drag free to rotate.
  groupAt(x, y, add) {
    const { moving, placing } = this.data;
    if (placing || (moving && !add)) return;
    return nearestMarker(this.groups, x, y) || nearestMarker(this.bars, x, y);
  }
  facilityAt(x, y) {
    if (this.data.moving || this.data.placing) return;
    return this.facilityPins.find((p) => x >= p.left && x <= p.right && y >= p.top && y <= p.bottom);
  }
  choose(x, y, add) {
    const marker = this.groupAt(x, y, add);
    if (marker) {
      this.handlers.hover(-1);
      if (marker[4] && !this.data.moving) {
        (this.handlers.stack ?? this.handlers.select)(marker[4].country);
        return;
      }
      this.handlers.unit(marker[0], add);
      return;
    }
    const facility = this.facilityAt(x, y);
    if (facility) {
      this.handlers.hover(-1);
      this.handlers.facility(facility.id, facility.key);
      return;
    }
    const at = this.world(x, y),
      id = this.locate(x, y),
      place = this.placeAt(x, y);
    if (place) this.handlers.place(place);
    else {
      const region = this.regionAt(...at, id);
      if (region) this.handlers.place(region, false);
      else this.handlers.select(id, ...at);
    }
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
    if (this.isGlobe && !close) {
      this.pointGlobe(center.x, center.y);
      return;
    }
    this.center(center.x, center.y, scale);
  }
  center(x, y, scale = this.v.scale) {
    if (this.isGlobe) this.toggleGlobe(false);
    const v = this.v;
    const offset = this.handlers.offset() / scale;
    v.scale = scale;
    v.x = x - offset * Math.cos(v.az);
    v.y = y + offset * Math.sin(v.az);
    this.limit();
  }
  limit() {
    const v = this.v;
    v.x = wrapX(v.x);
    v.y = clamp(v.y, 0, 540);
    this.changed = true;
  }
  view() {
    return globeView(this.v, this.orbit, this.handlers.offset(), !!this.data.s);
  }
  pointGlobe(x, y) {
    Object.assign(this.orbit, { x: wrapX(x), y: clamp(y, (-5 * 540) / 152, (175 * 540) / 152) });
    this.changed = true;
  }
  toggleGlobe(on) {
    if (this.isGlobe === on) return;
    const v = this.v;
    if (on) {
      this.globe ??= new Globe({ earth, heights, lands, paths, outlines, shapes, flags, lakes, other });
      const [x, y] = this.world(v.w / 2 + this.handlers.offset(), v.h / 2, false);
      const focus = v.scale <= 2 ? lands[this.data.selected] : { x, y };
      this.orbit = { zoom: 1 };
      this.pointGlobe(focus.x, focus.y);
    }
    this.isGlobe = on;
    this.markers = [];
    this.facilityPins = [];
    this.pins = [];
    this.groups = [];
    this.targets = [];
    this.dirty = this.changed = true;
    this.handlers.hover(-1);
    this.handlers.projection?.(on);
    if (!on) this.center(this.orbit.x, this.orbit.y);
  }
  pan(dx, dy) {
    if (this.isGlobe) globePan(this.orbit, this.view(), dx, dy);
    else {
      const v = this.v;
      [v.x, v.y] = this.world(v.w / 2 + dx, v.h / 2 + dy, false);
    }
    this.limit();
  }
  zoom(f, x, y) {
    if (this.isGlobe) {
      const v = this.view();
      const a = globeWorld(v, x ?? v.cx, y ?? v.cy);
      this.orbit.zoom = clamp(this.orbit.zoom * f, 0.65, 4.5);
      const b = globeWorld(this.view(), x ?? v.cx, y ?? v.cy);
      if (a && b) this.pointGlobe(this.orbit.x + shortestX(a[0] - b[0]), this.orbit.y + a[1] - b[1]);
      this.changed = true;
      return;
    }
    x ??= this.v.w / 2;
    y ??= this.v.h / 2;
    const a = this.world(x, y, false);
    this.v.scale = clamp(this.v.scale * f, this.min, 80);
    const b = this.world(x, y, false);
    this.v.x += a[0] - b[0];
    this.v.y += a[1] - b[1];
    this.limit();
  }
  control(k) {
    const v = this.v;
    if (k === 'globe') return this.toggleGlobe(!this.isGlobe);
    if (this.isGlobe) {
      if (k === 'left' || k === 'right')
        return this.pointGlobe(this.orbit.x + ((k === 'right' ? 1 : -1) * 1000) / 12, this.orbit.y);
      if (k === 'north') return this.pointGlobe(this.orbit.x, 270);
      if (k === 'world' || k === 'tilt') this.toggleGlobe(false);
    }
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
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? v.w : 1;
        this.pan(e.deltaX * unit, e.deltaY * unit);
        return;
      }
      this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0025)), ...pos(e));
    };
    el.oncontextmenu = (e) => e.preventDefault();
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      drag = { start: pos(e), prev: pos(e), right: e.button === 2, add: e.shiftKey, moved: false };
      el.style.cursor = 'grabbing';
    };
    el.onpointermove = (e) => {
      const [x, y] = pos(e);
      if (!drag) {
        const marker = this.groupAt(x, y, e.shiftKey);
        const tag = marker || (!this.data.moving && !this.data.placing && nearestMarker(this.unitTags, x, y));
        const unit = tag && this.data.s?.units.find((u) => u.id === tag[0]);
        if (unit) {
          const faction = this.data.s.factions[unit.owner];
          const stack = tag[4];
          if (stack && !this.data.moving) {
            el.style.cursor = marker ? 'pointer' : 'grab';
            this.handlers.hover(unit.country, x, y, {
              name:
                faction.name +
                ' · ' +
                stack.count +
                ' groups' +
                (stack.assigned ? ' · ' + stack.assigned + ' on guard duty' : ''),
              label: unit.move
                ? 'To ' + this.name(unit.route?.at(-1) ?? unit.move.to)
                : marker
                  ? this.name(unit.country) + ' · Click to manage troops'
                  : this.name(unit.country),
            });
            return;
          }
          const label = unit.move
            ? 'To ' + this.name(unit.route?.at(-1) ?? unit.move.to)
            : !marker
              ? this.name(unit.country)
              : this.data.moving?.includes(unit.id)
                ? 'Shift-click to remove'
                : this.data.moving
                  ? 'Shift-click to add'
                  : 'Click to select';
          el.style.cursor = marker ? 'pointer' : 'grab';
          this.handlers.hover(unit.country, x, y, {
            name:
              (unit.owner ? '' : 'Your troops · ') +
              faction.name +
              ' · ' +
              S.TROOPS[unit.type].name +
              ' ' +
              unit.id,
            label: this.duty.has(unit.id) ? this.duty.get(unit.id).name + ' · Guard duty · ' + label : label,
          });
          return;
        }
        const facility = this.facilityAt(x, y);
        if (facility) {
          el.style.cursor = 'pointer';
          this.handlers.hover(facility.id, x, y, facilityHint(this, facility));
          return;
        }
        const id = this.locate(x, y),
          poi = this.placeAt(x, y) || this.regionAt(...this.world(x, y), id) || this.borderHint(id);
        el.style.cursor = id >= 0 ? 'pointer' : 'grab';
        this.handlers.hover(id, x, y, poi);
        return;
      }
      this.handlers.hover(-1);
      if (Math.hypot(x - drag.start[0], y - drag.start[1]) < 4 && !drag.moved) return;
      drag.moved = true;
      if (this.isGlobe) this.pan(drag.prev[0] - x, drag.prev[1] - y);
      else if ((drag.right || drag.add) && this.table) {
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
      if (drag && !drag.moved && !drag.right) this.choose(...pos(e), !!(drag.add || e.shiftKey));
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
      const x = (1000 * (e.clientX - r.left)) / r.width,
        y = (540 * (e.clientY - r.top)) / r.height;
      if (this.isGlobe) this.pointGlobe(x, y);
      else this.center(x, y);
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
      minX >= last[0] - 1 &&
      maxX <= last[0] + last[2] + 1 &&
      Math.max(minY, 0) >= last[1] - 1 &&
      Math.min(maxY, 540) <= last[1] + last[3] + 1
    )
      return;
    const pad = 0.17,
      dx = (maxX - minX) * pad,
      dy = (maxY - minY) * pad;
    const x = minX - dx,
      y = clamp(minY - dy, 0, 539),
      rw = maxX + dx - x,
      rh = clamp(maxY + dy, 1, 540) - y;
    this.rect = [x, y, rw, rh];
    this.painted = scale;
    this.dirty = false;
    const { layer, quality } = this.data;
    const max = quality === 'high' ? 4096 : quality === 'low' ? 1280 : 2560;
    const res = Math.min(max / Math.max(rw, rh), scale * 1.7);
    const p = this.paint;
    p.width = Math.ceil(rw * res);
    p.height = Math.ceil(rh * res);
    const g = p.getContext('2d');
    // Paint all longitude strips into one continuous, camera-sized texture.
    // Geography, region overlays and hit testing keep their original IDs.
    this.strips = copies(x, x + rw);
    this.localPlaces = [];
    this.groves = [];
    for (const shift of this.strips) {
      g.save();
      g.setTransform(p.width / rw, 0, 0, p.height / rh, ((shift - x) * p.width) / rw, (-y * p.height) / rh);
      this.paintStrip(g, [x - shift, y, rw, rh], scale);
      g.restore();
    }
    this.table?.paint(
      this.rect,
      layer === 'Terrain',
      this.data.bordersOnly || layer === 'Defense' || layer === 'Buildings',
    );
    this.paintMini();
  }
  paintStrip(g, rect, scale) {
    const { s, layer, selected, front, quality, moving, target } = this.data;
    const bordersOnly = this.data.bordersOnly || layer === 'Defense' || layer === 'Buildings';
    const [x, y, rw, rh] = rect;
    g.fillStyle = '#879786';
    g.fill(other, 'evenodd');
    const visible = lands.filter((n) => {
      let a = shapes[n.id];
      return a.r >= x && a.l <= x + rw && a.b >= y && a.t <= y + rh;
    });

    for (const n of visible) {
      const path = paths[n.id];
      g.fillStyle = this.color(n);
      g.fill(path, 'evenodd');
      g.lineWidth = 1.35 / scale;
      g.strokeStyle = '#182a36';
      g.stroke(outlines[n.id]);
    }
    if (!bordersOnly) this.localPlaces.push(...paintPlaces(g, visible, paths, rect, scale, this.data));
    g.lineJoin = 'round';
    g.globalCompositeOperation = 'source-atop';
    if (!bordersOnly && scale > 3) {
      g.lineWidth = (scale >= 12 ? 1.8 : 1.05) / scale;
      g.strokeStyle = '#326583a5';
      g.stroke(rivers);
    }
    // Draw illustrative land connections between nearby capitals. Flying and
    // island connections are separate from these roads.
    if (scale > 5 && layer !== 'Regions' && !bordersOnly) {
      for (const n of visible) {
        const cap = this.cap(n.id);
        for (const id of n.neighbors) {
          if (id < n.id || n.seaNeighbors.includes(id)) continue;
          const b = this.cap(id),
            l = Math.hypot(cap.x - b.x, cap.y - b.y);
          if (
            l > 57 ||
            l < 3 ||
            (!hit.isPointInPath(paths[n.id], (cap.x * 2 + b.x) / 3, (cap.y * 2 + b.y) / 3, 'evenodd') &&
              l > 26)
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
        planned = target === id,
        next = ((layer !== 'Defense' && layer !== 'Buildings') || moving) && front.includes(id),
        pending = this.contested.has(id);
      if (active || planned || next || pending) {
        g.lineWidth = (active ? 5 : 3) / scale;
        g.strokeStyle = '#38200699';
        g.stroke(outlines[id]);
        g.lineWidth = (active ? 3.2 : 1.8) / scale;
        g.strokeStyle = planned
          ? '#73ffda'
          : pending
            ? '#ff9865'
            : moving && next
              ? '#a2f8eb'
              : active
                ? '#ffdf7c'
                : '#f8e6ab';
        g.stroke(outlines[id]);
        if (active || planned) {
          g.fillStyle = planned ? '#65f3d35c' : '#ffeb912a';
          g.fill(paths[id], 'evenodd');
        }
      }
    }
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = 'black';
    g.fill(lakes, 'evenodd');

    if (!bordersOnly && scale >= 5 && quality !== 'low') {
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
  }
  paintMini() {
    const { s, layer } = this.data;
    const palette = lands.map((n) =>
      s && (s.owners[n.id] >= 0 || layer === 'Defense' || layer === 'Buildings') ? this.color(n) : '#709095',
    );
    const key = palette.join('');
    if (this.miniKey === key) return;
    this.miniKey = key;
    const m = this.mini.getContext('2d', { willReadFrequently: true });
    m.setTransform(0.32, 0, 0, 0.32, 0, 0);
    m.fillStyle = '#0a2031';
    m.fillRect(0, 0, 1000, 540);
    for (const n of lands) {
      m.fillStyle = palette[n.id];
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
    if (this.isGlobe) {
      const { x, y } = this.orbit;
      m.beginPath();
      m.arc(x, clamp(y, 10, 530), 14, 0, Math.PI * 2);
      m.stroke();
      return;
    }
    const corners = [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ].map((p) => this.world(...p, false));
    for (const shift of this.strips) {
      m.beginPath();
      for (const [x, y] of corners) m.lineTo(x - shift, y);
      m.closePath();
      m.stroke();
    }
  }
  drawFlat() {
    const { scale, w, h, x, y } = this.v,
      g = this.flat;
    g.fillStyle = sea;
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(w / 2 - x * scale, h / 2 - y * scale);
    g.scale(scale, scale);
    if (this.data.layer === 'Terrain')
      for (const shift of this.strips) g.drawImage(earth, shift, 0, 1000, 540);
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
      x += this.shift;
      this.table.add('shadow', x + size * 0.09, z + 0.6 / v.scale, y + size * 0.04, size, rotation);
      this.table.add(model, x, z + (0.65 + fly) / v.scale, y, size, rotation, team, phase);
    } else this.sprite(model, a, b - px * 0.23 - fly, px);
  }
  sprite(model, x, y, px) {
    if (!this.sheet.complete || !this.sheet.naturalWidth) return;
    const i = sprites.indexOf(model);
    if (i < 0) return;
    const w = this.sheet.naturalWidth / 4;
    this.ctx.drawImage(this.sheet, (i % 4) * w, Math.floor(i / 4) * w, w, w, x - px / 2, y - px / 2, px, px);
  }
  destination(id, x, y, r, time) {
    if (off(x, y, this.v.w, this.v.h)) return;
    const g = this.ctx,
      chosen = id === this.data.target,
      pending = this.contested.has(id);
    if (this.data.moving && this.data.front.includes(id)) this.targets.push([id, x, y, r + 3]);
    const color = chosen ? '#76ffde' : pending ? '#ffae72' : '#b6fff3';
    g.save();
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.strokeStyle = '#102738bc';
    g.lineWidth = chosen ? 6 : 4;
    g.stroke();
    g.strokeStyle = color;
    g.lineWidth = chosen ? 3.5 : 2;
    g.stroke();
    if (chosen || pending) {
      g.fillStyle = chosen ? '#51ffbe33' : '#ff804a33';
      g.fill();
      g.globalAlpha = 0.68;
      g.beginPath();
      g.arc(x, y, r + 5 + Math.sin(time * 3) * 2, 0, Math.PI * 2);
      g.lineWidth = 1.5;
      g.stroke();
    }
    g.restore();
  }
  destinationIds() {
    const ids = new Set(this.contested);
    if (this.data.moving) for (const id of this.data.front) ids.add(id);
    if (this.data.target != null) ids.add(this.data.target);
    return ids;
  }
  // The white notch belongs to the player even if two flags share a color.
  // Selection adds a separate check, leaving the faction swatch intact.
  unitTrim(x, bottom, right, top, selected, guarding) {
    const g = this.ctx;
    g.beginPath();
    g.moveTo(x - 4, bottom);
    g.lineTo(x + 4, bottom);
    g.lineTo(x, bottom + 4);
    g.closePath();
    g.lineJoin = 'round';
    g.lineWidth = 3;
    g.strokeStyle = '#071d2b';
    g.stroke();
    g.fillStyle = '#fff';
    g.fill();
    if (guarding) {
      const left = 2 * x - right;
      g.beginPath();
      g.moveTo(left, top - 7);
      g.lineTo(left + 6, top - 5);
      g.quadraticCurveTo(left + 7, top + 3, left, top + 7);
      g.quadraticCurveTo(left - 7, top + 3, left - 6, top - 5);
      g.closePath();
      g.strokeStyle = '#071d2b';
      g.stroke();
      g.fillStyle = '#78e2d6';
      g.fill();
    }
    if (!selected) return;
    g.beginPath();
    g.arc(right, top, 7, 0, 2 * Math.PI);
    g.lineWidth = 1.6;
    g.stroke();
    g.fillStyle = '#75ffe0';
    g.fill();
    g.beginPath();
    g.moveTo(right - 3, top);
    g.lineTo(right - 1, top + 2);
    g.lineTo(right + 3, top - 2);
    g.lineWidth = 2;
    g.stroke();
  }
  // Keep large armies at one capital or on one leg of a journey. The
  // roster still owns the individual units, including partial selections.
  unitStack(units, compact = false) {
    if (units.length < (compact ? 2 : 10)) return null;
    const selected = this.data.moving ? new Set(this.data.moving) : null;
    return {
      count: units.length,
      country: units[0].country,
      assigned: units.filter((u) => this.duty.has(u.id)).length,
      selected: selected ? units.filter((u) => selected.has(u.id)).length : 0,
    };
  }
  stackCount(unit, stack, x, y, busy) {
    const g = this.ctx;
    const label = (stack.selected && stack.selected < stack.count ? stack.selected + '/' : '') + stack.count;
    g.save();
    g.font = '900 12px Manrope';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const hw = Math.max(13, g.measureText(label).width / 2 + 6);
    g.beginPath();
    g.roundRect(x - hw, y - 9, hw * 2, 18, 7);
    g.lineWidth = 4;
    g.strokeStyle = '#071d2b';
    g.stroke();
    g.fillStyle = '#0c2230';
    g.fill();
    g.strokeStyle = this.data.s.factions[unit.owner].color;
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = stack.selected ? '#75ffe0' : '#fff';
    g.fillText(label, x, y);
    g.restore();
    busy.push([x, y, hw + 3, 12]);
    const markers = !unit.owner && !unit.move && !unit.transit ? this.bars : this.unitTags;
    markers.push([unit.id, x, y, hw, stack]);
  }
  unitBar(unit, x, y, size, stack, busy) {
    const g = this.ctx,
      { s, moving } = this.data;
    const width = clamp(size * 0.68, 16, 48);
    const h = clamp(size * 0.15, 5, 8);
    const selected = stack ? stack.selected : moving?.includes(unit.id);
    g.save();
    g.beginPath();
    g.roundRect(x - width / 2, y - h / 2, width, h, 2);
    // A light hairline on a dark base also outlines black or white custom colors.
    g.lineWidth = 4.5;
    g.strokeStyle = '#071d2b';
    g.stroke();
    g.lineWidth = 1.5;
    g.strokeStyle = '#ffffffbb';
    g.stroke();
    g.fillStyle = s.factions[unit.owner].color;
    g.fill();
    if (!unit.owner)
      this.unitTrim(x, y + h / 2 + 1, x + width / 2, y, selected, stack?.assigned ?? this.duty.has(unit.id));
    g.restore();
    if (stack) this.stackCount(unit, stack, x, y - size * 0.95 - 10, busy);
  }
  // Keep warnings and peaceful accession on the same scale in every
  // projection. A gold ring fills as the remaining days count down.
  borderBadges(project, busy, fits) {
    if (!this.badges.length || this.data.moving || this.data.placing) return;
    const { w, h } = this.v,
      g = this.ctx;
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.font = '800 11px Manrope';
    for (const item of this.badges) {
      const { id } = item;
      const [x, y, z = 1] = project(this.cap(id));
      if (z <= 0.06 || off(x, y, w, h, 0)) continue;
      const challenge = item.due != null;
      const danger = challenge || item.rebels || item.unrest;
      const color = item.golden
        ? '#ffda68'
        : item.rebels
          ? '#ff7287'
          : danger
            ? '#ff947c'
            : coverage.enclosed;
      const left = challenge ? item.due - this.data.s.day : item.required - item.days;
      const half = challenge
        ? 24
        : item.rebels
          ? Math.max(19, 15 + g.measureText(String(item.rebels)).width / 2)
          : danger
            ? 19
            : item.golden
              ? 11
              : 15;
      // Prioritize troop hit boxes and flag labels over extra annotations.
      const gap = half + 13;
      const position = [
        [-gap, 0],
        [gap, 0],
        [0, -31],
        [0, 31],
        [-gap, -29],
        [gap, -29],
        [gap, 29],
        [-gap, 29],
      ].find(
        ([dx, dy]) =>
          x + dx > half + 2 &&
          x + dx < w - half - 2 &&
          y + dy > 16 &&
          y + dy < h - 16 &&
          fits(x + dx, y + dy, half + 2, 16),
      );
      if (!position) continue;
      const bx = x + position[0],
        by = y + position[1];
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(bx, by);
      g.strokeStyle = '#0b2232';
      g.lineWidth = 3.5;
      g.stroke();
      g.strokeStyle = color;
      g.lineWidth = 1.5;
      g.stroke();
      g.beginPath();
      if (danger) g.roundRect(bx - half, by - 12, half * 2, 24, 7);
      else g.arc(bx, by, half - 1, 0, 2 * Math.PI);
      g.fillStyle = danger ? '#4d2227' : item.golden ? '#855018' : '#122737';
      g.fill();
      g.strokeStyle = '#0b2232';
      g.lineWidth = 4;
      g.stroke();
      g.strokeStyle = danger || item.golden ? color : '#90835f';
      g.lineWidth = 1.6;
      g.stroke();
      g.fillStyle = color;
      if (item.golden) {
        g.save();
        g.shadowBlur = 9;
        g.shadowColor = color;
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 4 : 8,
            angle = (i * Math.PI) / 5;
          g.lineTo(bx + r * Math.sin(angle), by - r * Math.cos(angle));
        }
        g.closePath();
        g.fill();
        g.restore();
      } else if (item.rebels) {
        g.fillStyle = '#ff8194';
        g.beginPath();
        g.arc(bx - half + 12, by, 10, 0, 2 * Math.PI);
        g.fill();
        this.sprite('soldier', bx - half + 12, by, 22);
      } else if (danger) {
        const cx = bx - half + 11;
        g.beginPath();
        g.moveTo(cx, by - 7);
        g.lineTo(cx - 7, by + 6);
        g.lineTo(cx + 7, by + 6);
        g.closePath();
        g.fill();
        g.fillStyle = '#4d2227';
        g.fillText('!', cx, by + 2);
      } else {
        g.beginPath();
        const start = -Math.PI / 2;
        g.arc(bx, by, 14, start, start + (2 * Math.PI * item.days) / item.required);
        g.strokeStyle = color;
        g.lineWidth = 3;
        g.stroke();
      }
      g.fillStyle = danger ? '#fff6e6' : color;
      if (!item.golden) g.fillText(item.rebels || item.unrest || left + 'd', bx + (danger ? 8 : 0), by);
      busy.push([bx, by, half + 3, 17]);
      this.markers.push([id, bx - half, by - 15, bx + half, by + 15]);
    }
    g.restore();
  }
  trail(start, end, color, t, width = 1.6) {
    const dx = shortestX(end.x - start.x);
    this.trailArc(start.x, start.y, start.x + dx, end.y, color, t, width);
    // The destination can be onscreen while its origin is across the date
    // line in a strip outside the current paint buffer.
    const offset = Math.round((end.x - start.x - dx) / 1000) * 1000;
    if (offset && !this.strips.includes(this.shift + offset)) {
      this.trailArc(end.x - dx, start.y, end.x, end.y, color, t, width);
    }
  }
  trailArc(x0, y0, x1, y1, color, t, width) {
    const g = this.ctx,
      p = this.screen(x0, y0),
      q = this.screen(x1, y1);
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const mx = (p[0] + q[0]) / 2,
      my = (p[1] + q[1]) / 2 - Math.min(len * 0.18, 90);
    g.save();
    g.beginPath();
    g.moveTo(...p);
    g.quadraticCurveTo(mx, my, ...q);
    g.setLineDash([6, 5]);
    g.lineDashOffset = -t * 12;
    if (width > 2) {
      g.strokeStyle = '#0b1f30df';
      g.lineWidth = width + 2;
      g.stroke();
    }
    g.strokeStyle = color;
    g.lineWidth = width;
    g.shadowBlur = 3;
    g.shadowColor = '#000';
    g.stroke();
    g.restore();
  }
  render(time, part) {
    if (!this.loaded || !this.data) return;
    const { motion, quality } = this.data,
      { scale: k, w, h } = this.v,
      g = this.ctx;
    this.unitTags = [];
    this.bars = [];
    this.facilityPins = [];
    if (this.isGlobe) {
      if (this.dirty || !this.miniBase) this.paintMini();
      if (this.dirty || this.changed) this.miniView();
      this.globe.render(this, this.view(), time, part);
      this.dirty = this.changed = false;
      return;
    }
    const v = this.v;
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
    this.groups = [];
    this.targets = [];
    this.markers = [];
    const pins = [];
    for (const shift of this.strips) {
      this.shift = shift;
      this.overlays(time, part, busy);
      pins.push(...this.pins);
    }
    this.pins = pins;
    this.shift = 0;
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
  overlays(time, part, busy) {
    const { s, selected, layer, moving } = this.data,
      v = this.v,
      g = this.ctx;
    const bordersOnly = this.data.bordersOnly || layer === 'Defense' || layer === 'Buildings';
    const { scale: k, w, h, az } = v;
    const regions = layer === 'Regions' && !bordersOnly;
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

    if (!bordersOnly && k >= 7 && !regions)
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
      if (!regions && k >= 4 && (size > 94 || big)) {
        const tint = owner?.color || this.color(n);
        this.piece('city', cap.x, cap.y, px, -0.55 + az, tint);
        if (active && k > 7 && !this.data.s?.countries[id].built.length)
          this.piece(
            'landmark',
            cap.x - (px * 0.65) / k,
            cap.y + (px * 0.06) / k,
            px * 0.7,
            -0.45 + az,
            tint,
          );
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
        for (let job = 0; job < (this.construction?.[id] ?? 0); job++) {
          // One vehicle per active project, alongside the finished buildings.
          const r = ((built.length + job) * Math.PI) / 3 + 0.2;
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
      if (bordersOnly && !active && owner?.home !== id) continue;
      const flag = active || owner?.home === id || (k > 23 && size > 60);
      const pinH = !regions && k >= 4 && (size > 94 || big) ? px * 0.65 : 0;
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
      if (!bordersOnly && !pinH) {
        g.beginPath();
        g.arc(x, y, big ? 5 : 3, 0, Math.PI * 2);
        g.fillStyle = big ? '#ffd585' : '#ffeed1';
        g.fill();
        g.lineWidth = 1.6;
        g.strokeStyle = '#243642';
        g.stroke();
      }
      this.markers.push([id, x - 8, y - 9, x + 8, y + 9]);
      if (!bordersOnly && (active || size > 135 || k > 15) && k >= 3) {
        const tw = cap.name.length * 3.6 + 6;
        if (active || fits(x, y + 12, tw, 9)) {
          write(cap.name, x, y + 16, '750 12px Manrope', '#fff9dc');
          busy.push([x, y + 12, tw, 10]);
        }
      }
    }
    if (s) {
      const bars = [];
      for (const units of groupUnits(s.units)) {
        const { country, move: m } = units[0],
          a = this.cap(country);
        const sz = clamp(k * 2.9, 24, 132);
        let x = a.x,
          y = a.y,
          rot = 0.66 + az;
        if (m) {
          const b = this.cap(m.to);
          const t = clamp((s.day + part - m.start) / (m.end - m.start), 0, 1);
          x = wrapX(x + shortestX(b.x - x) * t);
          y += (b.y - y) * t;
          rot = Math.atan2(shortestX(b.x - a.x), b.y - a.y);
          this.trail(a, b, s.factions[units[0].owner].color, time, 3);
        }
        const stack = this.unitStack(units, k < 3 && !m && units[0].owner > 0);
        const n = stack ? 1 : units.length;
        for (let i = 0; i < n; i++) {
          const u = units[i];
          let ux = x,
            uy = y;
          if (m) {
            // Space groups crossing together perpendicular to the route.
            const [dx, dy] = unitSlot(i, n, (0.86 * sz) / k);
            ux = wrapX(x + dx * Math.cos(rot) + dy * Math.sin(rot));
            uy = y - dx * Math.sin(rot) + dy * Math.cos(rot);
          } else {
            const city = s.countries[u.country];
            const developed = city.built.length || this.construction[u.country];
            const radius = (developed ? (u.country === selected ? 3.05 : 2.18) : 1.87) + Math.floor(i / 6);
            const center = lands[u.country];
            const angle = stack
              ? Math.atan2(center.y - a.y, shortestX(center.x - a.x))
              : (i * Math.PI) / 3 + 0.68;
            ux += (Math.cos(angle) * sz * radius) / k;
            uy += (Math.sin(angle) * sz * radius) / k;
          }
          this.piece(
            u.type === 'infantry' ? 'soldier' : u.type,
            ux,
            uy,
            sz,
            rot,
            s.factions[u.owner].color,
            m ? time * 5 : 0,
            u.type === 'jet' ? 23 : 0,
          );
          const [a1, baseY] = this.screen(ux, uy);
          const b1 = baseY - (u.type === 'jet' ? 23 * (this.table ? Math.sin(v.tilt) : 1) : 0);
          if (!off(a1, b1, w, h)) {
            const by = b1 + sz * (u.type === 'infantry' ? 0.16 : 0.33);
            const body = [u.id, a1, b1 - sz * 0.23, Math.max(14, sz * 0.48)];
            const tag = [u.id, a1, by, clamp(sz * 0.36, 10, 24)];
            if (stack) {
              body.push(stack);
              tag.push(stack);
            }
            if (!u.owner && !m && !u.transit) {
              this.groups.push(body);
              this.bars.push(tag);
            } else this.unitTags.push(body, tag);
            bars.push([u, a1, by, sz, stack, busy]);
            busy.push([a1, b1 - sz * 0.14, sz * 0.49, sz * 0.64 + 6]);
            if (!m && !this.data.moving)
              this.markers.push([u.country, a1 - sz / 2, b1 - sz * 0.8, a1 + sz / 2, b1 + sz * 0.25]);
          }
        }
      }
      if (this.order?.ok)
        for (const [from, to] of this.order.paths)
          this.trail(this.cap(from), this.cap(to), '#72ffde', time, 2.5);
      for (const id of this.destinationIds()) {
        const b = this.cap(id),
          [x, y] = this.screen(b.x, b.y);
        this.destination(id, x, y, clamp(k * 1.35, 8, 19), time);
      }
      for (const bar of bars) this.unitBar(...bar);
      this.borderBadges((p) => this.screen(p.x, p.y), busy, fits);
    }
    const base = lands[selected];
    if (!bordersOnly && !moving && !regions && k >= 2)
      for (const n of s?.countries[selected].built.includes('harbor')
        ? S.harborRoutes(selected)
        : base.seaNeighbors) {
        const start = this.cap(selected),
          end = this.cap(n);
        this.trail(start, end, '#c4ecf3aa', time);
        if (k >= 5) {
          const f = 0.52 + Math.sin(time * 0.19) * 0.16;
          const x = wrapX(start.x + shortestX(end.x - start.x) * f),
            y = start.y + (end.y - start.y) * f;
          if (!lands.some((l) => hit.isPointInPath(paths[l.id], wrapX(x), y, 'evenodd')))
            this.piece(
              'ship',
              x,
              y,
              clamp(k * 2.7, 23, 56),
              Math.atan2(shortestX(end.x - start.x), end.y - start.y),
              this.color(base),
            );
        }
      }
    const named = drawFacilities(this, (cap) => this.screen(cap.x, cap.y), busy, fits, flags);
    if (layer === 'Regions') paintNames(this, write, fits, busy);
    for (const n of ordered) {
      if ((regions && k >= 7) || named.has(n.id)) continue;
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
    if (layer !== 'Regions') paintNames(this, write, fits, busy);
    if (bordersOnly) return;
    for (const [name, u, b] of waters) {
      const [x, y] = this.screen(u, b, 0);
      if (k < 2 || off(x, y, w, h) || !fits(x, y, name.length * 5, 11)) continue;
      g.letterSpacing = '2px';
      write(name, x, y, 'italic 13px Georgia', '#c0e8f4b3', '#0b354480', 2);
      g.letterSpacing = '0px';
    }
  }
}
