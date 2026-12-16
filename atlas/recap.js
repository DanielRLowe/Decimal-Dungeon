import { timeline } from './history.mjs';
import { countryLabels } from './cartography.js';
import { domains, countryGrid } from './dominions.mjs';
import { atlasSheet } from './map.js';

const W = 1300,
  H = 540,
  scale = 2;
const S = AtlasStrategy;
const { order, shapes, flags, paths, earth, lakes, other } = atlasSheet;
const lands = DungeonCampaign.NATIONS;
let grid;
function frameArt() {
  const ground = document.createElement('canvas');
  ground.width = 1000 * scale;
  ground.height = H * scale;
  const g = ground.getContext('2d');
  g.scale(scale, scale);
  g.fillStyle = '#1e3249';
  g.fillRect(0, 0, 1000, H);
  const ocean = g.createRadialGradient(460, 180, 0, 500, 270, 575);
  ocean.addColorStop(0, '#516984');
  ocean.addColorStop(1, '#16273b');
  g.fillStyle = ocean;
  g.fillRect(0, 0, 1000, H);
  g.strokeStyle = '#f1f8ff24';
  g.lineWidth = 0.65;
  g.beginPath();
  for (let x = 0; x < 1000; x += 1000 / 24) {
    g.moveTo(x, 0);
    g.lineTo(x, H);
  }
  for (let y = 0; y < H; y += H / 12) {
    g.moveTo(0, y);
    g.lineTo(1000, y);
  }
  g.stroke();
  g.fillStyle = '#a7a399';
  g.shadowBlur = 10;
  g.shadowColor = '#69dfeeab';
  g.fill(other, 'evenodd');
  g.shadowBlur = 0;
  for (const path of paths) {
    g.fill(path, 'evenodd');
    g.strokeStyle = '#2d3244b3';
    g.lineWidth = 0.64;
    g.stroke(path);
  }
  g.fillStyle = '#244668';
  g.fill(lakes, 'evenodd');
  return ground;
}

