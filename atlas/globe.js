import * as T from 'three';
import { globeScreen, shortestX, groupUnits, unitSlot } from './projections.mjs';
import { paintPlaces } from './places.js';
import { drawFacilities } from './facility-markers.js';

const tau = Math.PI * 2;
const canvas = () => document.createElement('canvas');
const sky = '#071623';
const star = (n) => Math.abs(Math.sin(n * 8.916 + 0.53) * 753.976) % 1;
const clamp = (n, l, h) => Math.max(l, Math.min(h, n));

// One orthographic projection drives the actual 3D sphere, its annotation
// layer, picking and the CPU fallback. Reuse the table's WebGL context.
function sphere(texture) {
  const scene = new T.Scene();
  scene.background = new T.Color(sky);
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 10);
  camera.position.z = 3;
  const mesh = new T.Mesh(
    new T.SphereGeometry(1, 192, 128, -Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { atlas: { value: texture } },
      vertexShader: `
        varying vec2 pos;
        varying vec3 here;
        void main(){
          pos=uv;
          here=normalMatrix*normal;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        uniform sampler2D atlas;
        varying vec2 pos;
        varying vec3 here;
        void main(){
          vec3 n=normalize(here);
          vec3 paint=texture2D(atlas,pos).rgb;
          float light=dot(n,vec3(-.36,.55,.75));
          float edge=1.-clamp(n.z,0.,1.);
          float glow=.42*pow(edge,3.5)+.30*pow(edge,15.);
          vec3 color=paint*(.69+.46*light)+glow*vec3(.45,.84,1.);
          gl_FragColor=vec4(color,1.);
        }`,
    }),
  );
  scene.add(mesh);
  return (renderer, { w, h }, { cx, cy, r, lat, lon }) => {
    Object.assign(camera, { left: -cx / r, right: (w - cx) / r, top: cy / r, bottom: (cy - h) / r });
    camera.updateProjectionMatrix();
    mesh.rotation.set(lat, -lon, 0, 'XYZ');
    renderer.render(scene, camera);
  };
}

// The campaign's land paths stop above Antarctica. Trace ice from the full
// latitude range of the bundled elevation image. It is scenery only.
function ice(heights) {
  const p = canvas();
  p.width = 2160;
  p.height = 180;
  const g = p.getContext('2d');
  g.drawImage(heights, 0, -900);
  const im = g.getImageData(0, 0, p.width, p.height),
    d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const value = d[i],
      h = Math.min(1, value / 122);
    d[i] = 171 + 75 * h;
    d[i + 1] = 200 + 50 * h;
    d[i + 2] = 217 + 36 * h;
    d[i + 3] = Math.min(255, value * 16);
  }
  g.putImageData(im, 0, 0);
  return p;
}

