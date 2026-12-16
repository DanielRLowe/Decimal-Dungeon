import { bindNavigation } from './navigation.mjs';
import * as T from 'three';

import { facilityIcon } from './facilities.js';
import { makeLandmark } from './city-landmarks.js';
import { makeProject } from './city-projects.js';
import { projectSites } from './city-sites.js';
import { clean } from './places.js';

// Each city uses local metric coordinates. A transparent 3D building layer
// shares an orthographic camera with the streets and the label canvases.
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const makePath = (rings) => {
  const p = new Path2D();
  for (const ring of rings) {
    p.moveTo(ring[0], ring[1]);
    for (let j = 2; j < ring.length; j += 2) p.lineTo(ring[j], ring[j + 1]);
  }
  return p;
};
const bounds = (line) => {
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (let i = 0; i < line.length; i += 2) {
    l = Math.min(l, line[i]);
    r = Math.max(r, line[i]);
    t = Math.min(t, line[i + 1]);
    b = Math.max(b, line[i + 1]);
  }
  return { l, t, r, b };
};
const visible = (p, rect) => p.l <= rect.r && p.r >= rect.l && p.t <= rect.b && p.b >= rect.t;

// Local classic scripts work from Safari file URLs without a fetch or server.
// At most one city is open. Clear the payload as soon as the viewer owns it.
export function loadCity(code) {
  return new Promise((resolve, reject) => {
    if (code !== 'KNOX' && !/^[A-Z]{3}$/.test(code)) return reject(Error('Unknown city'));
    const key = code === 'KNOX' ? 'KnoxvilleMap' : 'AtlasCityData';
    const script = document.createElement('script');
    script.src = code === 'KNOX' ? 'atlas-ui/knoxville.js' : 'atlas-ui/cities/' + code + '.js';
    script.onload = script.onerror = () => {
      const db = globalThis[key];
      delete globalThis[key];
      script.remove();
      if (!db || (code !== 'KNOX' && db.code !== code)) reject(Error('Missing local city file'));
      else resolve(db);
    };
    document.head.append(script);
  });
}
function disposeModel(group) {
  group?.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
  group?.removeFromParent();
}
function sunsphere() {
  // The 1982 World's Fair tower has a gold observation deck high above its base.
  const tower = new T.Group();
  const shaft = new T.Mesh(
    new T.CylinderGeometry(4.2, 5.7, 64, 12),
    new T.MeshStandardMaterial({ color: 0x618a91 }),
  );
  shaft.position.y = 32;
  const sphere = new T.Mesh(
    new T.SphereGeometry(12, 24, 16),
    new T.MeshStandardMaterial({ color: 0xffbe39, roughness: 0.24, flatShading: true }),
  );
  sphere.position.y = 69;
  tower.add(shaft, sphere);
  return { model: tower, height: 81, radius: 12 };
}
function cityScene(canvas, buildings, landmark) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 220000);
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true });
  if (landmark) {
    landmark.model.position.set(landmark.pos[0], 0, landmark.pos[1]);
    scene.add(landmark.model);
  }
  const sun = new T.DirectionalLight(0xfff3db, 2.7);
  sun.position.set(-1, 2, 1);
  scene.add(sun, new T.HemisphereLight(0xffffff, 0xffdb93, 1.6));
  const models = new Map();
  const cells = new Map();
  for (const item of buildings) {
    const key = Math.floor(item.l / 680) + ',' + Math.floor(item.t / 680);
    if (!cells.has(key)) cells.set(key, { l: item.l, r: item.r, t: item.t, b: item.b, items: [] });
    const c = cells.get(key);
    c.items.push(item);
    c.l = Math.min(item.l, c.l);
    c.r = Math.max(item.r, c.r);
    c.t = Math.min(item.t, c.t);
    c.b = Math.max(item.b, c.b);
  }
  function build(chunk) {
    const pos = [],
      colors = [];
    for (const building of chunk.items) {
      if (building.hidden) continue;
      const { rings, height, palette } = building;
      const outlines = rings.map((coords) => {
        const ring = [];
        for (let i = 0; i < coords.length; i += 2) ring.push(new T.Vector2(coords[i], coords[i + 1]));
        return ring;
      });
      const triangles = T.ShapeUtils.triangulateShape(outlines[0], outlines.slice(1)),
        points = outlines.flat();
      const ceiling = new T.Color(palette),
        sides = new T.Color(height >= 24 ? '#77909c' : '#9b8b79');
      const h = height;
      for (const face of triangles)
        for (const index of face) {
          const p = points[index];
          pos.push(p.x, h, p.y);
          colors.push(ceiling.r, ceiling.g, ceiling.b);
        }
      for (const ring of outlines) {
        let a = ring.at(-1);
        for (const b of ring) {
          const dx = b.x - a.x,
            dy = b.y - a.y,
            l = Math.max(1, Math.hypot(dx, dy));
          const light = 0.68 + 0.58 * Math.abs((0.5 * dx + dy) / l);
          pos.push(a.x, 0, a.y, b.x, 0, b.y, b.x, h, b.y, a.x, 0, a.y, b.x, h, b.y, a.x, h, a.y);
          for (const br of [0.65, 0.65, 1, 0.65, 1, 1]) {
            colors.push(sides.r * light * br, sides.g * light * br, sides.b * light * br);
          }
          a = b;
        }
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    chunk.mesh = new T.Mesh(geo, material);
    scene.add(chunk.mesh);
  }
  return {
    setProjects(projects, color, changedSites) {
      for (const [key, old] of models)
        if (!projects.some((p) => p.key === key && p.progress === old.progress && color === old.color)) {
          disposeModel(old.model);
          models.delete(key);
        }
      for (const p of projects) {
        if (!models.has(p.key)) {
          const model = makeProject(p.key, p.progress, color);
          model.position.set(p.pos[0], 0, p.pos[1]);
          scene.add(model);
          models.set(p.key, { model, progress: p.progress, color });
        }
        p.height = models.get(p.key).model.userData.height;
      }
      if (changedSites)
        for (const c of cells.values()) {
          if (!c.mesh || !c.items.some((p) => changedSites.has(p))) continue;
          c.mesh.geometry.dispose();
          scene.remove(c.mesh);
          c.mesh = null;
        }
    },
    draw(v, rect) {
      const show = v.tilt > 0 && v.k > 0.115;
      if (landmark) landmark.model.visible = show;
      for (const { model } of models.values()) model.visible = show;
      for (const c of cells.values()) {
        const active = v.tilt > 0 && v.k > 0.115 && visible(c, rect);
        if (active && !c.mesh) build(c);
        if (c.mesh) c.mesh.visible = active;
      }
      const { w, h, x, y, k, az, tilt } = v;
      if (canvas.width !== Math.round(w * v.dpr) || canvas.height !== Math.round(h * v.dpr))
        renderer.setSize(Math.round(w * v.dpr), Math.round(h * v.dpr), false);
      Object.assign(camera, { left: -w / 2 / k, right: w / 2 / k, top: h / 2 / k, bottom: -h / 2 / k });
      camera.position.set(
        x + 100000 * Math.sin(az) * Math.sin(tilt),
        100000 * Math.cos(tilt),
        y + 100000 * Math.cos(az) * Math.sin(tilt),
      );
      camera.up.set(-Math.sin(az) * Math.cos(tilt), Math.sin(tilt), -Math.cos(az) * Math.cos(tilt));
      camera.lookAt(x, 0, y);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    },
    dispose() {
      disposeModel(landmark?.model);
      for (const { model } of models.values()) disposeModel(model);
      for (const c of cells.values()) c.mesh?.geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

function cityData(db) {
  const buildings = db.buildings.map(([measured, ...rings], i) => {
    const box = bounds(rings[0]);
    const height = measured || ((box.r - box.l) * (box.b - box.t) > 1100 ? 13 : 6) + ((i * 53) % 5);
    return {
      ...box,
      rings,
      height,
      palette: height >= 24 ? '#bad1d6' : ['#e9d9be', '#e4d1b8', '#ded6c7', '#eedfc8'][i % 4],
    };
  });
  const land = db.land.map(([type, ...rings]) => ({ type, rings, ...bounds(rings[0]) }));
  const roads = db.roads
    .map(([rank, name, line]) => ({ rank, name, line, ...bounds(line) }))
    .sort((a, b) => a.rank - b.rank);
  return { roads, land, buildings };
}

const knoxSights = [
  'Market Square',
  'Sunsphere',
  'Neyland Stadium',
  'Old City',
  'University of Tennessee, Knoxville',
  'Ijams Nature Center',
  'Tennessee Theatre',
  'Knoxville Museum of Art',
  'Volunteer Landing',
  "World's Fair Park",
  'Knoxville Convention Center',
  'Thompson-Boling Arena',
  'West Town Mall',
  'Lakeshore Park',
  'Knoxville Botanical Garden and Arboretum',
  'Knoxville College',
  'Krutch Park',
  'Cal Johnson Park',
];
const feature = (p) => (p.path ??= makePath(p.rings || [p.line]));
const lightRoof = '#dfcfb3';
export function openCity({
  code,
  db,
  game,
  country,
  icon,
  btn,
  sq,
  html,
  quality,
  controls,
  allow3D,
  onClose,
}) {
  const knox = code === 'KNOX',
    city = cityData(db);
  const name = knox ? 'Knoxville' : db.name;
  const home = knox ? [-245, 498] : [0, 0];
  const sights = knox ? knoxSights : Object.keys(db.poi);
  const special = knox ? 'Sunsphere' : sights[0];
  const landmark = knox ? sunsphere() : makeLandmark(code);
  if (landmark) {
    landmark.pos = db.poi[special];
    const [x, y] = landmark.pos;
    for (const p of city.buildings) {
      p.monument =
        Math.hypot((p.l + p.r) / 2 - x, (p.t + p.b) / 2 - y) < landmark.radius ||
        (x >= p.l && x <= p.r && y >= p.t && y <= p.b && p.r - p.l < landmark.radius * 3);
      p.hidden = p.monument;
    }
  }
  const sites = game ? projectSites(db) : {};
  let projects = [],
    modelKey = '';
  const [west, north, east, south] = db.bounds;
  const dialog = document.createElement('dialog');
  dialog.id = 'local-atlas';
  dialog.setAttribute('aria-label', name + ' city explorer');
  const local = (key, text) => btn(key, text, 'secondary');
  dialog.innerHTML = `<header><div class="row">${icon('MapPinned')}<h2>${html(name)}</h2><span class="eyebrow">${html(country)}</span></div>
 <div class="local-find"><input type="search" aria-label="Find a street or landmark" placeholder="Find a street or landmark" autocomplete="off"><div class="glass" hidden></div></div>
 <div class="city-command"></div>
 ${btn('exit', icon('ArrowLeft') + ' World map', 'secondary')}</header>
 <section id="city-view">
 <canvas></canvas><canvas></canvas><canvas tabindex="0" aria-label="${html(name)}. Drag to pan. Hold Shift and drag to rotate or tilt. Pinch or use the zoom buttons."></canvas>
 <aside class="glass">${sq('in', 'Plus', 'Zoom in') + sq('out', 'Minus', 'Zoom out') + sq('flat', 'Map', 'Toggle overhead view') + sq('rotate', 'RotateCw', 'Turn map') + sq('home', 'Focus', 'Downtown') + sq('all', 'Maximize2', 'Full map of ' + name)}</aside>
 <div class="city-feature glass"><strong>${html(name)}</strong><small></small></div>
 <div class="city-project-panel glass" hidden></div><div class="city-project-status glass" hidden></div>
 <div class="local-scale"></div>
 <footer><span>Estimated heights where missing${knox ? '' : ' · Protomaps'}</span> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">ODbL</a></footer>
 </section>
 <nav>${
   local('home', 'Downtown') +
   sights
     .slice(0, 6)
     .map((s, i) => local('poi:' + i, html(knox && i === 4 ? 'UT Knoxville' : s)))
     .join('')
 }</nav>`;
  // Keep local actions separate from the world command dispatcher.
  document.getElementById('game').append(dialog);
  dialog.showModal();
  const [ground, gl, labels] = dialog.querySelectorAll('canvas'),
    g = ground.getContext('2d'),
    c = labels.getContext('2d');
  const view = dialog.querySelector('#city-view'),
    caption = dialog.querySelector('.city-feature strong'),
    info = dialog.querySelector('.city-feature small');
  const search = dialog.querySelector('input'),
    results = search.nextElementSibling;
  let engine;
  if (allow3D)
    try {
      engine = cityScene(gl, city.buildings, landmark);
    } catch {
      allow3D = false;
    }
  const v = {
    x: home[0],
    y: home[1],
    tilt: engine ? 0.68 : 0,
    az: 0,
    w: 0,
    h: 0,
    k: 0.43,
    dpr: Math.min(devicePixelRatio, quality === 'high' ? 2 : quality === 'low' ? 1 : 1.5),
  };
  let pin = null,
    activeRoad = '',
    frame = 0,
    selected = [],
    clicks = [],
    drag;
  const points = sights.filter((n) => db.poi[n]).map((n) => ({ name: n, pos: db.poi[n], type: 'Landmark' }));
  points.push(
    ...Object.entries(db.neighborhoods)
      .filter(([name]) => !sights.includes(name))
      .map(([name, pos]) => ({ name, pos, type: 'Neighborhood' })),
  );
  const streets = new Map();
  for (const road of city.roads) {
    if (!road.name || road.rank < 0) continue;
    const center = [(road.l + road.r) / 2, (road.t + road.b) / 2];
    const length = Math.hypot(road.r - road.l, road.b - road.t);
    if ((streets.get(road.name)?.length ?? -1) < length)
      streets.set(road.name, { name: road.name, pos: center, length, type: 'Street' });
  }
  const entries = [...points, ...streets.values()];
  const reset = () => {
    pin = null;
    updateStatus();
    activeRoad = '';
    caption.textContent = knox ? 'Downtown Knoxville' : name;
    Object.assign(v, {
      x: home[0],
      y: home[1],
      k: clamp(Math.max(v.w / (east - west), Math.min(v.w / 2920, v.h / 1650)), 0.15, 0.88),
      az: 0,
      tilt: engine ? 0.68 : 0,
    });
    update();
  };
  function size() {
    v.w = view.clientWidth;
    v.h = view.clientHeight;
    for (const canvas of [ground, labels]) {
      canvas.width = Math.round(v.w * v.dpr);
      canvas.height = Math.round(v.h * v.dpr);
    }
    update();
  }
  function position(x, y, h = 0) {
    const a = Math.cos(v.az),
      b = Math.sin(v.az);
    return [
      v.w / 2 + v.k * (a * (x - v.x) - b * (y - v.y)),
      v.h / 2 + v.k * ((b * (x - v.x) + a * (y - v.y)) * Math.cos(v.tilt) - h * Math.sin(v.tilt)),
    ];
  }
  function unproject(x, y) {
    const u = (x - v.w / 2) / v.k,
      d = (y - v.h / 2) / v.k / Math.cos(v.tilt);
    return [v.x + Math.cos(v.az) * u + Math.sin(v.az) * d, v.y - Math.sin(v.az) * u + Math.cos(v.az) * d];
  }
  function update() {
    v.x = clamp(v.x, db.bounds[0], db.bounds[2]);
    v.y = clamp(v.y, db.bounds[1], db.bounds[3]);
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function draw() {
    frame = 0;
    const { x, y, w, h, k, dpr, az, tilt } = v;
    const s = Math.sin(az),
      a = Math.cos(az),
      t = Math.cos(tilt);
    const rx = (Math.abs(a) * w + (Math.abs(s) * h) / t) / k / 2 + 300,
      ry = (Math.abs(s) * w + (Math.abs(a) * h) / t) / k / 2 + 300;
    const box = { l: x - rx, r: x + rx, t: y - ry, b: y + ry };
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    g.fillStyle = '#122b3b';
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(w / 2, h / 2);
    g.scale(k, k * t);
    g.rotate(az);
    g.translate(-x, -y);
    const [west, north, east, south] = db.bounds;
    g.beginPath();
    g.rect(west, north, east - west, south - north);
    g.clip();
    g.fillStyle = '#bbc4ad';
    g.fillRect(west, north, east - west, south - north);
    const land = city.land.filter((p) => visible(p, box));
    for (const [key, color] of [
      ['campus', '#c1b9a9'],
      ['green', '#71a47d'],
      ['water', '#307f9c'],
    ]) {
      g.fillStyle = color;
      for (const p of land)
        if (p.type === key) {
          g.fill(feature(p), 'evenodd');
          if (key === 'water') {
            g.strokeStyle = '#255e75';
            g.lineWidth = 1.4 / k;
            g.stroke(feature(p));
          }
        }
    }
    const roads = city.roads.filter((p) => visible(p, box) && (k > 0.065 || p.rank > 1 || p.rank < 0));
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const road of roads) {
      if (road.rank >= 0) break;
      g.strokeStyle = road.rank === -3 ? '#3787a4' : '#726c60';
      g.lineWidth = road.rank === -3 ? Math.max(1.2 / k, 5) : Math.max(0.85 / k, 3);
      if (road.rank === -2) g.setLineDash([6 / k, 4 / k]);
      g.stroke(feature(road));
      g.setLineDash([]);
    }
    const widths = [3, 6, 8, 11, 14, 16];
    for (const outer of [true, false]) {
      for (const r of roads) {
        if (r.rank < 0) continue;
        const major = r.rank >= 4;
        g.lineWidth =
          Math.max(r.rank === 5 ? 2.5 / k : major ? 1.8 / k : 0.75 / k, widths[r.rank]) +
          (outer ? (major ? 1.7 : 1.05) / k : 0);
        g.strokeStyle = outer
          ? major
            ? '#987e57'
            : '#acae99'
          : major
            ? '#f7ce7b'
            : r.rank === 0
              ? '#dbdfce'
              : '#fff7db';
        g.stroke(feature(r));
      }
    }
    if (activeRoad) {
      g.strokeStyle = '#e57433';
      g.lineWidth = 6 / k;
      for (const r of roads) if (r.name === activeRoad) g.stroke(feature(r));
    }
    if (k > 0.06)
      for (const p of city.buildings) {
        if (p.hidden || !visible(p, box)) continue;
        const shape = feature(p);
        if (k > 0.115 && tilt) {
          g.save();
          g.fillStyle = '#263b4147';
          g.translate(p.height * 0.42, p.height * 0.24);
          g.fill(shape, 'evenodd');
          g.restore();
        }
        g.fillStyle = tilt ? '#817d73' : lightRoof;
        g.fill(shape, 'evenodd');
        g.strokeStyle = '#786f6190';
        g.lineWidth = 0.8 / k;
        g.stroke(shape);
      }
    for (const p of projects) {
      g.fillStyle = '#425967';
      g.fillRect(p.pos[0] - 65, p.pos[1] - 65, 130, 130);
      g.strokeStyle = p.progress === 1 ? '#7acfd0' : '#ffd56b';
      g.lineWidth = 2 / k;
      g.strokeRect(p.pos[0] - 65, p.pos[1] - 65, 130, 130);
    }
    g.restore();
    if (engine) engine.draw(v, box);
    const taken = [];
    clicks = [];
    function label(name, pt, kind, rotation = 0, active = false) {
      const [xx, yy] = pt;
      const type = kind === 'Neighborhood',
        mark = kind === 'Landmark' || kind === 'Project' || active,
        water = kind === 'water';
      if (xx < 8 || yy < 12 || xx > w - 8 || yy > h - 10) return false;
      const top = yy - (mark ? 22 : 0);
      c.font = mark
        ? '800 13px Manrope'
        : type
          ? '800 12px Manrope'
          : water
            ? 'italic 16px Georgia'
            : '700 11px Manrope';
      const tw = c.measureText(name).width / 2 + 7;
      const ww = tw * Math.abs(Math.cos(rotation)) + 10,
        hh = tw * Math.abs(Math.sin(rotation)) + (mark ? 17 : 10);
      if (
        !active &&
        (xx < ww ||
          xx > w - ww ||
          taken.some(([cx, cy, bw, bh]) => Math.abs(cx - xx) < ww + bw && Math.abs(cy - top) < hh + bh))
      )
        return false;
      taken.push([xx, top, ww, hh]);
      c.save();
      c.translate(xx, top);
      c.rotate(rotation);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      if (mark) {
        c.fillStyle = active ? '#ffe2a0' : kind === 'Project' ? '#104f54' : '#122c3aee';
        c.strokeStyle = active ? '#493717' : '#f6d690';
        c.lineWidth = 1;
        c.beginPath();
        c.roundRect(-tw, -12, tw * 2, 24, 5);
        c.fill();
        c.stroke();
        c.beginPath();
        c.arc(0, 22, 4, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = active ? '#1b2a32' : '#fff2cb';
        clicks.push({ name, l: xx - ww, r: xx + ww, t: top - 14, b: top + 28 });
      } else {
        c.lineWidth = 3.3;
        c.lineJoin = 'round';
        c.strokeStyle = water ? '#26647a' : '#f9f1dfdc';
        c.strokeText(name, 0, 0);
        c.fillStyle = water ? '#c3edff' : '#294350';
      }
      c.fillText(name, 0, 0);
      c.restore();
      return true;
    }
    const marker = (p) =>
      position(
        ...p.pos,
        k > 0.115 ? (p.name === special && landmark ? landmark.height + 10 : p.height || 0) : 0,
      );
    for (const p of projects) if (pin?.name !== p.name) label(p.name, marker(p), 'Project');
    if (pin) label(pin.name, marker(pin), pin.type, 0, true);
    if (k > 0.048) {
      for (const p of points.filter((p) => p.type === 'Landmark'))
        if (pin?.name !== p.name) label(p.name, marker(p), 'Landmark');
    }
    if (k < 0.46)
      for (const p of points.filter((p) => p.type === 'Neighborhood')) {
        const [xx, yy] = position(...p.pos);
        if (k < 0.08 && p.name.length > 14) continue;
        label(p.name.toUpperCase(), [xx, yy], 'Neighborhood');
      }
    const printed = new Set();
    for (let i = roads.length - 1; i >= 0; i--) {
      const r = roads[i];
      if (
        !r.name ||
        printed.has(r.name) ||
        r.rank === -2 ||
        r.rank === 0 ||
        (r.rank === -3 && r.name !== 'Tennessee River') ||
        (r.rank < 3 && r.rank > 0 && k < 0.4)
      )
        continue;
      const text = r.name.split(';')[0],
        line = r.line;
      for (let j = 0; j < line.length - 2; j += 2) {
        const start = position(line[j], line[j + 1]);
        let end = position(line[j + 2], line[j + 3]);
        for (
          let m = j + 4;
          m < line.length &&
          m < j + 20 &&
          Math.hypot(end[0] - start[0], end[1] - start[1]) < text.length * 7 + 14;
          m += 2
        )
          end = position(line[m], line[m + 1]);
        const dx = end[0] - start[0],
          dy = end[1] - start[1];
        if (Math.hypot(dx, dy) < text.length * 5 + 8) continue;
        const angle = Math.atan2(dy, dx);
        if (
          label(
            text,
            [start[0] + dx / 2, start[1] + dy / 2],
            r.rank === -3 ? 'water' : 'street',
            angle > Math.PI / 2 ? angle - Math.PI : angle < -Math.PI / 2 ? angle + Math.PI : angle,
          )
        ) {
          printed.add(r.name);
          break;
        }
      }
    }
    const scale = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000].filter((l) => l * k < 140).at(-1) || 10;
    const scaleEl = dialog.querySelector('.local-scale');
    scaleEl.style.width = Math.max(32, scale * k) + 'px';
    scaleEl.textContent = scale >= 1000 ? scale / 1000 + ' km' : scale + ' m';
    info.textContent =
      (engine && tilt && k > 0.115 ? '3D · ' : 'Overhead · ') + (w / k / 1000).toFixed(1) + ' km across';
  }
  function focus(item) {
    if (!item) return;
    search.value = '';
    results.hidden = true;
    search.blur();
    pin = item;
    updateStatus();
    caption.textContent = item.name;
    activeRoad = item.type === 'Street' ? item.name : '';
    [v.x, v.y] = item.pos;
    v.k = item.type === 'Landmark' ? 1.08 : 0.62;
    if (landmark && item.name === special) {
      v.az = code === 'DEU' ? 1.4 : 0.12;
      v.tilt = engine ? 1 : 0;
      v.k = clamp((v.h * 0.67) / Math.max(110, landmark.height), 0.6, 3.45);
      const shift = landmark.height * 0.4 * Math.tan(v.tilt);
      v.x -= Math.sin(v.az) * shift;
      v.y -= Math.cos(v.az) * shift;
    } else if (item.type === 'Project') {
      v.az = 0.12;
      v.tilt = engine ? 0.95 : 0;
      v.k = clamp(Math.min(v.w / 470, v.h / 270), 1, 3.2);
      v.y -= 40;
    }
    update();
  }
  function zoom(f, x = v.w / 2, y = v.h / 2) {
    const p = unproject(x, y);
    v.k = clamp(v.k * f, Math.min(v.w / (east - west), v.h / (south - north)) * 0.92, 3.5);
    const q = unproject(x, y);
    v.x += p[0] - q[0];
    v.y += p[1] - q[1];
    update();
  }
  const pos = (e) => {
    const r = labels.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  bindNavigation(labels, {
    mode: () => controls,
    start: () => {
      if (drag) drag.moved = true;
    },
    zoom,
    pan(dx, dy) {
      [v.x, v.y] = unproject(v.w / 2 + dx, v.h / 2 + dy);
      update();
    },
    turn(angle, tilt, x, y) {
      const p = unproject(x, y);
      v.az += angle;
      if (engine) v.tilt = clamp(v.tilt + tilt, 0, 1.05);
      const q = unproject(x, y);
      v.x += p[0] - q[0];
      v.y += p[1] - q[1];
      update();
    },
  });
  labels.oncontextmenu = (e) => e.preventDefault();
  labels.onpointerdown = (e) => {
    results.hidden = true;
    labels.setPointerCapture(e.pointerId);
    drag = { start: pos(e), p: pos(e), rotate: e.shiftKey || e.button === 2, moved: false };
  };
  labels.onpointermove = (e) => {
    const [x, y] = pos(e);
    if (!drag) {
      labels.style.cursor = clicks.some((a) => x >= a.l && x <= a.r && y >= a.t && y <= a.b)
        ? 'pointer'
        : 'grab';
      return;
    }
    if (!drag.moved && Math.hypot(x - drag.start[0], y - drag.start[1]) < 4) return;
    drag.moved = true;
    if (drag.rotate) {
      v.az += (x - drag.p[0]) * 0.007;
      if (engine) v.tilt = clamp(v.tilt - (y - drag.p[1]) * 0.006, 0, 1.05);
    } else {
      const a = unproject(...drag.p),
        b = unproject(x, y);
      v.x += a[0] - b[0];
      v.y += a[1] - b[1];
    }
    drag.p = [x, y];
    update();
  };
  labels.onpointerup = (e) => {
    if (drag && !drag.moved) {
      const [x, y] = pos(e),
        item = clicks.find((a) => x >= a.l && x <= a.r && y >= a.t && y <= a.b);
      if (item) focus([...projects, ...entries].find((a) => a.name === item.name));
    }
    drag = null;
  };
  labels.onpointercancel = () => (drag = null);
  function find() {
    const q = clean(search.value);
    selected = [...projects, ...entries]
      .filter((e) => clean(e.name).includes(q))
      .sort(
        (a, b) =>
          Number(clean(b.name) === q) - Number(clean(a.name) === q) ||
          Number(clean(b.name).startsWith(q)) - Number(clean(a.name).startsWith(q)),
      )
      .slice(0, 14);
    results.innerHTML =
      selected
        .map((e, i) =>
          btn('jump:' + i, html(e.name) + '<small class="end">' + html(e.type) + '</small>', 'listbtn'),
        )
        .join('') || '<p class="pad">No matches in this area.</p>';
    results.hidden = false;
  }
  search.onfocus = search.oninput = find;
  dialog.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && game && e.target === labels) {
      e.preventDefault();
      if (!e.repeat) handleCommand('city-time');
      return;
    }
    if (e.target === search) {
      if (e.key === 'Enter') {
        e.preventDefault();
        focus(selected[0]);
      }
      return;
    }
    const delta = { ArrowLeft: [-52, 0], ArrowRight: [52, 0], ArrowUp: [0, -52], ArrowDown: [0, 52] }[e.key];
    if (delta) {
      e.preventDefault();
      [v.x, v.y] = unproject(v.w / 2 + delta[0], v.h / 2 + delta[1]);
      update();
    }
    if (e.key === '+' || e.key === '=') zoom(1.4);
    if (e.key === '-') zoom(1 / 1.4);
    if (e.key === '/') {
      e.preventDefault();
      search.focus();
    }
  });
  // The map and this drawer share the campaign's projects and play clock.
  const panel = dialog.querySelector('.city-project-panel');
  const status = dialog.querySelector('.city-project-status');
  const commands = dialog.querySelector('.city-command');
  const days = (n) => n + (n === 1 ? ' day' : ' days');
  let snapshot = null,
    completed = '';
  function updateClock() {
    const el = commands.querySelector('.city-time');
    if (el && el.textContent !== game.time) el.textContent = game.time;
  }
  function showProject(key) {
    const project = projects.find((p) => p.key === key);
    if (!project) return;
    panel.hidden = true;
    focus(project);
    if (key === 'industry' && landmark && db.featured && db.code === 'FRA') {
      const [x, y] = project.pos;
      v.x = (x + landmark.pos[0]) / 2;
      v.y = (y + landmark.pos[1]) / 2 - 105;
      v.k = clamp(Math.min(v.w / 745, v.h / 635), 0.75, 1.85);
      v.tilt = engine ? 0.87 : 0;
    }
  }
  function updateStatus() {
    if (!snapshot) return;
    const jobs = snapshot.construction.projects;
    const key = pin?.type === 'Project' ? pin.key : jobs[0]?.key || completed;
    const active = projects.find((p) => p.key === key);
    status.hidden = !snapshot.canManage || !active || !panel.hidden;
    if (status.hidden) {
      status.innerHTML = '';
      return;
    }
    const progress = active.days ? days(active.days) + ' left' : 'Complete';
    const other = jobs.length - Number(!!active.days);
    status.innerHTML = btn(
      'visit:' + active.key,
      icon(active.days ? 'Construction' : 'CircleCheck') +
        '<span><b>' +
        html(active.name) +
        '</b><small>' +
        progress +
        (other ? ' · ' + other + ' more underway' : '') +
        ' · Day ' +
        snapshot.day +
        '</small></span>' +
        icon('Focus'),
      'full',
    );
  }

  function projectOption([key, item]) {
    const project = projects.find((p) => p.key === key);
    if (!snapshot.canManage && !project) return '';
    const option = project ? null : game.check(key);
    const price = item.cost + ' points · ' + item.materials + ' materials';
    const timing = project
      ? project.days
        ? days(project.days) + ' left'
        : 'Complete'
      : option.ok
        ? days(option.days)
        : '';
    let detail = '';
    if (project?.days) {
      detail =
        '<span class="city-progress" aria-hidden="true"><i style="width:' +
        100 * project.progress +
        '%"></i></span>';
    } else if (!project) {
      detail = '<small>' + html(option.ok ? item.description : option.reason) + '</small>';
    }
    return btn(
      (project ? 'visit:' : 'start:') + key,
      facilityIcon(key) +
        '<span class="city-project-copy"><b>' +
        html(item.name) +
        '</b><small class="city-price">' +
        price +
        (timing ? ' · ' + timing : '') +
        '</small>' +
        detail +
        '</span>' +
        '<span class="end">' +
        (project ? icon('Focus') : option.ok ? icon('Plus') : '') +
        '</span>',
      'listbtn' + (project?.days ? ' active-job' : ''),
      '',
      !project && !option.ok,
    );
  }

  function refresh() {
    if (!game || !dialog.open) return;
    const opening = !snapshot;
    snapshot = game.snapshot();
    const { holding, canManage, day, points, construction, defs, built, color, meter } = snapshot;
    const jobs = construction.projects;
    const pending = new Map(jobs.map((p) => [p.key, p]));
    // Stable key order prevents street geometry from being rebuilt when a
    // site moves from underway to complete while another is still growing.
    const keys = Object.keys(defs).filter((key) => pending.has(key) || built.includes(key));
    const signature = [color, ...keys.map((k) => [k, pending.get(k)?.days, pending.get(k)?.duration])].join(
      '|',
    );
    if (signature !== modelKey) {
      const before = projects;
      const finished = before.find((p) => p.days && built.includes(p.key));
      if (finished) completed = finished.key;
      projects = keys.map((key) => {
        const job = pending.get(key);
        return {
          name: defs[key].name,
          key,
          pos: sites[key],
          type: 'Project',
          height: 80,
          days: job?.days ?? 0,
          progress: job ? 1 - job.days / (job.duration || defs[key].days) : 1,
        };
      });
      let changed = null;
      if (before.length !== projects.length || projects.some((p, i) => p.key !== before[i]?.key)) {
        changed = new Set();
        for (const b of city.buildings) {
          const hidden =
            !!b.monument ||
            projects.some(({ pos: [x, y] }) => b.l < x + 62 && b.r > x - 62 && b.t < y + 62 && b.b > y - 62);
          if (!!b.hidden !== hidden) {
            changed.add(b);
            b.hidden = hidden;
          }
        }
      }
      if (pin?.type === 'Project') pin = projects.find((p) => p.key === pin.key) || null;
      engine?.setProjects(projects, color, changed);
      modelKey = signature;
      update();
    }
    commands.innerHTML = canManage
      ? btn(
          'city-time',
          icon(game.running ? 'Pause' : 'Play') + '<span class="city-time"></span>',
          'secondary',
          game.running ? 'Pause campaign' : 'Resume campaign',
        ) +
        btn('projects', icon('Hammer') + ' Projects' + (jobs.length ? ' · ' + jobs.length : ''), 'primary')
      : holding && projects.length
        ? btn('projects', icon('Building2') + ' Projects', 'secondary')
        : '';
    updateClock();
    if (opening && canManage && jobs.length) showProject(jobs[0].key);
    updateStatus();
    if (!panel.hidden) {
      panel.innerHTML =
        '<div class="row between"><strong>City projects</strong>' +
        sq('projects', 'X', 'Close projects') +
        '</div><small>' +
        (canManage ? points + ' development points · Day ' + day : 'Campaign buildings') +
        '</small>' +
        (canManage ? meter : '') +
        Object.entries(defs).map(projectOption).join('') +
        '<small>Campaign buildings are shown at illustrative sites.</small>';
    } else panel.innerHTML = '';
  }
  function handleCommand(a, num) {
    if (!game) return;
    if (a === 'projects') {
      panel.hidden = !panel.hidden;
      refresh();
    }
    if (a === 'visit') {
      showProject(num);
      refresh();
    }
    if (a === 'start' && game.start(num)) {
      refresh();
      showProject(num);
      refresh();
    }
    if (a === 'city-time') {
      game.toggle();
      refresh();
    }
  }

  dialog.onclick = (e) => {
    e.stopPropagation();
    const button = e.target.closest('button');
    if (!button) return;
    const [a, num] = button.dataset.act.split(':');
    handleCommand(a, num);
    results.hidden = true;
    if (a === 'exit') {
      dialog.close();
      return;
    }
    if (a === 'jump') focus(selected[+num]);
    if (a === 'poi') focus(points[+num]);
    if (a === 'home') reset();
    if (a === 'in' || a === 'out') zoom(a === 'in' ? 1.5 : 1 / 1.5);
    if (a === 'flat' && engine) v.tilt = v.tilt ? 0 : 0.78;
    if (a === 'rotate') v.az += Math.PI / 6;
    if (a === 'all') {
      Object.assign(v, {
        x: (west + east) / 2,
        y: (north + south) / 2,
        k: Math.min(v.w / (east - west), v.h / (south - north)) * 0.98,
        tilt: 0,
        az: 0,
      });
      caption.textContent = 'Full map of ' + name;
      pin = null;
      updateStatus();
      activeRoad = '';
    }
    update();
  };
  if (!engine) dialog.querySelector('[data-act=flat]').hidden = true;
  const observer = new ResizeObserver(size);
  observer.observe(view);
  dialog.onclose = () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    engine?.dispose();
    dialog.remove();
    onClose();
  };
  size();
  reset();
  labels.focus();
  if (db.featured && landmark) {
    const [x, y] = landmark.pos;
    v.x = x;
    v.y = y - 70;
    v.k = clamp(Math.min(v.w / 1430, v.h / 810), 0.42, 1.15);
    v.tilt = engine ? 0.86 : 0;
    v.az = code === 'DEU' ? 1.4 : 0;
    caption.textContent = special;
  }
  refresh();
  return {
    refresh,
    updateClock,
    dialog,
    visitProject(key) {
      showProject(key);
      refresh();
    },
  };
}