// This print has its own canvas. Scrubbing it never moves a live troop,
// displaces the player's camera or changes the day of the simulation.
function print(canvas, s, background) {
  const c = canvas.getContext('2d');
  canvas.width = W * scale;
  canvas.height = H * scale;
  c.scale(scale, scale);
  const label = (text, x, y, face, color, width = 265, side = 'left') => {
    c.font = face;
    c.fillStyle = color;
    c.textAlign = side;
    c.textBaseline = 'middle';
    c.fillText(text, x, y, width);
  };
  const pane = (x, y, w, h, r, color) => {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  function badge(id, x, y, w) {
    c.fillStyle = '#fce5ab';
    c.fillRect(x - 1, y - 1, w + 2, w * 0.7 + 2);
    if (flags[id].naturalWidth) c.drawImage(flags[id], x, y, w, w * 0.7);
  }
  grid ??= countryGrid(paths);
  return (f) => {
    const { owners, changes, totals, day } = f;
    const rank = s.factions.slice().sort((a, b) => totals[b.id] - totals[a.id]);
    const biggest = Math.max(1, ...totals);
    const countries = s.countries.map((country) => ({ ...country, rebels: 0 }));
    const world = { ...s, countries, owners };
    const groups = domains(lands, world, shapes, grid);
    const display = {
      v: { w: 1000, h: H, scale: 1, tilt: 0 },
      data: { s: world, selected: s.home, layer: 'Political' },
      contested: new Set(),
      screen: (x, y) => [x, y],
      height: () => 0,
      name: (i) => S.name(s, i),
    };
    c.save();
    c.lineJoin = 'round';
    c.drawImage(background, 0, 0, 1000, H);
    for (const n of order) {
      const owner = owners[n.id];
      if (owner < 0) continue;
      c.fillStyle = s.factions[owner].color;
      c.fill(paths[n.id], 'evenodd');
      c.strokeStyle = '#141c2bb0';
      c.lineWidth = 0.69;
      c.stroke(paths[n.id]);
    }
    c.globalCompositeOperation = 'soft-light';
    c.globalAlpha = 0.92;
    c.drawImage(earth, 0, 0, 1000, H);
    c.globalCompositeOperation = 'multiply';
    c.globalAlpha = 0.16;
    c.drawImage(earth, 0, 0, 1000, H);
    c.restore();
    const avoid = [
      [154, 30, 154, 31],
      [122, 488, 117, 46],
    ];
    const capitals = [];
    for (const side of s.factions) {
      if (!totals[side.id]) continue;
      const anchor =
        owners[side.home] === side.id ? side.home : order.find((n) => owners[n.id] === side.id).id;
      const cap = S.capital(s, anchor);
      let { x, y } = cap;
      const w = side.id ? 21 : 27;
      x = Math.min(979, Math.max(20, x));
      y = Math.max(20, y);
      if (capitals.some((b) => Math.abs(x - b.x) < 24 && Math.abs(y - b.y) < 23)) y += 26;
      capitals.push({ x, y, w, id: side.home });
      avoid.push([x, y, w * 0.55, w * 0.48]);
    }
    countryLabels(display, order, shapes, [], avoid, c, groups);
    c.save();
    c.strokeStyle = '#fff4c1';
    c.shadowColor = '#1c2039';
    c.shadowBlur = 7;
    c.lineWidth = 2.3;
    for (const change of changes) {
      const n = lands[change.id];
      c.stroke(paths[n.id]);
      if (shapes[n.id].size < 14) {
        c.beginPath();
        c.arc(n.x, n.y, 8.8, 0, Math.PI * 2);
        c.stroke();
      }
    }
    for (const { x, y, w, id } of capitals) badge(id, x - w * 0.5, y - w * 0.35, w);
    c.restore();
    const shade = c.createLinearGradient(0, 0, 0, 75);
    shade.addColorStop(0, '#07142598');
    shade.addColorStop(1, '#07142500');
    c.fillStyle = shade;
    c.fillRect(0, 0, 1000, 75);
    pane(16, 15, 240, 40, 4, '#0d1b2aeb');
    label('Atlas Command', 136, 36, '700 24px Cinzel,Georgia', '#ffe2a5', 220, 'center');
    pane(14, H - 86, 221, 70, 4, '#0d1b2adb');
    badge(s.home, 27, H - 66, 40);
    label(s.factions[0].name, 81, H - 62, '800 19px Manrope', '#ffe6b9', 144);
    label(
      totals[0] + (totals[0] === 1 ? ' country' : ' countries'),
      81,
      H - 39,
      '800 17px Manrope',
      '#f0f8ff',
      144,
    );
    const panel = c.createLinearGradient(1000, 0, W, H);
    panel.addColorStop(0, '#293946');
    panel.addColorStop(1, '#0c1826');
    c.fillStyle = panel;
    c.fillRect(1000, 0, 300, H);
    c.fillStyle = '#ecbd72';
    c.fillRect(998, 0, 2, H);
    label('DAY ' + day, 1023, 34, '700 29px Cinzel,Georgia', '#ffe0a0');
    label('Countries held', 1023, 63, '750 17px Manrope', '#cbdae3');
    for (let i = 0; i < rank.length; i++) {
      const side = rank[i],
        n = totals[side.id],
        y = 87 + 48.6 * i;
      if (!side.id) pane(1009, y - 5, 282, 46, 5, '#ab8d484a');
      c.save();
      if (!n) c.globalAlpha = 0.45;
      badge(side.home, 1022, y + 5, 32);
      label(side.name, 1066, y + 12, '800 17px Manrope', side.id ? '#eff6fd' : '#ffda82', 171);
      label(n, 1277, y + 12, '850 19px Manrope', '#fceacc', 49, 'right');
      pane(1066, y + 29, 211, 5, 2.5, '#040e17ac');
      if (n) pane(1066, y + 29, Math.max(4, (211 * n) / biggest), 5, 2.5, side.color);
      c.restore();
    }
  };
}

export function showRecap({ s, log, modal, dialog, icon, btn, from }) {
  const frames = timeline(log, s);
  const button = (key, name, art, text = '') =>
    `<button type="button" class="secondary" data-day="${key}" title="${name}" aria-label="${name}">${icon(art)}${text}</button>`;
  modal(
    'Campaign time-lapse',
    `<section class="desk recap">
    <div class="recap-frame">
      <canvas role="img" aria-label="Ownership of each country"></canvas>
    </div>
    <div class="recap-toolbar">
      ${btn(from, icon('ArrowLeft') + (from === 'news' ? ' News' : ' Standings'), 'secondary')}
      ${button('prev', 'Previous map', 'ChevronRight')}
      ${button('play', 'Play the time-lapse', 'Play')}
      ${button('next', 'Next map', 'ChevronRight')}
      <input type="range" min="0" max="${frames.length - 1}" value="${frames.length - 1}" step="1" aria-label="Campaign map history">
      <output></output>
      ${button('save', 'Download this map', 'Download', ' Save map')}
    </div>
    <small class="recap-news" aria-live="polite"></small>
  </section>`,
  );
  const root = dialog.querySelector('.recap');
  const canvas = root.querySelector('canvas');
  const slider = root.querySelector('input');
  const text = root.querySelector('.recap-news');
  const toggle = root.querySelector('[data-day=play]');
  const update = print(canvas, s, frameArt());
  let current = frames.length - 1,
    playing = false,
    handle = 0;
  const cap = (i) => Math.max(0, Math.min(frames.length - 1, i));
  function seek(n) {
    current = cap(n);
    const f = frames[current],
      { yours, changes, day } = f;
    const event = yours[0] ?? changes[0];
    update(f);
    slider.value = current;
    slider.setAttribute('aria-valuetext', 'Day ' + day);
    canvas.setAttribute('aria-label', 'Day ' + day + ' · You hold ' + f.totals[0] + ' countries');
    root.querySelector('output').textContent = 'Day ' + day;
    root.querySelector('[data-day=prev]').disabled = current === 0;
    root.querySelector('[data-day=next]').disabled = current === frames.length - 1;
    if (!event)
      text.textContent = !current
        ? 'History starts on day ' + day + '. Come back after borders change to watch the world grow.'
        : 'The latest map of your world.';
    else {
      const who = event.side < 0 ? 'Independent' : s.factions[event.side].name;
      const extra = changes.length - 1;
      text.textContent =
        S.name(s, event.id) +
        ' → ' +
        who +
        (extra ? ' · ' + extra + ' more ' + (extra === 1 ? 'change' : 'changes') : '');
    }
  }
  function pause() {
    clearTimeout(handle);
    playing = false;
    toggle.setAttribute('aria-label', (toggle.title = 'Play the time-lapse'));
    toggle.innerHTML = icon('Play');
  }
  function next() {
    if (!dialog.open || !root.isConnected) return;
    if (current === frames.length - 1) return pause();
    const ms = frames[current].yours.length ? 850 : Math.max(185, Math.min(700, 15500 / frames.length));
    handle = setTimeout(() => {
      if (!root.isConnected || !dialog.open) return;
      seek(current + 1);
      next();
    }, ms);
  }
  function save() {
    const day = frames[current].day;
    try {
      canvas.toBlob((blob) => {
        if (!blob) {
          text.textContent = 'Picture unavailable. Try the screenshot shortcut on your Mac.';
          return;
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'Atlas-Command-Map-Day-' + day + '.png';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 25000);
      }, 'image/png');
    } catch {
      text.textContent = 'Picture unavailable. Try the screenshot shortcut on your Mac.';
    }
  }
  slider.disabled = toggle.disabled = frames.length === 1;
  slider.oninput = () => {
    pause();
    seek(Number(slider.value));
  };
  root.onclick = (e) => {
    const cmd = e.target.closest('[data-day]')?.dataset.day;
    const on = playing;
    pause();
    if (cmd === 'save') save();
    if (cmd === 'prev') seek(current - 1);
    if (cmd === 'next') seek(current + 1);
    if (cmd === 'play' && !on) {
      if (current === frames.length - 1) seek(0);
      playing = true;
      toggle.setAttribute('aria-label', (toggle.title = 'Pause the time-lapse'));
      toggle.innerHTML = icon('Pause');
      next();
    }
  };
  seek(current);
}