export class Globe {
  constructor(art) {
    this.art = art;
    this.polar = ice(art.heights);
    this.base = canvas();
    this.paint = canvas();
    this.texture = new T.CanvasTexture(this.paint);
    this.texture.wrapS = T.RepeatWrapping;
    this.texture.anisotropy = 2;
    this.drawSphere = sphere(this.texture);
  }
  paintBase(map, width) {
    const { lands, paths, outlines, other, lakes, earth } = this.art;
    const { layer } = map.data;
    const terrain = layer === 'Terrain';
    const p = this.base;
    p.width = width;
    p.height = width / 2;
    const g = p.getContext('2d');
    const top = (p.height * 5) / 180,
      h = (p.height * 152) / 180;
    g.fillStyle = '#103557';
    g.fillRect(0, 0, width, p.height);
    g.globalAlpha = 0.34;
    g.drawImage(earth, 0, top, width, h);
    g.globalAlpha = 1;
    // Blend the cropped relief into polar water, avoiding a hard latitude seam.
    for (const y of [top, top + h]) {
      const fade = g.createLinearGradient(0, y, 0, y + (y === top ? 1 : -1) * p.height * 0.05);
      fade.addColorStop(0, '#103557');
      fade.addColorStop(1, '#10355700');
      g.fillStyle = fade;
      g.fillRect(0, y - 1, width, 2);
      g.fillRect(0, y, width, (y === top ? 1 : -1) * p.height * 0.05);
    }
    g.drawImage(this.polar, 0, (p.height * 5) / 6, width, p.height / 6);
    g.save();
    g.translate(0, top);
    g.scale(width / 1000, h / 540);
    g.lineJoin = 'round';
    g.fillStyle = '#99aa91';
    g.fill(other, 'evenodd');
    // Keep natural relief legible underneath political colors.
    g.globalAlpha = terrain ? 0.1 : 0.83;
    for (const n of lands) {
      g.fillStyle = map.color(n);
      g.fill(paths[n.id], 'evenodd');
    }
    g.globalAlpha = 1;
    if (terrain) {
      g.globalAlpha = 0.77;
      g.drawImage(earth, 0, 0, 1000, 540);
      g.globalAlpha = 1;
    }
    if (layer === 'Regions') paintPlaces(g, lands, paths, [0, 0, 1000, 540], 6, map.data);
    g.lineWidth = 0.43;
    g.strokeStyle = '#193247bb';
    for (const outline of outlines) g.stroke(outline);
    g.fillStyle = '#265370';
    g.fill(lakes, 'evenodd');
    g.restore();
    if (map.data.bordersOnly || layer === 'Defense' || layer === 'Buildings') return;
    g.lineWidth = width / 3300;
    g.strokeStyle = '#e7ffff24';
    g.beginPath();
    for (let i = 1; i < 24; i++) {
      g.moveTo((width * i) / 24, 0);
      g.lineTo((width * i) / 24, p.height);
      if (i < 12) {
        g.moveTo(0, (p.height * i) / 12);
        g.lineTo(width, (p.height * i) / 12);
      }
    }
    g.stroke();
  }
  repaint(map) {
    const { selected, layer, quality, front, spot } = map.data;
    const { lands, outlines, paths } = this.art;
    const p = this.paint;
    const width = quality === 'low' ? 1536 : quality === 'high' ? 4096 : 3072;
    // Picking a new target changes the ring, not every state boundary.
    const key = [width, layer, map.data.bordersOnly, spot?.id, lands.map((n) => map.color(n)).join('')].join(
      '|',
    );
    if (this.baseKey !== key) {
      this.paintBase(map, width);
      this.baseKey = key;
    }
    if (width !== p.width) {
      this.texture.dispose();
      p.width = width;
      p.height = width / 2;
    }
    const g = p.getContext('2d', { willReadFrequently: !map.table });
    g.drawImage(this.base, 0, 0);
    g.save();
    g.translate(0, (p.height * 5) / 180);
    g.scale(width / 1000, (p.height * 152) / 180 / 540);
    g.lineJoin = 'round';
    const nearby = (layer === 'Defense' || layer === 'Buildings') && !map.data.moving ? [] : front;
    for (const id of new Set([...nearby, selected, ...map.destinationIds()])) {
      const planned = map.data.target === id,
        active = selected === id;
      g.strokeStyle = planned
        ? '#65ffce'
        : map.contested.has(id)
          ? '#ff9865'
          : map.data.moving && front.includes(id)
            ? '#a2f8eb'
            : active
              ? '#ffe393'
              : '#fff3cc';
      g.lineWidth = active || planned ? 1.18 : 0.62;
      g.stroke(outlines[id]);
      if (active || planned) {
        g.fillStyle = planned ? '#63ffd354' : '#ffe08838';
        g.fill(paths[id], 'evenodd');
      }
    }
    g.restore();
    this.texture.needsUpdate = true;
    this.pixels = map.table ? null : g.getImageData(0, 0, p.width, p.height).data;
  }
  // For machines with WebGL disabled, raycast a bounded buffer only when
  // the camera or world has changed. Labels remain sharp at screen resolution.
  software(map, view) {
    const g = map.flat,
      { w, h } = map.v,
      { r, cx, cy, c, s, x } = view;
    const scale = Math.min(1, 850 / w, 650 / h);
    const out = (this.buffer ??= canvas());
    const ow = (out.width = Math.ceil(w * scale)),
      oh = (out.height = Math.ceil(h * scale));
    const ctx = out.getContext('2d'),
      im = ctx.createImageData(ow, oh);
    const from = this.pixels,
      to = im.data;
    const u = this.paint.width,
      v = this.paint.height;
    for (let row = 0; row < oh; row++) {
      const dy = (cy - (row + 0.5) / scale) / r;
      if (Math.abs(dy) > 1) continue;
      const span = r * Math.sqrt(1 - dy * dy);
      const end = Math.min(ow, Math.round((cx + span) * scale));
      for (let col = Math.max(0, Math.round((cx - span) * scale)); col < end; col++) {
        const dx = ((col + 0.5) / scale - cx) / r,
          z = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));
        const lat = Math.asin(clamp(dy * c + z * s, -1, 1));
        const i = Math.floor(u * ((1 + x / 1000 + Math.atan2(dx, z * c - dy * s) / tau) % 1));
        const j = Math.min(v - 1, Math.floor(v * (0.5 - lat / Math.PI)));
        const pi = 4 * (i + j * u),
          po = 4 * (col + row * ow);
        const light = 0.69 + 0.46 * (-0.36 * dx + 0.55 * dy + 0.75 * z);
        const glow = 150 * (1 - z) ** 4;
        to[po] = from[pi] * light + glow * 0.45;
        to[po + 1] = from[pi + 1] * light + glow * 0.84;
        to[po + 2] = from[pi + 2] * light + glow;
        to[po + 3] = 255;
      }
    }
    ctx.putImageData(im, 0, 0);
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.drawImage(out, 0, 0, ow / scale, oh / scale);
  }
  render(map, view, time, part) {
    const { w, h } = map.v,
      g = map.ctx;
    const { cx, cy, r } = view;
    if (map.dirty) this.repaint(map);
    const key = [cx, cy, r, view.x, view.y].join();
    if (map.dirty || map.changed || this.last !== key) {
      if (map.table) this.drawSphere(map.table.renderer, map.v, view);
      else this.software(map, view);
      this.last = key;
    }
    g.clearRect(0, 0, w, h);
    g.save();
    // Star field and the thin atmosphere sit outside the projected limb.
    for (let i = 0; i < 360; i++) {
      const x = star(i) * w,
        y = star(i + 801) * h;
      if ((x - cx) ** 2 + (y - cy) ** 2 < (r + 3) ** 2) continue;
      const size = star(i + 511) * 1.45 + 0.45;
      g.fillStyle = i % 8 ? '#aacdef76' : '#f4efdcbd';
      g.fillRect(x, y, size, size);
    }
    const halo = g.createRadialGradient(cx, cy, r - 1, cx, cy, r + Math.min(92, r * 0.22));
    halo.addColorStop(0, '#72d2ff70');
    halo.addColorStop(0.15, '#53b2ea37');
    halo.addColorStop(1, '#2d9ded00');
    g.fillStyle = halo;
    g.beginPath();
    g.rect(0, 0, w, h);
    g.arc(cx, cy, r, 0, tau);
    g.fill('evenodd');
    g.lineWidth = 1.15;
    g.strokeStyle = '#a5ddf7aa';
    g.beginPath();
    g.arc(cx, cy, r, 0, tau);
    g.stroke();
    map.markers = [];
    map.groups = [];
    map.targets = [];
    map.pins = [];
    this.labels(map, view, map.data.motion ? time : 0, part);
    g.restore();
  }
  labels(map, view, time, part) {
    const { s, selected, moving } = map.data;
    const front =
      (map.data.layer === 'Defense' || map.data.layer === 'Buildings') && !moving ? [] : map.data.front;
    const { shapes, flags, lands } = this.art;
    const { w, h } = map.v;
    const g = map.ctx;
    const visible = ([x, y, z]) => z > 0.06 && x > -6 && x < w + 6 && y > -6 && y < h + 6;
    const project = (p) => globeScreen(view, p.x, p.y);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const busy = [];
    const fits = (x, y, a, b) =>
      !busy.some(([i, j, k, l]) => Math.abs(i - x) < a + k && Math.abs(j - y) < b + l);
    const circle = (x, y, r, color, border = '#0e2435') => {
      g.beginPath();
      g.arc(x, y, r, 0, tau);
      g.fillStyle = color;
      g.fill();
      g.lineWidth = 1.6;
      g.strokeStyle = border;
      g.stroke();
    };
    const link = (from, to, color) => {
      const a = map.cap(from),
        b = map.cap(to);
      const at = (t) => globeScreen(view, a.x + shortestX(b.x - a.x) * t, a.y + (b.y - a.y) * t);
      g.beginPath();
      let open = false;
      for (let i = 0; i <= 32; i++) {
        const [x, y, z] = at(i / 32);
        if (z > 0) {
          if (open) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        open = z > 0;
      }
      g.setLineDash([5, 4]);
      g.lineDashOffset = -time * 12;
      g.lineWidth = color ? 3 : 2.5;
      g.save();
      g.strokeStyle = '#10222a9c';
      g.lineWidth += 2;
      g.stroke();
      g.restore();
      g.strokeStyle = color || '#86ffde';
      g.stroke();
      g.setLineDash([]);
      return at;
    };
    if (s) {
      if (!map.data.bordersOnly && !map.data.moving && s.countries[selected].built.includes('harbor'))
        for (const to of AtlasStrategy.harborRoutes(selected)) link(selected, to, '#c4ecf3aa');
      if (map.order?.ok) for (const [a, b] of map.order.paths) link(a, b);
      for (const id of map.destinationIds()) {
        const pt = project(map.cap(id));
        if (visible(pt)) map.destination(id, pt[0], pt[1], clamp(view.r / 37, 7, 14), time);
      }
      const columns = [];
      for (const units of groupUnits(s.units)) {
        const u = units[0],
          m = u.move;
        const point = m
          ? link(
              m.from,
              m.to,
              s.factions[u.owner].color,
            )(clamp((s.day + part - m.start) / (m.end - m.start), 0, 1))
          : project(map.cap(u.country));
        if (visible(point)) columns.push({ units, point });
      }
      // Preserve room for troop controls and building markers before names
      // compete for the space. A shared journey gets a single dashed trail.
      const selectedPos = project(map.cap(selected));
      const reserved =
        visible(selectedPos) && !(map.data.layer === 'Buildings' && map.developed.has(selected));
      if (reserved) busy.push([selectedPos[0], selectedPos[1] - 23, 72, 14]);
      for (const [id, x, y, r] of map.targets) busy.push([x, y, r, r]);
      columns.sort((a, b) => a.units[0].owner - b.units[0].owner);
      for (const { units, point } of columns) this.troops(map, view, point, units, busy, fits);
      map.borderBadges(project, busy, fits);
      if (reserved) busy.shift();
    }
    const named = drawFacilities(map, project, busy, fits, flags, view.r);
    const important = (n) =>
      n.id === selected ? 4 : s?.factions[s.owners[n.id]]?.home === n.id ? 3 : front.includes(n.id) ? 2 : 1;
    const order = lands
      .slice()
      .sort((a, b) => important(b) - important(a) || shapes[b.id].size - shapes[a.id].size);
    for (const n of order) {
      const id = n.id;
      if (named.has(id)) continue;
      const owner = s?.factions[s.owners[id]],
        home = owner?.home === id,
        active = id === selected;
      const prominent = active || home;
      const nearby = front.includes(id);
      const where = project(prominent || nearby ? map.cap(id) : n);
      if (!visible(where)) continue;
      const [x, y, z] = where;
      const reach = ((shapes[id].size * view.r * tau) / 1000) * Math.sqrt(z);
      if (!prominent && !nearby && reach < 32) continue;
      if (!active && !nearby && !fits(x, y, 6, 6)) continue;
      const title = map.name(id);
      g.font = prominent ? '800 13px Manrope' : '700 11.5px Manrope';
      const tw = g.measureText(title).width / 2;
      if (!prominent && !nearby && reach < tw * 1.66) continue;
      const half = tw + (prominent ? 22 : 4),
        height = prominent ? 14 : 9;
      let labelX = x,
        mid = prominent ? y - 23 : nearby ? y - (moving ? 20 : 13) : y;
      if (active) {
        // Give moving groups first claim on the space above a capital.
        // Connect a displaced nameplate to its true geographic pin.
        const position = this.nameplate(x, y, half, w, h, fits);
        if (position) {
          [labelX, mid] = position;
          if (labelX !== x || mid !== y - 23) {
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(labelX, mid);
            g.strokeStyle = '#0e2435';
            g.lineWidth = 3;
            g.stroke();
            g.strokeStyle = '#ffe29b';
            g.lineWidth = 1.3;
            g.stroke();
          }
        }
      }
      if (prominent || nearby) {
        circle(x, y, active ? 5 : 3.5, owner?.color || '#ffe491', moving && nearby ? '#74ffcb' : '#102438');
        map.markers.push([id, x - 6, y - 6, x + 6, y + 6]);
      }
      if (!active && !fits(x, mid, half, height)) continue;
      if (prominent) {
        g.beginPath();
        g.roundRect(labelX - half, mid - 12, half * 2, 24, 6);
        g.fillStyle = '#102333ed';
        g.fill();
        g.strokeStyle = active ? '#ffe29b' : owner.color;
        g.lineWidth = 1.2;
        g.stroke();
        if (flags[id].naturalWidth) g.drawImage(flags[id], labelX - half + 6, mid - 6.5, 18, 13);
      } else {
        g.lineWidth = 3;
        g.strokeStyle = '#102333cb';
        g.strokeText(title, labelX, mid);
      }
      g.fillStyle = active ? '#ffdf8c' : '#fff9e8';
      g.fillText(title, labelX + (prominent ? 10 : 0), mid);
      busy.push([labelX, mid, half + 5, height + 1]);
      map.markers.push([id, labelX - half, mid - height, labelX + half, mid + height]);
    }
  }

  nameplate(x, y, half, w, h, fits) {
    const clear = (cx, cy) =>
      cx - half > 4 && cx + half < w - 4 && cy > 16 && cy < h - 16 && fits(cx, cy, half + 3, 15);
    if (clear(x, y - 23)) return [x, y - 23];
    // The closer side of the anchor is ideal. In crowded areas use
    // progressively wider offsets, favoring positions inside the viewport.
    for (const d of [31, 54, 80, 112, 150]) {
      for (const [dx, dy] of [
        [0, d],
        [half + d, 0],
        [-half - d, 0],
        [0, -d],
        [half + d, d],
        [-half - d, d],
        [half + d, -d],
        [-half - d, -d],
      ]) {
        if (clear(x + dx, y + dy)) return [x + dx, y + dy];
      }
    }
    return null;
  }

  troops(map, view, [x, y], units, busy, fits) {
    const u = units[0],
      g = map.ctx;
    const { s, moving } = map.data;
    const own = u.owner === 0,
      color = s.factions[u.owner].color;
    const compact = !own && !u.move && view.r < 580;
    const stack = map.unitStack(units);
    const n = compact || stack ? 1 : units.length;
    const size = own ? clamp(16 + (view.r - 300) / 135, 16, 22) : 11;
    const radius = (u.move ? 0.87 : 1) * size;
    const gap = radius * 2 + 5,
      cols = Math.min(6, Math.max(4, Math.ceil(Math.sqrt(n))));
    const hw = stack ? 26 : (gap * Math.min(cols, n)) / 2,
      hh = (gap * Math.ceil(n / cols)) / 2 + (stack ? 12 : 0);
    const below = hh + 10,
      side = hw + 14;
    // Keep a stack together while moving it clear of the active nameplate,
    // other groups and project icons. Never drop a selectable group.
    const options = [
      [0, below],
      [side, below],
      [-side, below],
      [0, below + 30],
      [side, 0],
      [-side, 0],
      [0, -hh - 42],
      [side, -below],
      [-side, -below],
    ];
    let dx, dy;
    if (u.move) {
      // On short hops keep both endpoint markers visible below the traveling
      // group. A stem ties the raised pieces to their position on the trail.
      const screen = (id) => {
        const p = map.cap(id);
        return globeScreen(view, p.x, p.y);
      };
      const a = screen(u.move.from),
        b = screen(u.move.to);
      dx = 0;
      dy = Math.hypot(a[0] - b[0], a[1] - b[1]) < 80 ? -hh - 14 : 0;
    } else {
      [dx, dy] = options.find(([a, b]) => fits(x + a, y + b, hw, hh)) || options[0];
    }
    if (dx || dy) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + dx, y + dy);
      g.lineWidth = 2.7;
      g.strokeStyle = '#102232';
      g.stroke();
      g.lineWidth = 1;
      g.strokeStyle = color;
      g.stroke();
    }
    busy.push([x + dx, y + dy, hw + 2, hh + (own ? 6 : 2)]);
    for (let i = 0; i < n; i++) {
      const unit = units[i],
        selected = stack ? stack.selected : moving?.includes(unit.id);
      const [ox, oy] = unitSlot(i, n, gap, cols);
      const tx = x + dx + ox,
        ty = y + dy + oy + (stack ? 12 : 0);
      g.save();
      g.beginPath();
      g.arc(tx, ty, radius, 0, tau);
      g.fillStyle = selected ? '#a7ebd9' : own ? '#d5d9cd' : '#a4b8be';
      g.shadowColor = '#08151cdd';
      g.shadowBlur = 4;
      g.shadowOffsetY = 2;
      g.fill();
      g.shadowBlur = 0;
      g.shadowOffsetY = 0;
      const ring = own ? 3.7 : 3.2;
      g.strokeStyle = '#081b28';
      g.lineWidth = ring + 3;
      g.stroke();
      g.strokeStyle = '#ffffffbe';
      g.lineWidth = ring + 1;
      g.stroke();
      g.strokeStyle = color;
      g.lineWidth = ring;
      g.stroke();
      map.sprite(unit.type === 'infantry' ? 'soldier' : unit.type, tx, ty, radius * 1.56);
      if (own) {
        map.unitTrim(
          tx,
          ty + radius + 1,
          tx + 0.72 * radius,
          ty - 0.72 * radius,
          selected,
          stack?.assigned ?? map.duty.has(unit.id),
        );
      } else if (!stack && compact && units.length > 1) {
        const bx = tx + 0.7 * radius,
          by = ty - 0.69 * radius;
        g.beginPath();
        g.arc(bx, by, 7, 0, tau);
        g.fillStyle = '#ffe9aa';
        g.fill();
        g.fillStyle = '#092433';
        g.font = '900 10px Manrope';
        g.fillText(String(units.length), bx, by);
      }
      const marker = [unit.id, tx, ty, radius + 2];
      if (stack) {
        marker.push(stack);
        map.stackCount(unit, stack, tx, ty - radius - 12, busy);
      }
      if (own && !unit.move && !unit.transit) map.groups.push(marker);
      else {
        map.unitTags.push(marker);
        if (!moving && !unit.move)
          map.markers.push([unit.country, tx - radius, ty - radius, tx + radius, ty + radius]);
      }
      g.restore();
    }
  }
}
