import {
  agreementBlock,
  battleNote,
  borders,
  enclosures,
  cover,
  recommendRecruit,
  recommendProject,
  surrenderNote,
} from './deployment.js';
import { overview } from './defense.js';
import { buildingPanel, buildingStrip, buildingMeter } from './building-panel.js';
import { facilityIcon } from './facilities.js';
import { openOrders } from './orders.js';
import { standingOrders } from './standing.js';
import { citizenUI } from './citizens.js';
import { openTraining } from './training.js';
import { places, placesIn, placeMatches, clean, knox, regionFor } from './places.js';
import { openCity, loadCity } from './city.js';
import { AtlasMap } from './map.js';
import { guide } from './guide.js';
import playtime from './playtime.cjs';

const S = AtlasStrategy,
  B = AtlasBorders,
  L = AtlasLearning,
  N = DungeonCampaign.NATIONS;
const $ = (id) => document.getElementById(id),
  dialog = $('sheet'),
  search = $('search');
const html = (x) =>
  String(x).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const icon = (k) =>
  k
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      AtlasArt.icons[k] +
      '</svg>'
    : '';
const rose = (large) =>
  `<svg viewBox="-50 -50 100 100" aria-hidden="true"><g fill="none" stroke="#f2cb85"><circle r="39" stroke-width="2"/><circle r="32"/>${Array.from({ length: 36 }, (_, i) => '<path d="M0 -39v' + (i % 3 ? 3 : 6) + '" transform="rotate(' + i * 10 + ')"/>').join('')}</g><g fill="#efcf8b">${[0, 90, 180, 270].map((a) => '<path transform="rotate(' + a + ')" d="M0 -46L9 -9L0 0L-9 -9Z"/><path transform="rotate(' + a + ')" d="M0 -39V-2L7 -9Z" fill="#8f6730"/>').join('')}</g><circle r="7" fill="#132733" stroke="#fff3d4" stroke-width="3"/>${large ? '<text fill="#fff1ce" x="-5" y="-33" font-size="14" font-weight="900" stroke="#102331" stroke-width="3" paint-order="stroke">N</text>' : ''}</svg>`;
const btn = (action, content, cls = '', title = '', disabled = false) =>
  `<button type="button" class="${cls}" data-act="${html(action)}" ${title ? 'title="' + html(title) + '" aria-label="' + html(title) + '"' : ''} ${disabled ? 'disabled' : ''}>${content}</button>`;
const sq = (a, k, t) => btn(a, icon(k), 'square', t);
const flag = (id) => '<img class="flag" alt="" src="' + html(N[id].flag || AtlasArt.flags[N[id].iso2]) + '">';
const piece = (k) => {
  const i = [
    'infantry',
    'tank',
    'jet',
    'ship',
    'helicopter',
    'truck',
    'city',
    'industry',
    'rail',
    'airport',
    'harbor',
    'university',
  ].indexOf(k);
  return (
    '<span class="piece" style="background-position:' +
    ((i % 4) * 100) / 3 +
    '% ' +
    (Math.floor(i / 4) * 100) / 3 +
    '%"></span>'
  );
};
const group = { infantry: 'Infantry', tank: 'Tank', jet: 'Jet', ship: 'Ship' };
const divide = '<span class="barline"></span>',
  line = '<div class="line"></div>';
const key = B.worldKey;
const uid = () => Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-');
const layers = {
  Political: 'Flag',
  Terrain: 'Mountain',
  Regions: 'Map',
  Defense: 'ShieldCheck',
  Buildings: 'Building2',
  Economy: 'ChartNoAxesColumn',
  Diplomacy: 'Handshake',
};
let deployments = [],
  pactSelection = null,
  lossAt = null,
  alertTimer;
let spot = null,
  target = null,
  waitForInfluence = false;
let moving = null,
  s = null,
  selected = B.design.length ? N.length - 1 : 58,
  campaign = uid(),
  collapsed = false,
  placing = false,
  layer = 'Political',
  buildingFilter = '',
  paused = false,
  speed = 1,
  part = 0;
let prefs = {
  bordersOnly: false,
  quality: 'balanced',
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  music: false,
  sound: true,
};
const name = (id) => (s ? S.name(s, id) : N[id].name),
  show = (id) => html(name(id));
const cap = (id) => (s ? S.capital(s, id) : DungeonCapitals.get(id));
const front = () => (s ? S.frontier(s) : []);
const owned = (id) => s?.owners[id] === 0;
const compact = (num) =>
  num == null
    ? 'Unknown'
    : new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(num);
// Keep the v1 backup shape. Only confirmed orders and named groups persist.
const world = () => ({ version: 1, campaign, s, selected, route: [], prefs, speed, layer });
function valid(v, rules = S, nations = N) {
  return (
    v?.version === 1 &&
    (v.s === null || rules.valid(v.s)) &&
    Number.isInteger(v.selected) &&
    !!nations[v.selected] &&
    typeof v.campaign === 'string' &&
    /^[0-9-]{1,64}$/.test(v.campaign) &&
    Array.isArray(v.route) &&
    v.route.every((id) => Number.isInteger(id) && !!nations[id]) &&
    [1, 2, 4].includes(v.speed) &&
    Object.hasOwn(layers, v.layer) &&
    ['balanced', 'low', 'high'].includes(v.prefs?.quality) &&
    ['motion', 'music', 'sound'].every((k) => typeof v.prefs[k] === 'boolean')
  );
}
function load(v) {
  clearAdvisory();
  lossAt = null;
  spot = null;
  ({ s, selected, campaign, prefs, layer, speed } = v);
  buildingFilter = '';
  prefs.bordersOnly = prefs.bordersOnly === true;
  if (!Number.isInteger(prefs.difficulty) || !S.DIFFICULTIES[prefs.difficulty]) delete prefs.difficulty;
  if (s) S.upgrade(s);
  clearSelection();
  part = 0;
  paused = !!s;
  placing = false;
  collapsed = false;
}
let writeBlocked = false;
let savedTime;
try {
  savedTime = JSON.parse(localStorage.getItem(playtime.key));
} catch {}
const clock = playtime.create(globalThis.AtlasPlaySettings, uid, savedTime);
function storeTime() {
  try {
    localStorage.setItem(playtime.key, JSON.stringify(clock.snapshot()));
    return true;
  } catch {
    $('save-error').hidden = false;
    return false;
  }
}
window.addEventListener('storage', (e) => {
  if (e.key !== playtime.key || !e.newValue) return;
  try {
    clock.sync(JSON.parse(e.newValue));
  } catch {
    return;
  }
  if (clock.locked) paused = true;
  renderBar();
});
try {
  const raw = localStorage.getItem(key);
  if (raw) {
    const v = JSON.parse(raw);
    if (!valid(v)) throw Error('Invalid world');
    load(v);
  }
} catch {
  writeBlocked = true;
  $('save-error').hidden = false;
}
function save() {
  const stored = storeTime();
  try {
    if (writeBlocked) return;
    localStorage.setItem(key, JSON.stringify(world()));
    $('save-error').hidden = stored && L.storageAvailable;
  } catch {
    $('save-error').hidden = false;
  }
}
const citizens = citizenUI({
  state: () => s,
  dialog,
  btn,
  icon,
  html,
  flag,
  name,
  modal,
  accept,
  error,
  sound,
  motion: () => prefs.motion,
  save,
  resume,
  render,
  locked: () => clock.locked,
});
const music = new Audio('assets/atlas-command.m4a');
const study = new Audio('assets/atlas-study.m4a');
study.loop = true;
study.volume = 0.21;
music.loop = true;
music.volume = 0.28;
let audio;
// A short, filtered rush of wind accompanies a turn of the map.
function breeze() {
  if (!audio || !prefs.sound || !prefs.motion) return;
  const t = audio.currentTime,
    noise = audio.createBufferSource();
  noise.buffer = audio.createBuffer(1, Math.round(audio.sampleRate * 0.65), audio.sampleRate);
  const d = noise.buffer.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const filter = audio.createBiquadFilter(),
    g = audio.createGain();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(410, t);
  filter.frequency.linearRampToValueAtTime(115, t + 0.64);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.1, t + 0.21);
  g.gain.linearRampToValueAtTime(0, t + 0.64);
  noise.connect(filter);
  filter.connect(g);
  g.connect(audio.destination);
  noise.start();
}
function sound(f = 530) {
  if (!prefs.sound) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    const o = audio.createOscillator(),
      g = audio.createGain(),
      t = audio.currentTime;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.04, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    o.connect(g);
    g.connect(audio.destination);
    o.start();
    o.stop(t + 0.26);
  } catch {}
}
function musicPlay() {
  const briefing = document.querySelector('.atlas-learning[open]');
  const selectedTrack = briefing ? study : music;
  const otherTrack = briefing ? music : study;
  otherTrack.pause();
  if (prefs.music && !document.hidden) selectedTrack.play().catch(() => {});
  else selectedTrack.pause();
}
let timer, celebration;
function toast(text) {
  clearTimeout(timer);
  $('toast').textContent = text;
  $('toast').hidden = false;
  timer = setTimeout(() => ($('toast').hidden = true), 3300);
}
function celebrate(ids, achievement, gained, rewards) {
  clearTimeout(celebration);
  const incomeText = (gained >= 0 ? '+' : '') + gained + ' development per day';
  const message = rewards.length ? rewards.join(' · ') + ' · ' + incomeText : incomeText;
  if (!prefs.motion) {
    toast(
      (ids.length > 3 ? ids.length + ' countries' : ids.map(name).join(', ')) +
        ' joined your empire. ' +
        message,
    );
    return;
  }
  $('celebrate').innerHTML =
    '<div>' +
    ids.slice(0, 5).map(flag).join('') +
    '<h2>' +
    achievement +
    '</h2>' +
    (ids.length > 3 ? ids.length + ' countries joined your empire' : ids.map(show).join(' · ')) +
    '<p class="aqua">' +
    html(message) +
    '</p></div>';
  $('celebrate').hidden = false;
  celebration = setTimeout(() => ($('celebrate').hidden = true), 2350);
  [440, 554, 659, 880].forEach((n, i) => setTimeout(() => sound(n), 150 * i));
}
function clearSelection() {
  moving = null;
  target = null;
  waitForInfluence = false;
}
function selectUnits(ids, destination = null) {
  const ready = new Set(S.readyUnits(s));
  const list = ids.filter((id) => ready.has(id));
  if (!list.length) {
    if (dialog.open) {
      error('Select a ready group first.');
      return;
    }
    clearSelection();
    if (!ready.size) toast('No troops ready. Wait for arrival or train more.');
    render();
    return;
  }
  moving = list;
  $('toast').hidden = true;
  target = destination;
  waitForInfluence = false;
  if (destination != null) selected = destination;
  spot = null;
  collapsed = false;
  placing = false;
  if (dialog.open) dialog.close();
  render();
  $('panel').scrollTop = 0;
}
function planMove(id, additive = false) {
  const u = s.units.find((u) => u.id === id);
  if (!u || !S.readyUnits(s).includes(id)) return false;
  const ids =
    additive && moving ? (moving.includes(id) ? moving.filter((i) => i !== id) : [...moving, id]) : [id];
  if (target === null) selected = u.country;
  selectUnits(ids, additive ? target : null);
  return true;
}
function units(destination = null, prepared = null) {
  openOrders({
    s,
    initial: prepared ?? moving,
    initialTarget: destination,
    flag,
    selected,
    icon,
    piece,
    html,
    show,
    modal,
    dialog,
    save,
    onChoose(ids, to) {
      selectUnits(ids, to);
      if (to != null) map.focus(to);
    },
    onDispatch: (ids, to) => dispatch(ids, to, true),
    onDefense: () => command(),
    onGuard: standing,
    onPact: reviewPact,
    onTrain() {
      clearSelection();
      render();
      training();
    },
  });
}
function standing(id, selection = []) {
  standingOrders({
    s,
    id,
    selection,
    selected,
    icon,
    flag,
    html,
    show,
    modal,
    dialog,
    btn,
    onChoose: (ids) => units(null, ids),
    onConfirm(groupId, scope, title) {
      if (clock.locked && scope) return requestTime();
      // Creating a group and assigning it is a single, reversible choice.
      const draft = structuredClone(s);
      if (title != null) {
        const saved = S.saveSquad(draft, title, selection);
        if (!saved.ok) return error(saved.reason);
        groupId = saved.id;
      }
      const result = S.setGuard(draft, groupId, scope);
      if (!result.ok) return error(result.reason);
      const group = draft.squads.find((g) => g.id === groupId);
      const info = !scope
        ? 'Guard duty ended. Current journeys will finish.'
        : result.moves.length
          ? result.moves.length + ' on the move.'
          : 'Watching for border changes.';
      Object.assign(s, draft);
      accept(result, group.name + ' · ' + info, !!scope);
    },
  });
}
function ordersPanel() {
  const reachable = S.orderTargets(s, moving);
  const list = (ownedHere) =>
    reachable.filter((i) => owned(i) === ownedHere).sort((a, b) => name(a).localeCompare(name(b)));
  const attacks = list(false),
    defense = list(true);
  const summary = Object.keys(group)
    .map((type) => {
      const count = s.units.filter((u) => u.type === type && moving.includes(u.id)).length;
      return count ? '<span>' + group[type] + ' × ' + count + '</span>' : '';
    })
    .join('');
  return (
    '<div class="pad"><div class="row between"><span class="eyebrow">Troop orders</span>' +
    sq('cancelMove', 'X', 'Cancel orders') +
    '</div>' +
    '<h2>' +
    moving.length +
    ' selected</h2><div class="unit-summary row wrap">' +
    summary +
    '</div>' +
    '<p class="order-help">Click a highlighted country to attack or defend. Shift-click troops to change your selection.</p>' +
    '<div class="pair">' +
    btn('selectAll', icon('Users') + ' Select all', 'secondary') +
    btn('units', 'Manage groups', 'secondary') +
    '</div>' +
    (attacks.length
      ? line +
        '<div class="eyebrow">Attack</div><div class="row wrap orders-picks">' +
        attacks.map(chip).join('') +
        '</div>'
      : '') +
    (defense.length
      ? line +
        '<div class="eyebrow">Defend</div><div class="row wrap orders-picks">' +
        defense.map(chip).join('') +
        '</div>'
      : '') +
    (!reachable.length
      ? '<p>No destinations for this selection. Try a different group, train at another holding or check your agreements.</p>'
      : '') +
    line +
    btn('cancelMove', 'Cancel selection', 'secondary full') +
    '</div>'
  );
}
function renderOrder() {
  const tray = $('route');
  tray.hidden = !moving || target == null;
  if (tray.hidden) {
    tray.innerHTML = '';
    return;
  }
  const plan = S.previewOrder(s, moving, target);
  const head =
    '<div class="row between"><span class="row">' +
    flag(target) +
    '<b>' +
    show(target) +
    '</b></span>' +
    sq('untarget', 'X', 'Choose a different destination') +
    '</div>';
  if (!plan.ok) {
    tray.innerHTML =
      head +
      (S.relation(s, target)
        ? '<p>' +
          html(agreementBlock(s, target)) +
          '</p>' +
          btn('reviewPact:' + target, 'Review agreement', 'secondary full')
        : '<p>' + html(plan.reason) + '</p>' + btn('units', 'Change groups', 'secondary full'));
    return;
  }
  const count = plan.units.length;
  const mission = plan.rebels ? (plan.enough ? 'Reconquer' : 'Reinforce') : plan.attack ? 'Attack' : 'Defend';
  const top = mission + ' with ' + count + ' group' + (count === 1 ? '' : 's');
  const eta = 'Arrive on day ' + (s.day + plan.days);
  const price = plan.attack
    ? ' · ' +
      plan.cost +
      ' influence' +
      (plan.enclosureDiscount ? ' · Surrounded −' + plan.enclosureDiscount : '') +
      (plan.discount ? ' · Match −' + plan.discount : '')
    : plan.rebels
      ? plan.enough
        ? ' · Up to ' + plan.risk + ' losses'
        : ' · Need ' + plan.needed + ' more'
      : ' · Friendly move';
  const skipped = plan.skipped?.length ? ' · ' + plan.skipped.length + ' stay behind' : '';
  const button =
    plan.affordable || !plan.attack
      ? btn('sendOrder', icon(plan.attack ? 'Flag' : 'Shield') + ' ' + top, 'primary full')
      : btn(
          waitForInfluence ? 'pause' : 'wait',
          waitForInfluence ? 'Pause waiting' : 'Run until ready · Need ' + plan.shortfall + ' influence',
          'secondary full',
        );
  const exposed = S.exposedBorder(s, plan.units);
  const assigned = S.guardDuty(s);
  const standingNote = plan.units.some((id) => assigned.has(id))
    ? '<small class="gold">Assigned units resume guard duty after this trip.</small>'
    : '';
  const warning =
    exposed == null
      ? ''
      : '<small class="gold">This leaves ' + show(exposed) + ' undefended during a challenge.</small>';
  const risk = battleNote(plan.battle)
    ? '<small class="' +
      (plan.battle?.repel ? 'danger' : plan.losses ? 'gold' : 'aqua') +
      '">' +
      battleNote(plan.battle) +
      '</small>'
    : '';
  const capitulation = plan.surrender
    ? '<small class="gold">' + surrenderNote(plan.surrender) + '</small>'
    : '';
  tray.innerHTML =
    head +
    '<small>' +
    eta +
    price +
    skipped +
    '</small>' +
    capitulation +
    risk +
    warning +
    standingNote +
    button;
}
function dispatch(ids, to, focus = false) {
  if (clock.locked) return requestTime();
  if (!ids || to == null) return;
  const order = S.order(s, ids, to, campaign + '-' + s.operations);
  if (!order.ok) return error(order.reason);
  spot = null;
  selected = to;
  collapsed = false;
  accept(order, 'Groups heading to ' + name(to) + ' · Arrival by day ' + (s.day + order.days));
  if (focus) map.focus(to);
}
function command(section = 'borders') {
  clearAdvisory();
  deployments = overview({
    s,
    rows: borders(s),
    pockets: enclosures(s),
    lossAt,
    btn,
    icon,
    flag,
    html,
    show,
    modal,
    section,
  });
}
function clearAdvisory() {
  clearTimeout(alertTimer);
  $('dispatch-alert').hidden = true;
}
function advisory(title, message, urgent = false, destination = 'command') {
  clearAdvisory();
  const alert = $('dispatch-alert');
  alert.innerHTML =
    btn(
      destination,
      icon(urgent ? 'TriangleAlert' : 'ClipboardList') +
        '<span><b>' +
        html(title) +
        '</b><small>' +
        html(message) +
        '</small></span>' +
        icon('ChevronRight'),
      'summary',
    ) + sq('dismissAlert', 'X', 'Dismiss reminder');
  alert.hidden = false;
  if (!urgent) alertTimer = setTimeout(clearAdvisory, 14000);
}
function pocketNote(id) {
  const p = S.enclosure(s, id);
  if (!p || s.attacks.some((a) => a.to === id)) return '';
  return (
    '<div class="pocket-note"><b class="gold">Surrounded' +
    (p.discount ? ' · Half price' : '') +
    '</b><p>' +
    (p.eligible
      ? 'Joins for free after ' +
        (p.required - p.days) +
        ' more game day' +
        (p.required - p.days === 1 ? '' : 's') +
        ' if still surrounded.'
      : html(p.reason)) +
    '</p>' +
    (p.eligible ? progressBar(p.days, p.required) : '') +
    '</div>'
  );
}
function defenseKey() {
  const legend = [
    ['#e2615a', 'Challenge'],
    ['#36b69a', 'Guarded'],
    ['#62ace9', 'Incoming'],
    ['#ef993f', 'Open'],
    ['#ffe39a', 'Surrounded'],
  ];
  return (
    '<div class="defense-key"><div class="row wrap">' +
    legend
      .map(
        ([color, label]) =>
          '<span><i class="d-swatch" style="background:' + color + '"></i>' + label + '</span>',
      )
      .join('') +
    '</div>' +
    btn('command', icon('ShieldCheck') + ' Cover borders', 'secondary full') +
    '</div>'
  );
}
function statusLink(rows) {
  const count = rows.filter((r) => r.guards).length;
  const title = s.warnings.length
    ? s.warnings.length + ' challenge' + (s.warnings.length === 1 ? '' : 's')
    : rows.length
      ? count + ' / ' + rows.length + ' guarded'
      : S.readyUnits(s).length + ' ready';
  return btn(
    'command',
    icon(s.warnings.length ? 'TriangleAlert' : 'ShieldCheck') +
      '<span>' +
      title +
      '</span><b class="end">Defense</b>',
    'coverage-link full' + (s.warnings.length ? ' danger' : ''),
    'Border command · Troops, development and defenses',
  );
}
function focusPlace(p, zoom = true) {
  if (!p) return;
  if (dialog.open) dialog.close();
  clearSelection();
  prefs.bordersOnly = false;
  placing = false;
  spot = p;
  selected = p.country;
  collapsed = false;
  layer = 'Regions';
  render();
  save();
  $('panel').scrollTop = 0;
  if (zoom) {
    const city = p.kind === 'city';
    let scale = 42;
    if (!city) {
      const pts = p.path.match(/[0-9.]+,[0-9.]+/g).map((s) => s.split(',').map(Number));
      const xs = pts.map((a) => a[0]),
        ys = pts.map((a) => a[1]);
      const w = Math.max(...xs) - Math.min(...xs),
        h = Math.max(...ys) - Math.min(...ys);
      scale = Math.min(68, Math.max(6, Math.min((map.v.w - 365) / (w * 1.25), map.v.h / (h * 1.5))));
    }
    map.center(p.x, p.y, scale);
  }
}
function pick(id, zoom) {
  spot = null;
  if (moving) {
    if (id >= 0) {
      target = id;
      selected = id;
      collapsed = false;
      if (zoom) map.focus(id, zoom);
    } else target = null;
    waitForInfluence = false;
    render();
    return;
  }
  if (placing) {
    placing = false;
  }
  if (id < 0) {
    collapsed = true;
  } else {
    selected = id;
    collapsed = false;
    $('panel').scrollTop = 0;
  }
  render();
  save();
  if (zoom && id >= 0) map.focus(id, zoom);
}
const map = new AtlasMap($('map'), $('mini'), {
  projection: (isGlobe) => {
    $('game').classList.toggle('globe', isGlobe);
    document.querySelector('[data-act="globe"]')?.setAttribute('aria-pressed', String(isGlobe));
    $('hover').hidden = true;
  },
  unit: (id, additive) => !!s && !placing && planMove(id, additive),
  stack(country) {
    if (!s || moving || placing) return;
    pick(country);
    if (owned(country)) units();
  },
  facility: visitFacility,
  offset: () => (collapsed || innerWidth < 680 ? 0 : $('left').offsetWidth * 0.51),
  fallback: () => {
    toast('Using the lightweight map. All countries are playable.');
    document.querySelectorAll('.only3d').forEach((b) => (b.hidden = true));
  },
  select: (id, x, y) => {
    if (placing) {
      const r = S.relocate(s, selected, x, y);
      if (!r.ok) {
        toast(r.reason);
        return;
      }
      placing = false;
      toast('Capital placed.');
      save();
      render();
      return;
    }
    pick(id);
  },
  place: focusPlace,
  hover: (id, x, y, poi) => {
    const a = $('hover');
    a.hidden = !poi && (id < 0 || id === selected);
    if (!a.hidden) {
      a.textContent = poi ? poi.name + ' · ' + poi.label : name(id);
      a.style.left = Math.max(5, Math.min(map.v.w - a.offsetWidth - 5, x + 14)) + 'px';
      a.style.top = Math.max(y - 38, 4) + 'px';
    }
  },
});
document.querySelector('.seal').innerHTML = rose(false);
document.querySelector('#lookup span').innerHTML = icon('Search');
$('controls').innerHTML =
  `<button type="button" data-act="north" id="north" title="Face north" aria-label="Face north">${rose(true)}</button>
 <div class="glass">${sq('globe', 'Earth', 'Toggle globe view (G)') + sq('plus', 'Plus', 'Zoom in') + sq('minus', 'Minus', 'Zoom out') + line + sq('world', 'Maximize2', 'View whole world on the flat map') + sq('focus', 'LocateFixed', 'Go to selection')}</div>
 <div class="glass only3d">${sq('tilt', 'Box', 'Switch camera tilt') + sq('left', 'RotateCcw', 'Rotate left') + sq('right', 'RotateCw', 'Rotate right')}</div>`;
const planning = () => !!((moving && !waitForInfluence) || placing);
function updateCountdown() {
  const t = $('remaining');
  if (!t) return;
  const display = clock.locked ? 'Unlock time' : clock.display;
  if (t.textContent !== display) t.textContent = display;
  t.parentNode.classList.toggle('ending', clock.remaining <= 60000);
}
function renderBar(rows = s ? borders(s) : []) {
  $('game').classList.toggle('started', !!s);
  $('status').innerHTML =
    divide +
    (s
      ? btn(
          'home',
          flag(s.home) + '<strong class="nation">' + html(s.factions[0].name) + '</strong>',
          '',
          'Go home',
        ) +
        btn(
          'standings',
          icon('Flag') + S.total(s) + ' / ' + (s.victory ? N.length : S.GOAL),
          '',
          'Standings',
        ) +
        btn(
          'income',
          icon('Coins') + s.points + ' <span class="gain">+' + S.income(s) + '/day</span>',
          'gold',
          'Development points',
        ) +
        btn(
          'income',
          icon('Compass') + s.influence + ' <span class="gain">+' + S.influenceIncome(s) + '/day</span>',
          'aqua',
          'Influence for expansion',
        )
      : '<span class="era">' + (B.design.length ? 'Custom map' : 'Modern world') + '</span>');
  const nav = (a, k, t) => btn(a, icon(k) + '<span>' + t + '</span>', '', t);
  $('actions').innerHTML =
    (s
      ? nav('goals', 'Target', 'Goals') +
        nav('policy', 'Landmark', 'Policy') +
        nav('units', 'Shield', 'Troops') +
        nav('citizens', 'Users', 'Citizens') +
        nav('news', 'Newspaper', 'News')
      : nav('borders', 'Map', 'Edit borders')) +
    nav('practice', 'NotebookPen', 'Practice') +
    nav('academy', 'GraduationCap', 'Academy') +
    divide +
    sq('music', prefs.music ? 'Volume2' : 'VolumeX', prefs.music ? 'Mute music' : 'Play music') +
    sq('guide', 'CircleHelp', 'How to play') +
    sq('settings', 'Settings', 'Settings');
  $('clock').hidden = !s;
  $('mission').hidden = !s;
  if (s) {
    const stopped = paused || planning() || clock.locked;
    $('clock').innerHTML =
      '<span>Day ' +
      s.day +
      '</span>' +
      divide +
      (planning()
        ? '<span>Planning</span>'
        : sq('pause', stopped ? 'Play' : 'Pause', stopped ? 'Play' : 'Pause') +
          [1, 2, 4]
            .map((k) =>
              btn('speed:' + k, k + '×', k === speed && !stopped ? 'active' : '', 'Play at ' + k + '×'),
            )
            .join('')) +
      divide +
      btn(
        'time',
        icon('Timer') + '<b id="remaining"></b>',
        'time',
        clock.locked ? 'Solve to unlock more time' : 'Playing time until the next math break',
      );
    updateCountdown();
    const goals = S.goals(s);
    const united = S.total(s) === N.length;
    const next = united
      ? {
          current: Math.min(s.civic.days, S.citizens.STREAK),
          target: S.citizens.STREAK,
          description:
            s.civic.best >= S.citizens.STREAK
              ? 'Happy world · Best ' + s.civic.best + ' days'
              : 'Keep every country at 40%+',
        }
      : goals.find((g) => !g.done);
    const leader = s.factions.slice(1).sort((a, b) => S.total(s, b.id) - S.total(s, a.id))[0];
    $('mission').innerHTML =
      btn(
        united ? 'citizens' : 'goals',
        '<div class="row between"><span class="eyebrow">' +
          icon('Target') +
          ' Next goal</span><small>' +
          (next ? next.current + ' / ' + next.target : 'Complete') +
          '</small></div>' +
          '<strong>' +
          html(next?.description || 'All goals reached') +
          '</strong>' +
          (next ? progressBar(next.current, next.target) : ''),
        'full objective',
      ) +
      btn(
        'standings',
        icon('Trophy') +
          '<span>' +
          (S.total(s, leader.id) ? html(leader.name) : 'No rivals left') +
          '</span><b class="end">' +
          S.total(s, leader.id) +
          '</b>',
        'full rival',
        'Strongest rival · Open standings',
      ) +
      statusLink(rows) +
      citizens.link();
  }
  $('news').hidden = !s || !s.news.length;
  if (s)
    $('news').innerHTML = btn(
      'news',
      icon(s.warnings.length ? 'TriangleAlert' : 'Radio') +
        '<span>' +
        html(
          s.warnings.length
            ? 'Challenge in ' + name(s.warnings[0].target) + ' · Day ' + s.warnings[0].due
            : s.news[0]?.text,
        ) +
        '</span>',
      s.warnings.length ? 'danger' : '',
      'News',
    );
}
function progressBar(current, target) {
  return '<div class="meter"><i style="width:' + Math.min(100, (100 * current) / target) + '%"></i></div>';
}
function chip(i) {
  return btn('pick:' + i, flag(i) + show(i), target === i ? 'chip active' : 'chip');
}
function facts(n) {
  const ports = s?.countries[n.id].built.includes('harbor') ? S.harborExtras(n.id).length : 0;
  const sea = n.seaNeighbors.length + ports;
  const d = DungeonCountryProfiles.get(n.code);
  const label = (k, t, v) => '<div>' + icon(k) + t + '<b>' + v + '</b></div>';
  return (
    '<div class="facts">' +
    label('MapPin', 'Capital', html(cap(n.id).name)) +
    (n.custom
      ? label('Map', 'Borders', 'Custom')
      : label('Users', 'Population', compact(d?.population?.value))) +
    label('Route', 'Connections', n.neighbors.length + ports + (sea ? ' · ' + sea + ' by sea' : '')) +
    '</div>'
  );
}
let viewer = null,
  watch = false,
  loadingCity = false;
function hasDistrict(id) {
  return !N[id].custom;
}
function exploreBtn(id) {
  if (!hasDistrict(id)) return '';
  return btn(
    'explore',
    icon('MapPinned') + ' Explore ' + html(DungeonCapitals.get(id).name) + (map.table ? ' in 3D' : ''),
    'secondary full explore-city',
  );
}
function visitFacility(id, project) {
  const c = s?.countries[id];
  if (!c || moving || placing || !Object.hasOwn(S.BUILDINGS, project)) return;
  pick(id);
  if (!c.built.includes(project) && !S.projects(c).some((p) => p.key === project)) {
    if (owned(id)) buildMenu(project);
    return;
  }
  if (hasDistrict(id)) explore(false, project);
  else toast(name(id) + ' · ' + S.BUILDINGS[project].name + ' · Custom map');
}
async function explore(isKnox = false, project = null) {
  if (dialog.open) dialog.close();
  if (viewer || loadingCity) return;
  const id = selected;
  if (!isKnox && !hasDistrict(id)) return;
  loadingCity = true;
  const code = isKnox ? 'KNOX' : N[id].code;
  try {
    const db = await loadCity(code);
    if (selected !== id || document.querySelector('dialog[open]')) return;
    watch = !!(!isKnox && owned(id) && S.projects(s.countries[id]).length && !paused);
    const game =
      !s || isKnox
        ? null
        : {
            get time() {
              return clock.locked ? 'Unlock' : clock.display;
            },
            get running() {
              return watch && owned(id) && !paused && !clock.locked;
            },
            snapshot() {
              const c = s.countries[id];
              return {
                holding: s.owners[id] >= 0,
                canManage: owned(id),
                day: s.day,
                points: s.points,
                construction: S.constructionInfo(s, id),
                meter: buildingMeter(s, id),
                defs: S.BUILDINGS,
                built: c.built,
                color: s.factions[s.owners[id]]?.color || '#dea956',
              };
            },
            check: (k) => S.canBuild(s, id, k),
            start(k) {
              if (clock.locked) {
                requestTime();
                return false;
              }
              const r = S.build(s, id, k);
              if (!r.ok) return false;
              watch = true;
              return accept(r);
            },
            toggle() {
              if (!owned(id)) return;
              if (clock.locked) {
                requestTime();
                return;
              }
              if (this.running) {
                paused = true;
              } else {
                watch = true;
                resume();
              }
              save();
              render();
            },
          };
    viewer = openCity({
      icon,
      btn,
      sq,
      html,
      quality: prefs.quality,
      allow3D: !!map.table,
      db,
      code,
      game,
      country: isKnox ? 'Tennessee' : name(id),
      onClose() {
        viewer = null;
        watch = false;
        save();
        render();
      },
    });
    if (project) viewer.visitProject(project);
  } catch (e) {
    console.error(e);
    document.getElementById('local-atlas')?.remove();
    toast('Could not open the city. Keep the atlas-ui folder together with the game.');
  } finally {
    loadingCity = false;
  }
}

function spotCard() {
  if (!spot || spot.country !== selected) return '';
  const reg = regionFor(spot);
  const nearby = placesIn(spot.country).cities.filter((c) => c !== spot && reg && c.region === reg.name);
  const links = nearby.slice(0, 5);
  if (nearby.includes(knox) && !links.includes(knox)) links.unshift(knox);
  return (
    '<section class="spot"><div class="row between"><span class="eyebrow">' +
    (spot.kind === 'city' ? 'City' : 'Region') +
    '</span>' +
    sq('clearPlace', 'X', 'Clear location') +
    '</div><h3>' +
    html(spot.name) +
    '</h3>' +
    (reg && reg !== spot ? btn('place:' + reg.id, html(reg.name) + icon('ArrowUpRight'), 'textlink') : '') +
    (spot === knox
      ? btn('knox', icon('Map') + ' Explore Knoxville' + (map.table ? ' in 3D' : ''), 'primary full')
      : '') +
    (links.length
      ? '<div class="row wrap">' +
        links.map((c) => btn('place:' + c.id, html(c.name), 'chip')).join('') +
        '</div>'
      : '') +
    '</section>'
  );
}
function browsePlaces(kind = 'cities') {
  const p = placesIn(selected);
  const set = p[kind];
  const list = kind === 'regions' ? set.slice().sort((a, b) => a.name.localeCompare(b.name)) : set;
  modal(
    name(selected),
    ' <div class="row">' +
      btn('browse:cities', 'Cities · ' + p.cities.length, kind === 'cities' ? 'active' : 'secondary') +
      btn('browse:regions', 'Regions · ' + p.regions.length, kind === 'regions' ? 'active' : 'secondary') +
      '</div>' +
      exploreBtn(selected) +
      (selected === knox.country
        ? '<p>' +
          btn('knox', icon('Map') + ' Explore Knoxville' + (map.table ? ' in 3D' : ''), 'primary full') +
          '</p>'
        : '') +
      '<p>Choose a place to zoom in. Search above the map for places in any country.</p>' +
      list.map((p) => placeButton(p)).join(''),
  );
}
function placeButton(p) {
  return btn(
    'place:' + p.id,
    icon(p.kind === 'region' ? 'Map' : 'MapPin') +
      '<div><b>' +
      html(p.name) +
      '</b><small>' +
      (p.kind === 'region' ? 'Region' : 'City') +
      ' · ' +
      html(p.label) +
      '</small></div><span class="end">' +
      icon('ChevronRight') +
      '</span>',
    'listbtn',
  );
}
function panel() {
  const n = N[selected],
    owner = s?.factions[s.owners[selected]],
    own = owned(selected);
  if (collapsed) return btn('expand', flag(selected) + show(selected) + icon('PanelLeftOpen'), 'full');
  const head = (t) =>
    '<div class="cardhead"><span class="eyebrow">' +
    t +
    '</span>' +
    sq('hide', 'PanelLeftClose', 'Minimize country panel') +
    '</div>';
  if (moving) return ordersPanel();
  const identity =
    '<div class="identity row">' +
    flag(selected) +
    '<div><h1>' +
    show(selected) +
    '</h1><small>' +
    html(n.region) +
    '</small></div></div>';
  const geography = placing
    ? ''
    : spotCard() +
      exploreBtn(selected) +
      btn(
        'browse:cities',
        icon('Map') + ' Cities & regions ' + icon('ChevronRight'),
        'secondary full browse',
      );
  const profile = btn(
    'profile',
    (n.custom ? 'Map details ' : 'Country profile ') + icon('ArrowUpRight'),
    'textlink',
  );
  if (!s)
    return (
      head('Choose your nation') +
      '<div class="pad">' +
      identity +
      geography +
      '<p class="intro">Choose from ' +
      N.length +
      ' countries. Grow your economy and race eight rivals to 25.</p>' +
      line +
      facts(n) +
      '<div class="row between">' +
      profile +
      btn('random', icon('Shuffle') + ' Surprise me', 'textlink') +
      '</div>' +
      line +
      btn('lead', 'Lead ' + show(selected) + icon('ArrowRight'), 'primary full') +
      '</div>'
    );
  const warn = s.warnings.find((w) => w.target === selected),
    pact = S.relation(s, selected);
  const frontiers = front(),
    can = frontiers.includes(selected);
  let t =
    head(
      own
        ? selected === s.home
          ? s.countries[selected].rebels
            ? 'Home in rebellion'
            : 'Home nation'
          : s.countries[selected].rebels
            ? 'In rebellion'
            : 'Your territory'
        : owner
          ? html(owner.personality) + ' rival'
          : 'Independent nation',
    ) +
    '<div class="pad">' +
    identity;
  if (placing)
    return (
      t +
      '<p>Click on land in ' +
      show(selected) +
      ' to place the capital.</p>' +
      line +
      btn('cancelPlace', 'Cancel', 'secondary full') +
      '</div>'
    );
  const tools = { btn, icon, flag, name };
  if (layer === 'Buildings')
    return (
      t + (own ? citizens.panel(selected) : '') + buildingPanel(s, selected, buildingFilter, tools) + '</div>'
    );
  if (layer === 'Defense') t += defenseKey();
  if (warn)
    t += btn(
      'command',
      icon('TriangleAlert') +
        ' Challenge by day ' +
        warn.due +
        (S.guardRisk(s, selected) ? ' · Loss risk' : ''),
      'danger full order-cta',
    );
  if (owner && !own) t += '<p>Led by ' + html(owner.name) + '</p>';
  if (own) {
    const ready = new Set(S.readyUnits(s));
    const here = s.units.filter((u) => u.country === selected && ready.has(u.id)).length;
    t +=
      '<div class="joy-commands">' +
      btn('units', icon('Shield') + ' Move troops · ' + here + ' here', 'primary full') +
      btn('train', 'Train', 'secondary') +
      '</div>' +
      citizens.panel(selected) +
      buildingStrip(s, selected, tools) +
      geography;
    t +=
      '<div class="row between muted">' +
      html(cap(selected).name) +
      btn('edit', icon('Pencil') + ' Customize', 'textlink') +
      '</div>' +
      line;
    t +=
      '<div class="pair">' +
      btn('build', icon('Hammer') + ' Build', 'secondary') +
      btn('citizens', icon('Users') + ' Citizens', 'secondary') +
      btn('city', icon('Focus') + ' Capital', 'secondary') +
      btn('policy', icon('Landmark') + ' ' + html(S.POLICIES[s.policy].name), 'secondary') +
      '</div>';
    t +=
      '<div class="row between">' +
      profile +
      btn('direct', 'Defend here ' + icon('Shield'), 'textlink') +
      '</div>';
  } else {
    if (owner) {
      const local = s.units.filter(
        (u) => u.country === selected && !u.move && !u.transit && u.owner === owner.id,
      );
      const types = Object.keys(S.TROOPS)
        .map((type) => {
          const n = local.filter((u) => u.type === type).length;
          return n ? `<span>${piece(type)} ${group[type]} × ${n}</span>` : '';
        })
        .join('');
      if (types)
        t += `<div class="local-troops"><b>Stationed here · ${local.length}</b><div>${types}</div></div>`;
    }
    const pending = s.attacks.find((a) => a.to === selected);
    if (pact)
      t +=
        '<div class="pocket-note"><b class="gold">Attack blocked</b><p>' +
        html(agreementBlock(s, selected)) +
        '</p>' +
        btn('reviewPact:' + selected, icon('Handshake') + ' Review agreement', 'secondary full') +
        '</div>';
    else t += pocketNote(selected);
    if (owner && !pending) {
      const extra = S.surrender(s, selected);
      if (extra)
        t +=
          '<div class="pocket-note"><b class="gold">Rival capital</b><p>' +
          surrenderNote(extra) +
          '</p></div>';
      else if (selected !== owner.home && s.owners[owner.home] === owner.id)
        t += btn(
          'inspect:' + owner.home,
          icon('Flag') + ' View home country · ' + show(owner.home),
          'textlink full',
        );
    }
    if (pending) t += '<p class="order-cta aqua">Troops arriving on day ' + pending.due + '</p>';
    else if (can) t += btn('direct', icon('Flag') + ' Attack · choose troops', 'primary full order-cta');
    t += buildingStrip(s, selected, tools) + geography;
    if (!pending && !pact) t += matchupInfo(selected);
    t +=
      '<div class="row between">' +
      profile +
      btn('pact', icon('Handshake') + ' Agreements', 'textlink') +
      '</div>';
    if (!pending && !can)
      t +=
        line +
        facts(n) +
        (pact
          ? ''
          : '<p class="muted">Choose a country next to your territory or connected by a sea route.</p>');
  }
  if (frontiers.length) {
    const list = frontiers
      .slice()
      .sort(
        (a, b) =>
          Number(n.neighbors.includes(b)) - Number(n.neighbors.includes(a)) || name(a).localeCompare(name(b)),
      );
    t +=
      line +
      '<div class="row between"><span class="eyebrow">' +
      'Frontier' +
      '</span>' +
      btn('front', 'See all ' + frontiers.length + icon('ChevronRight'), 'textlink') +
      '</div>' +
      '<div class="row wrap">' +
      list.slice(0, 5).map(chip).join('') +
      '</div>';
  } else if (S.total(s) < N.length) t += line + btn('treaties', 'Manage agreements', 'secondary full');
  return t + '</div>';
}
function matchupInfo(id) {
  const m = S.matchup(s, id);
  return (
    '<div class="matchup"><div class="row between"><b>' +
    group[m.focus] +
    ' focus × ' +
    m.pressure +
    '</b><span class="aqua">' +
    icon('Compass') +
    ' ' +
    m.cost +
    '</span></div>' +
    '<small>' +
    group[m.counter] +
    ' bonus · ' +
    m.support +
    ' of ' +
    m.pressure +
    ' matched' +
    (m.discount ? ' · Save ' + m.discount : '') +
    '</small>' +
    btn('train', 'Train groups ' + icon('ChevronRight'), 'textlink') +
    '</div>'
  );
}
function resources() {
  const policies = S.POLICIES;
  const card = (glyph, name, amount, rate, body, cls) =>
    '<div class="resource ' +
    cls +
    '"><div class="row">' +
    icon(glyph) +
    '<b>' +
    name +
    '</b><span class="end">' +
    amount +
    ' · +' +
    rate +
    '/day</span></div><p>' +
    body +
    '</p></div>';
  modal(
    'Empire economy',
    card(
      'Coins',
      'Development',
      s.points,
      S.income(s),
      'Each country normally adds one point per day. Cities, universities and trade add more. A Golden Age boosts local output by 25%. Unrest halves it.',
      'gold',
    ) +
      card(
        'Compass',
        'Influence',
        s.influence + ' / ' + S.influenceCap(s),
        S.influenceIncome(s),
        'Spend influence to add countries. Industrial districts and every five holdings raise daily income. New territory and universities increase capacity.',
        'aqua',
      ) +
      '<p>Each country has its own supply of materials. Click a gray building to see the cost and available slots.</p>' +
      btn('command', icon('ClipboardList') + ' Where should I spend points?', 'secondary full action-tip') +
      '<div class="pair">' +
      btn('policy', icon('Landmark') + ' ' + html(policies[s.policy].name) + ' policy', 'secondary') +
      btn('goals', icon('Target') + ' Goals', 'secondary') +
      '</div>',
  );
}
function policy() {
  const cooling = s.policyUntil > s.day;
  modal(
    'National policy',
    '<p>Choose one priority for your empire. ' +
      (cooling
        ? 'You can change again on day ' + s.policyUntil + '.'
        : 'A new policy stays in force for at least 10 days.') +
      '</p><div class="stack">' +
      Object.entries(S.POLICIES)
        .map(
          ([k, p], i) =>
            '<div class="option ' +
            (k === s.policy ? 'current' : '') +
            '">' +
            icon(['TrendingUp', 'Factory', 'Handshake'][i]) +
            '<div><b>' +
            html(p.name) +
            '</b><small>' +
            html(p.description) +
            '</small></div>' +
            (k === s.policy
              ? '<b class="aqua">' + icon('Check') + ' Active</b>'
              : btn('setPolicy:' + k, 'Choose', 'secondary', 'Choose ' + p.name, cooling)) +
            '</div>',
        )
        .join('') +
      '</div>' +
      line +
      btn('income', icon('Coins') + ' View economy', 'secondary full'),
  );
}
function objectives() {
  const goals = S.goals(s);
  const ordered = [...goals].sort((a, b) => Number(a.done) - Number(b.done));
  modal(
    'Empire goals',
    '<div class="row between"><b>' +
      goals.filter((g) => g.done).length +
      ' of ' +
      goals.length +
      ' completed</b>' +
      btn('standings', icon('Trophy') + ' Standings', 'secondary') +
      '</div>' +
      btn(
        'citizens',
        icon('Users') +
          ' Citizens · ' +
          (s.civic.best >= S.citizens.STREAK
            ? 'Happy world medal earned'
            : 'Keep the whole world happy for ' + S.citizens.STREAK + ' days'),
        'secondary full',
      ) +
      '<p>Complete goals in any order. Rewards go straight into your reserves, up to your influence limit.</p><div class="stack">' +
      ordered
        .map(
          (g) =>
            '<div class="option"><div><div class="row between"><b>' +
            html(g.name) +
            '</b>' +
            (g.done
              ? '<span class="aqua">' + icon('CircleCheck') + ' Earned</span>'
              : g.current + ' / ' + g.target) +
            '</div>' +
            '<small>' +
            html(g.description) +
            '</small>' +
            progressBar(g.current, g.target) +
            '<div class="reward row"><span class="gold">' +
            icon('Coins') +
            ' +' +
            g.points +
            ' points</span><span class="aqua">' +
            icon('Compass') +
            ' +' +
            g.influence +
            ' influence</span></div></div></div>',
        )
        .join('') +
      '</div>',
  );
}
function training(id = owned(selected) ? selected : s.home) {
  if (!owned(id)) return;
  openTraining({
    s,
    id,
    selected,
    name,
    show,
    html,
    btn,
    icon,
    piece,
    group,
    modal,
    dialog,
    confirm(site, quantities, squad) {
      if (clock.locked) return requestTime();
      const order = S.trainBatch(s, site, quantities, squad);
      if (!order.ok) return error(order.reason);
      const label = order.count === 1 ? '1 unit' : order.count + ' units';
      const assignment = order.squadName ? ' · ' + order.squadName : '';
      accept(order, label + ' trained in ' + name(site) + assignment);
      lossAt = null;
    },
  });
}
function render() {
  viewer?.refresh();
  const defense = s ? borders(s) : [];
  const pockets = s ? enclosures(s) : [];
  renderBar(defense);
  $('panel').innerHTML = panel();
  renderOrder();
  $('layers').innerHTML =
    Object.entries(layers)
      .filter(([l]) => s || ['Terrain', 'Political', 'Regions'].includes(l))
      .map(([l, k]) => btn('layer:' + l, icon(k) + '<span>' + l + '</span>', layer === l ? 'active' : '', l))
      .join('') +
    btn(
      'bordersOnly',
      icon(prefs.bordersOnly ? 'EyeOff' : 'Layers') + '<span>Borders only</span>',
      prefs.bordersOnly ? 'active' : '',
      'Borders only (B) · Hide state lines and city labels',
    );
  $('layers').lastElementChild.setAttribute('aria-pressed', String(prefs.bordersOnly));
  $('overview').lastElementChild.textContent = 'World overview';
  map.update({
    s,
    selected,
    spot,
    moving,
    target,
    front: moving ? S.orderTargets(s, moving) : front(),
    defense,
    enclosures: pockets,
    layer,
    buildingFilter,
    placing,
    ...prefs,
  });
}
function modal(title, content) {
  citizens.stop();
  dialog.innerHTML =
    '<div class="heading"><h2>' +
    html(title) +
    '</h2>' +
    sq('close', 'X', 'Close') +
    '</div><div class="content">' +
    content +
    '</div>';
  dialog.setAttribute('aria-label', title);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function error(reason) {
  if (!dialog.open) {
    toast(reason);
    return;
  }
  dialog.querySelector('.notice')?.remove();
  const a = document.createElement('p');
  a.className = 'notice';
  a.textContent = reason;
  dialog.querySelector('.content').prepend(a);
  dialog.scrollTop = 0;
}
function countryList(ids, action = 'locate') {
  return ids
    .map((i) =>
      btn(
        action + ':' + i,
        flag(i) +
          '<div><b>' +
          show(i) +
          '</b><small>' +
          html(cap(i).name) +
          '</small></div><span class="end">' +
          icon('ChevronRight') +
          '</span>',
        'listbtn',
      ),
    )
    .join('');
}
function difficulty() {
  const level = s?.difficulty ?? prefs.difficulty ?? 2;
  const { name, description } = S.DIFFICULTIES[level];
  return `<section class="rival-level">
    <div class="row between">
      <label for="rival-level">Campaign difficulty</label><strong id="rival-name">${name}</strong>
    </div>
    <input type="range" min="0" max="4" step="1" id="rival-level" value="${level}"
      aria-valuetext="${name}" aria-describedby="rival-effect">
    <div class="level-labels">${S.DIFFICULTIES.map(
      (d, i) =>
        `<button type="button" data-act="level:${i}" aria-pressed="${level === i}">${d.name}</button>`,
    ).join('')}</div>
    <p id="rival-effect">${description}</p>
    <small>${s ? 'Changes future turns. Existing troops and deadlines stay in place.' : 'Applies when you choose your home country.'} Math stays the same.</small>
  </section>`;
}
function changeDifficulty(level) {
  const d = S.DIFFICULTIES[level];
  if (!d || (s && !S.setDifficulty(s, level).ok)) return;
  if (!s) prefs.difficulty = level;
  $('rival-level').value = level;
  $('rival-level').setAttribute('aria-valuetext', d.name);
  $('rival-name').textContent = d.name;
  $('rival-effect').textContent = d.description;
  dialog
    .querySelectorAll('.level-labels button')
    .forEach((b, i) => b.setAttribute('aria-pressed', String(i === level)));
  save();
}
function setting() {
  const option = (key, label) =>
    '<label class="setting">' +
    label +
    '<input data-setting="' +
    key +
    '" type="checkbox" ' +
    (prefs[key] ? 'checked' : '') +
    '></label>';
  modal(
    'Settings',
    difficulty() +
      '<label class="setting">Graphics<select data-setting="quality">' +
      ['low', 'balanced', 'high']
        .map(
          (k) =>
            '<option ' +
            (prefs.quality === k ? 'selected' : '') +
            ' value="' +
            k +
            '">' +
            k[0].toUpperCase() +
            k.slice(1) +
            '</option>',
        )
        .join('') +
      '</select></label>' +
      option('motion', 'Map animation') +
      option('music', 'Orchestral music') +
      '<small>Meridian on the map · Contour Lines during math</small>' +
      option('sound', 'Sound effects') +
      line +
      '<h3>World map</h3><p>Draw a country, split off provinces or return to the original world. Each map keeps its own campaign.</p>' +
      btn('borders', icon('Map') + ' Edit borders', 'secondary full') +
      line +
      '<h3>Save & transfer</h3><p>Keep the folder in one place and return in the same Safari profile. Your backup includes the map design, current campaign, time, math journal and local parent PIN verifier. Keep it private.</p>' +
      '<div class="pair">' +
      btn('backup', icon('Download') + ' Download backup', 'secondary') +
      btn('restore', icon('Upload') + ' Restore backup', 'secondary') +
      '</div>' +
      '<p>To bring in Decimal Dungeon math history, open Academy and choose Move learning progress.</p>' +
      (s ? btn('new', 'Start a new world', 'secondary full') : '') +
      line +
      '<details><summary>About Atlas Command</summary><p>Modern world · Game connections and simulation statistics are fictional. Country profiles provide real-world figures and their sources.</p><p>Geography and shaded relief by Natural Earth. GEBCO_08 elevation via NASA. World Bank and UN statistics. Heritage sites from UNESCO. Original miniatures created in Blender. <a href="atlas-ui/licenses.txt" target="_blank" rel="noopener">Open-source credits</a>.</p></details>',
  );
}
function buildMenu(focus = '') {
  if (!owned(selected)) return;
  const { projects, slots, used } = S.constructionInfo(s, selected);
  const entries = Object.entries(S.BUILDINGS);
  const present = s.countries[selected].built;
  const priority = (k) =>
    k === focus ? 0 : projects.some((p) => p.key === k) ? 1 : present.includes(k) ? 3 : 2;
  const options = entries
    .sort(([a], [b]) => priority(a) - priority(b))
    .map(([k, b]) => {
      const check = S.canBuild(s, selected, k);
      const job = projects.find((p) => p.key === k);
      const built = present.includes(k);
      const label = b.cost + ' points · ' + b.materials + ' materials';
      const subtitle = job
        ? job.days + (job.days === 1 ? ' day left' : ' days left')
        : built
          ? 'Complete'
          : label;
      const action = job
        ? btn('cancelBuild:' + k, 'Cancel & refund', 'secondary', 'Cancel ' + b.name + ' and refund ' + label)
        : built
          ? hasDistrict(selected)
            ? btn('facility:' + selected + ',' + k, icon('Focus') + ' Visit', 'secondary', 'Visit ' + b.name)
            : ''
          : check.ok
            ? btn(
                'buy:' + k,
                icon('Hammer') + ' Build · ' + check.days + 'd',
                'primary',
                'Build ' + b.name + ' for ' + label,
              )
            : '<small class="gold">' + html(check.reason) + '</small>';
      return (
        '<article class="build-card' +
        (k === focus ? ' chosen' : '') +
        '"><div class="row">' +
        facilityIcon(k) +
        '<div><b>' +
        html(b.name) +
        '</b><small class="' +
        (built ? 'aqua' : 'gold') +
        '">' +
        subtitle +
        '</small></div></div>' +
        '<small>' +
        html(b.description) +
        (k === 'harbor' && S.harborExtras(selected).length
          ? ' New routes to ' + S.harborExtras(selected).map(show).join(', ') + '.'
          : '') +
        '</small>' +
        action +
        '</article>'
      );
    })
    .join('');
  modal(
    'Build in ' + name(selected),
    '<section class="construction"><div class="row between"><b class="gold">' +
      icon('Coins') +
      ' ' +
      s.points +
      ' points · +' +
      S.income(s) +
      '/day</b>' +
      btn('train', icon('Shield') + ' Train groups', 'secondary') +
      '</div>' +
      buildingMeter(s, selected) +
      '<small>' +
      (used >= slots
        ? 'All building slots are in use. Infantry training needs only points.'
        : 'Start several projects at once. Each uses one slot. Larger countries have more slots.') +
      '</small>' +
      '<div class="build-options">' +
      options +
      '</div>' +
      btn(
        'festival:' + selected,
        icon('Sparkles') +
          ' ' +
          (s.countries[selected].rebels
            ? 'Reclaim country'
            : 'Entertainment · ' + S.citizens.venues[s.countries[selected].venue].name),
        'secondary full',
      ) +
      '</section>',
  );
}
function reviewPact(id, ids = null) {
  const key = S.relation(s, id);
  if (!key) return;
  pactSelection = ids;
  const faction = s.factions[s.owners[id]];
  const connected = S.frontier({ ...s, pacts: {} }).includes(id);
  modal(
    'Review agreement',
    '<h3>' +
      flag(id) +
      ' ' +
      show(id) +
      '</h3><p>' +
      html(agreementBlock(s, id)) +
      '</p>' +
      '<p>' +
      (key === 'trade'
        ? 'Trade earns 1 point a day but still lets a rival challenge you.'
        : html(S.PACTS[key].description)) +
      (faction
        ? ' Ending it affects all ' + S.total(s, faction.id) + ' of ' + html(faction.name) + '’s holdings.'
        : '') +
      '</p>' +
      '<p>' +
      (connected
        ? 'You can review troops before sending an order.'
        : 'You will still need a land border or sea link to attack here.') +
      '</p>' +
      btn(
        'endPlan:' + id,
        'End ' + S.PACTS[key].name.toLowerCase() + (connected ? ' &amp; choose troops' : ''),
        'primary full',
      ) +
      btn('close', 'Keep agreement', 'textlink full'),
  );
}
function agreements() {
  const key = S.relation(s, selected),
    f = s.factions[s.owners[selected]];
  modal(
    'Agreements',
    '<p>' +
      show(selected) +
      (f ? ' · Covers all of ' + html(f.name) : '') +
      ' · ' +
      s.points +
      ' points</p>' +
      (key
        ? '<div class="row between">' +
          S.PACTS[key].name +
          btn('end', 'End agreement', 'secondary') +
          '</div>' +
          line
        : '') +
      '<div class="stack">' +
      Object.entries(S.PACTS)
        .map(([k, b]) => {
          const ok = S.canAgree(s, selected, k);
          return (
            '<div class="option"><div><b>' +
            b.name +
            '</b><small>' +
            b.description +
            '</small><small>' +
            html(ok.reason) +
            '</small></div>' +
            btn('agree:' + k, icon('Coins') + b.cost, 'secondary', 'Sign ' + b.name, !ok.ok) +
            '</div>'
          );
        })
        .join('') +
      '</div><p>Signing an agreement replaces any existing one and prevents orders against these countries.</p>' +
      btn('treaties', 'View all agreements', 'secondary full'),
  );
}
function news() {
  modal(
    'World news',
    s.warnings
      .map((w) => {
        const rival = s.factions[w.owner],
          id = s.owners.indexOf(w.owner);
        return (
          '<div class="option"><div><strong>' +
          html(rival.name) +
          ' challenges ' +
          show(w.target) +
          '</strong><p>Send a group here or make peace by day ' +
          w.due +
          '. A ' +
          group[S.matchup(s, id).counter] +
          ' match earns up to 10 extra influence.</p>' +
          btn('locate:' + w.target, 'Go there', 'secondary') +
          ' ' +
          btn('defend:' + w.target, 'Defend here', 'secondary') +
          btn('command', 'Review borders', 'secondary') +
          ' ' +
          btn('talk:' + id, 'Agreements', 'secondary') +
          '</div></div>'
        );
      })
      .join('') +
      s.news
        .map((a) =>
          btn(
            'locate:' + a.country,
            flag(a.country) + '<div><small>Day ' + a.day + '</small><br>' + html(a.text) + '</div>',
            'listbtn',
          ),
        )
        .join(''),
  );
}
function standings() {
  const sizes = s.factions.map((f) => s.units.filter((u) => !u.transit && u.owner === f.id).length);
  modal(
    'Standings',
    difficulty() +
      '<p>' +
      (s.winner === null
        ? 'First to 25 countries wins the race. You can keep playing afterward.'
        : html(s.factions[s.winner].name) + ' won the race! You can still unite the world.') +
      '</p>' +
      s.factions
        .slice()
        .sort((a, b) => S.total(s, b.id) - S.total(s, a.id))
        .map((f) => {
          const id = s.owners.indexOf(f.id);
          return btn(
            'locate:' + (s.owners[f.home] === f.id ? f.home : id),
            '<span class="swatch" style="background:' +
              f.color +
              '"></span>' +
              flag(f.home) +
              '<div><b>' +
              html(f.name) +
              '</b><small>' +
              html(f.personality) +
              (id >= 0 && f.id ? ' · ' + group[S.matchup(s, id).focus] + ' focus' : '') +
              '</small></div><strong class="end">' +
              sizes[f.id] +
              (sizes[f.id] === 1 ? ' unit' : ' units') +
              '<br><small>' +
              S.total(s, f.id) +
              (S.total(s, f.id) === 1 ? ' country' : ' countries') +
              '</small>' +
              '</strong>',
            'listbtn',
            '',
            id < 0,
          );
        })
        .join('') +
      line +
      btn('goals', icon('Target') + ' View goals and rewards', 'secondary full') +
      line +
      '<h3>Medals</h3><p>' +
      (s.medals.map((m) => icon('Medal') + ' ' + html(m)).join(' · ') ||
        'Complete a project or expand to earn a medal.') +
      '</p>',
  );
}
function generalEdit() {
  const f = s.factions[0],
    c = s.countries[selected];
  const field = (title, id, value) =>
    '<label>' + title + '<input maxlength="60" id="' + id + '" value="' + html(value) + '"></label>';
  modal(
    'Customize',
    '<div class="stack">' +
      field('Country name', 'cn', c.name || N[selected].name) +
      field('Capital', 'city', cap(selected).name) +
      field('Empire name', 'emp', f.name) +
      '<label>Empire color<input type="color" id="color" value="' +
      f.color +
      '"></label>' +
      btn('apply', 'Save changes', 'primary') +
      line +
      btn('relocate', icon('MapPinPlus') + ' Place capital on map', 'secondary') +
      (c.site ? btn('resetPlace', 'Restore original site', 'secondary') : '') +
      '</div>',
  );
}
function resume() {
  paused = false;
  clearSelection();
  placing = false;
}
function advance() {
  const previousUnits = s.units
    .filter((u) => !u.owner && !u.transit)
    .map((u) => [u.id, u.route?.at(-1) ?? u.move?.to ?? u.country]);
  const arrivals = new Set(s.attacks.map((a) => a.to));
  const homeAttacks = s.attacks.filter((a) => a.due === s.day + 1 && S.surrender(s, a.to)).map((a) => a.to);
  const priorReserves = s.reserves;
  const oldWinner = s.winner,
    owners = s.owners.slice(),
    previous = s.victory,
    before = S.income(s),
    medals = s.medals.length;
  const priorMood = citizens.summary(s);
  const { battles, defections } = S.tick(s);
  const mood = citizens.summary(s);
  const surrenders = homeAttacks.filter(owned).map((id) => s.factions[owners[id]].name);
  const setback = battles.find((b) => b.repelled);
  const report = battles.length
    ? 'Groups lost · You ' +
      battles.reduce((n, b) => n + b.lost, 0) +
      ' · Rivals ' +
      battles.reduce((n, b) => n + b.enemyLost, 0)
    : '';
  const added = N.filter((n) => owners[n.id] !== 0 && owned(n.id)).map((n) => n.id);
  if (added.length) {
    const gains = S.goals(s)
      .filter((g) => s.medals.slice(medals).includes(g.name))
      .map((g) => g.name + ' earned');
    if (report) gains.unshift(report);
    if (surrenders.length) gains.unshift(surrenders.join(' & ') + ' surrendered');
    if (s.reserves > priorReserves)
      gains.push(
        s.reserves -
          priorReserves +
          ' new group' +
          (s.reserves - priorReserves === 1 ? '' : 's') +
          ' at ' +
          name(s.home),
      );
    celebrate(
      added,
      S.total(s) === N.length
        ? 'World united'
        : !previous && s.victory
          ? 'World power · 25 countries'
          : surrenders.length
            ? 'Empire surrendered'
            : added.every((id) => !arrivals.has(id))
              ? 'Peaceful expansion'
              : 'New territory',
      S.income(s) - before,
      gains,
    );
  }
  if (waitForInfluence && moving && target != null) {
    const plan = S.previewOrder(s, moving, target);
    if (!plan.ok || plan.affordable) {
      paused = true;
      waitForInfluence = false;
      toast(plan.ok ? 'Ready. Review your order.' : plan.reason);
    }
  }
  save();
  const survivors = new Set(s.units.map((u) => u.id));
  const changed = new Set(defections);
  const lost = previousUnits.filter(([id]) => !survivors.has(id) && !changed.has(id));
  const latest = s.warnings.find((w) => w.due === s.day + S.CHALLENGE_DAYS);
  if (lost.length) lossAt = setback?.from ?? lost[0][1];
  const reclaimed = battles.find((b) => b.reconquered);
  if (reclaimed && !latest && !setback) {
    advisory(
      'Reconquered ' + name(reclaimed.country),
      'Happiness restored to 50%. ' + report,
      false,
      'citizens',
    );
  } else if (latest || lost.length || setback) {
    const rows = borders(s);
    const advice = recommendRecruit(s, rows, lossAt);
    const title = setback
      ? 'Turned back at ' + name(setback.country)
      : lost.length > 1
        ? lost.length + ' groups lost today'
        : lost.length
          ? '1 group lost in ' + name(lossAt)
          : name(latest.target) + ' challenged · Day ' + latest.due;
    const investment = !advice && !setback && !latest ? recommendProject(s, rows) : null;
    const detail = advice
      ? 'Recruit in ' + name(advice.id) + ' · ' + advice.cost + ' points. ' + advice.reason
      : investment
        ? 'Your borders are covered. Consider ' +
          S.BUILDINGS[investment.key].name.toLowerCase() +
          ' in ' +
          name(investment.id) +
          ' · ' +
          investment.cost +
          ' points.'
        : setback
          ? 'Choose a larger group in Troops before trying again.'
          : 'Review border coverage and available reserves.';
    if (latest) paused = true;
    if (viewer) {
      viewer.dialog.close();
      paused = true;
    }
    advisory(title, (report ? report + '. ' : '') + detail, paused);
  } else if (report && !added.length) {
    toast(report);
  } else if (oldWinner === null && s.winner !== null) {
    toast(s.factions[s.winner].name + ' won the race to 25. You can keep playing!');
  } else if (
    s.day % 30 === 0 &&
    s.points >= 100 &&
    !s.warnings.length &&
    !viewer &&
    !moving &&
    $('dispatch-alert').hidden
  ) {
    const rows = borders(s);
    const army = recommendRecruit(s, rows);
    const build = recommendProject(s, rows);
    if (army) advisory('An open border in ' + name(army.id), army.reason + ' Review reinforcements.');
    else if (build)
      advisory(
        'Invest in ' + name(build.id),
        S.BUILDINGS[build.key].name + ' · ' + build.cost + ' points. ' + build.reason,
      );
  }
  const firstRevolt = !priorMood.rebels && mood.rebels;
  if (firstRevolt || (!priorMood.unrest && mood.unrest)) {
    paused = true;
    if (viewer) viewer.dialog.close();
    const i = s.countries.findIndex((c, id) => owned(id) && (firstRevolt ? c.rebels : c.unrest));
    advisory(
      (firstRevolt ? 'Rebellion in ' : 'Unrest in ') + name(i),
      firstRevolt
        ? (defections.length ? defections.length + ' switched sides. ' : '') +
            'Reconquer with troops or win people back.'
        : 'Get back to 40% in 3 turns. Troops here will join the rebels!',
      true,
      'citizens',
    );
  } else if (s.civic.days === S.citizens.STREAK && s.medals.length > medals) {
    advisory(
      'Happy world medal earned!',
      'Your whole world stayed happy for ' + S.citizens.STREAK + ' days. Keep the streak going!',
      false,
      'citizens',
    );
    sound(880);
  }
  const focused = document.activeElement?.dataset.act;
  render();
  if (focused)
    document.querySelector('[data-act="' + CSS.escape(focused) + '"]')?.focus({ preventScroll: true });
}
function accept(r, msg, advances = true) {
  if (!r.ok) {
    error(r.reason);
    return false;
  }

  if (advances) {
    clearAdvisory();
    resume();
  }
  if (dialog.open) dialog.close();
  if (msg) toast(msg);
  save();
  render();
  return true;
}
function requestTime() {
  if (!clock.locked) {
    modal(
      'Play time',
      '<h3>' +
        clock.display +
        ' of active play left</h3><p>After ' +
        clock.interval +
        ' minutes, solve ' +
        clock.required +
        ' worked problem' +
        (clock.required === 1 ? '' : 's') +
        ' to unlock the next session. Hints and retries are welcome.</p><p>Pausing, planning and practicing stop the countdown. Festival games count as play, and you can finish the current round. Speed controls only change the game days.</p>' +
        btn('close', 'Back to map', 'primary full'),
    );
    return;
  }
  if (dialog.open) dialog.close();
  paused = true;
  save();
  renderBar();
  const id = clock.id;
  let completed = false;
  L.briefing({
    id,
    label: 'Problem ' + (clock.solved + 1) + ' of ' + clock.required + ' · Unlock ' + clock.interval + ' min',
    onSuccess() {
      completed = clock.credit(id);
      storeTime();
    },
    onClose() {
      if (completed && clock.locked) {
        requestTime();
        return;
      }
      if (completed) {
        paused = false;
        toast('Play time unlocked · ' + clock.display);
      } else if (clock.locked) toast('Paused. Choose Unlock time to finish your problem.');
      render();
      save();
      musicPlay();
    },
  });
  musicPlay();
}
function backup() {
  const data = {
    format: 'atlas-command-1',
    map: B.design,
    world: world(),
    learning: L.backup(),
    playtime: clock.snapshot(),
  };
  const a = document.createElement('a');
  a.download = 'Atlas-Command-' + (s ? 'Day-' + s.day : 'Backup') + '.json';
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
let imported;
$('import').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const obj = JSON.parse(await file.text());
    if (
      obj.format !== 'atlas-command-1' ||
      !L.valid(obj.learning) ||
      (obj.playtime !== undefined && !playtime.valid(obj.playtime))
    )
      throw Error();
    const terrain = B.compile(obj.map);
    if (!valid(obj.world, S.forBoard(terrain.board, terrain.capitals), terrain.board.NATIONS)) throw Error();
    imported = { ...obj, terrain };
    modal(
      'Restore backup?',
      '<p>Replace the campaign on the ' +
        (terrain.design.length ? 'custom' : 'original') +
        ' map and your learning record with this backup? It includes ' +
        obj.learning.history.length +
        ' completed problems.</p>' +
        btn('confirmImport', 'Restore this backup', 'primary full'),
    );
  } catch {
    error('Choose a valid Atlas Command backup. To import just Decimal Dungeon math, use Academy.');
  }
};
const playActions = new Set([
  'venue',
  'playFestival',
  'autoFestival',
  'fightRebels',
  'lead',
  'sendOrder',
  'invest',
  'endPlan',
  'cover',
  'pause',
  'speed',
  'wait',
  'buy',
  'cancelBuild',
  'recruit',
  'agree',
  'end',
  'setPolicy',
]);
const navKeys = ['globe', 'plus', 'minus', 'tilt', 'left', 'right', 'world', 'north'];
function action(raw) {
  const [a, val] = raw.split(':'),
    i = Number(val);
  if (clock.locked && playActions.has(a)) {
    requestTime();
    return;
  }
  if (moving && ['home', 'talk', 'defend', 'new'].includes(a)) clearSelection();
  if (navKeys.includes(a)) {
    if ((a === 'world' || (a === 'globe' && !map.isGlobe)) && !moving && !placing && layer !== 'Buildings') {
      collapsed = true;
      render();
    }
    map.control(a);
    breeze();
    return;
  }
  switch (a) {
    case 'citizens':
    case 'festival':
    case 'playFestival':
    case 'autoFestival':
    case 'venue':
    case 'fightRebels':
      clearAdvisory();
      citizens.action(a, val);
      return;
    case 'close':
      citizens.stop();
      dialog.close();
      return;
    case 'focus':
      if (spot) focusPlace(spot);
      else map.focus(selected);
      return;
    case 'home':
      pick(s.home, 'normal');
      return;
    case 'city':
      spot = null;
      if (layer === 'Regions') layer = 'Political';
      render();
      save();
      map.focus(selected, 'city');
      return;
    case 'random':
      pick(Math.floor(Math.random() * N.length), 'normal');
      return;
    case 'hide':
      collapsed = true;
      placing = false;
      break;
    case 'expand':
      collapsed = false;
      break;
    case 'pick':
      pick(i, 'same');
      return;
    case 'locate':
      dialog.close();
      pick(i, 'normal');
      return;
    case 'profile':
      if (N[selected].custom) {
        const parent = N[selected].parent;
        modal(
          name(selected),
          '<p>This is a custom country on your map.' +
            (parent != null ? ' Its land came from ' + show(parent) + '.' : '') +
            '</p>' +
            facts(N[selected]) +
            line +
            btn('borders', icon('Map') + ' Edit borders', 'secondary'),
        );
        return;
      }
      DungeonCountryGuide.open(
        { id: 'modern', board: DungeonCampaign, capitals: DungeonCapitals },
        { ...N[selected], name: name(selected) },
        document.activeElement,
      );
      return;
    case 'lead':
      spot = null;
      if (layer === 'Regions') layer = 'Political';
      s = S.create(selected, crypto.getRandomValues(new Uint32Array(1))[0]);
      if (prefs.difficulty != null) S.setDifficulty(s, prefs.difficulty);
      paused = false;
      part = 0;
      toast('Choose Move troops, then click a neighboring country to attack.');
      break;
    case 'borders':
      if (dialog.open) dialog.close();
      if (writeBlocked) {
        toast('Could not save this world. Download a backup first.');
        return;
      }
      B.open({
        selected,
        save: () => {
          save();
          if (!$('save-error').hidden)
            throw new Error('Unable to save this campaign. Download a backup before switching maps.');
        },
      });
      return;
    case 'time':
      requestTime();
      return;
    case 'guide':
      modal('How to play', guide());
      return;
    case 'explore':
      explore();
      return;
    case 'knox':
      if (dialog.open) dialog.close();
      focusPlace(knox);
      explore(true);
      return;
    case 'clearPlace':
      spot = null;
      break;
    case 'browse':
      browsePlaces(val);
      return;
    case 'place':
      focusPlace(places[i]);
      return;
    case 'practice':
    case 'academy':
      (a === 'practice' ? L.practice : L.open)({
        onClose: () => {
          save();
          render();
          musicPlay();
        },
      });
      musicPlay();
      return;
    case 'music':
      prefs.music = !prefs.music;
      musicPlay();
      break;
    case 'bordersOnly':
      prefs.bordersOnly = !prefs.bordersOnly;
      if (prefs.bordersOnly) {
        spot = null;
        if (layer === 'Regions') layer = 'Political';
      }
      break;
    case 'planBuilding':
    case 'facility': {
      const [country, project] = val.split(',');
      visitFacility(Number(country), project);
      return;
    }
    case 'focusBuilding':
      pick(i, 'normal');
      return;
    case 'filterBuilding':
      buildingFilter = Object.hasOwn(S.BUILDINGS, val) ? val : '';
      break;
    case 'layer':
      layer = val;
      buildingFilter = '';
      if (layer === 'Buildings' || layer === 'Political') {
        collapsed = false;
        $('panel').scrollTop = 0;
      }
      if (layer === 'Regions') prefs.bordersOnly = false;
      if (layer !== 'Regions') spot = null;
      else if (map.v.scale < 6) map.focus(selected);
      if (layer === 'Defense') {
        collapsed = false;
        toast('Open Defense to review borders. A white notch marks your groups.');
      }
      if (layer === 'Economy') toast('Darker green means more completed buildings.');
      if (layer === 'Diplomacy') toast('Teal · alliance     Blue · peace     Gold · trade     Red · rivals');
      break;
    case 'pause':
      clearAdvisory();
      if (paused || planning()) resume();
      else {
        paused = true;
        waitForInfluence = false;
      }
      break;
    case 'speed':
      clearAdvisory();
      speed = i;
      paused = false;
      break;
    case 'front':
      modal('Available countries', countryList(front()));
      return;
    case 'wait':
      paused = false;
      waitForInfluence = true;
      break;
    case 'dismissAlert':
      clearAdvisory();
      return;
    case 'command':
      command(val);
      return;
    case 'standing':
      standing(i);
      return;
    case 'defenseMap':
      dialog.close();
      layer = 'Defense';
      spot = null;
      collapsed = false;
      break;
    case 'inspect':
      clearSelection();
      if (dialog.open) dialog.close();
      pick(i, 'normal');
      return;
    case 'cover':
      accept(cover(s, deployments, campaign), deployments.length + ' border orders confirmed.');
      return;
    case 'invest': {
      const [id, k] = val.split(',');
      if (accept(S.build(s, +id, k), S.BUILDINGS[k].name + ' started in ' + name(+id) + '.'))
        pick(+id, 'normal');
      return;
    }
    case 'sendOrder':
      dispatch(moving, target);
      return;
    case 'untarget':
      target = null;
      waitForInfluence = false;
      break;
    case 'selectAll':
      selectUnits(S.readyUnits(s), target);
      return;
    case 'direct':
      units(selected);
      return;
    case 'defend':
      pick(i, 'normal');
      units(i);
      return;
    case 'build':
      buildMenu();
      return;
    case 'buy':
      accept(S.build(s, selected, val), S.BUILDINGS[val].name + ' started in ' + name(selected) + '.');
      return;
    case 'cancelBuild':
      accept(S.cancelBuild(s, selected, val), 'Points and materials refunded up to local capacity.');
      return;
    case 'pact':
      agreements();
      return;
    case 'agree':
      accept(S.agree(s, selected, val), 'Agreement signed.');
      return;
    case 'reviewPact':
      reviewPact(i, moving);
      return;
    case 'endPlan': {
      selected = i;
      spot = null;
      const initial = pactSelection;
      pactSelection = null;
      if (accept(S.cancelPact(s, i), 'Agreement ended.') && S.frontier(s).includes(i)) units(i, initial);
      return;
    }
    case 'end':
      accept(S.cancelPact(s, selected), 'Agreement ended.');
      return;
    case 'treaties': {
      const ids = N.filter((n) => S.relation(s, n.id)).map((n) => n.id);
      modal(
        'Agreements',
        ids.length ? countryList(ids, 'talk') : '<p>Select a foreign country to arrange an agreement.</p>',
      );
      return;
    }
    case 'talk':
      pick(i, 'normal');
      agreements();
      return;
    case 'train':
      training(val == null ? undefined : i);
      return;
    case 'facilities':
      pick(i, 'normal');
      buildMenu();
      return;
    case 'recruit': {
      const [id, type] = val.split(',');
      if (accept(S.train(s, +id, type), S.TROOPS[type].name + ' trained in ' + name(+id) + '.'))
        lossAt = null;
      return;
    }
    case 'policy':
      policy();
      return;
    case 'setPolicy':
      accept(S.setPolicy(s, val), S.POLICIES[val].name + ' policy active.');
      return;
    case 'goals':
      objectives();
      return;
    case 'units':
      clearAdvisory();
      units(target);
      return;
    case 'cancelMove':
      clearSelection();
      break;
    case 'edit':
      generalEdit();
      return;
    case 'apply': {
      const next = structuredClone(s);
      const a = S.rename(next, selected, $('cn').value, $('city').value),
        b = S.setFlag(next, $('emp').value, $('color').value);
      if (!a.ok || !b.ok) {
        error(a.reason || b.reason);
        return;
      }
      s = next;
      dialog.close();
      break;
    }
    case 'relocate':
      placing = true;
      dialog.close();
      map.focus(selected, 'city');
      break;
    case 'resetPlace':
      accept(S.relocate(s, selected), 'Capital restored.', false);
      return;
    case 'cancelPlace':
      placing = false;
      break;
    case 'news':
      news();
      return;
    case 'standings':
      standings();
      return;
    case 'income':
      resources();
      return;
    case 'settings':
      setting();
      return;
    case 'level':
      changeDifficulty(i);
      return;
    case 'backup':
      backup();
      return;
    case 'restore':
      $('import').click();
      return;
    case 'confirmImport':
      if (!imported) return;
      try {
        const { terrain } = imported;
        if (terrain.worldKey !== key) {
          save();
          const old = localStorage.getItem(terrain.worldKey);
          const prior = L.backup();
          try {
            localStorage.setItem(terrain.worldKey, JSON.stringify(imported.world));
            L.restore(imported.learning);
            B.activate(terrain.design);
          } catch (e) {
            if (old === null) localStorage.removeItem(terrain.worldKey);
            else localStorage.setItem(terrain.worldKey, old);
            L.restore(prior);
            throw e;
          }
          clock.sync(imported.playtime);
          storeTime();
          location.reload();
          return;
        }
        L.restore(imported.learning);
        clock.sync(imported.playtime);
        load(imported.world);
        writeBlocked = false;
        imported = null;
        dialog.close();
        musicPlay();
        map.focus(selected);
        toast('Backup restored.');
      } catch {
        error('Could not restore the backup.');
        return;
      }
      break;
    case 'new':
      modal(
        'Start a new world?',
        '<p>Your current strategy campaign will be replaced. You keep your math history, parent settings and mastery. Download a backup first to keep your empire.</p><div class="stack">' +
          btn('backup', 'Download backup', 'secondary') +
          btn('reset', 'Replace my world', 'primary') +
          '</div>',
      );
      return;
    case 'reset':
      clearAdvisory();
      lossAt = null;
      spot = null;
      s = null;
      campaign = uid();
      clearSelection();
      paused = false;
      placing = false;
      layer = 'Political';
      buildingFilter = '';
      collapsed = false;
      dialog.close();
      map.focus(selected);
      break;
  }
  save();
  render();
}
$('game').addEventListener('click', (e) => {
  const target = e.target.closest('[data-act]');
  if (!target) return;
  if (target.closest('#results')) {
    closeSearch();
    search.blur();
  }
  sound(375);
  musicPlay();
  action(target.dataset.act);
});
dialog.addEventListener('input', (e) => {
  if (e.target.id === 'rival-level') changeDifficulty(e.target.valueAsNumber);
});
dialog.addEventListener('change', (e) => {
  const k = e.target.dataset.setting;
  if (!k) return;
  prefs[k] = k === 'quality' ? e.target.value : e.target.checked;
  musicPlay();
  render();
  save();
});
document.addEventListener('visibilitychange', () => {
  prev = performance.now();
  if (document.hidden) save();
  musicPlay();
});
window.addEventListener('pagehide', save);
let results = [],
  index = -1;
function find() {
  const q = clean(search.value);
  const matches = N.map((n) => n.id).filter((i) =>
    [name(i), N[i].name, N[i].code, cap(i).name].some((t) => clean(t).includes(q)),
  );
  const slots = matches.map((id) => ({
    id,
    score: [name(id), N[id].name, N[id].code].some((t) => clean(t) === q)
      ? 0
      : clean(name(id)).startsWith(q)
        ? 2
        : 6,
  }));
  if (q && !moving && !placing) {
    for (const p of placeMatches(q)) slots.push({ p, score: p.key === q ? 1 : p.key.startsWith(q) ? 3 : 5 });
  }
  slots.sort((a, b) => a.score - b.score);
  let choices = slots
    .slice(0, q ? 45 : N.length)
    .map(({ id, p }) => (p ? placeButton(p) : countryList([id])));
  if (!q && !moving && !placing)
    choices.unshift(
      btn(
        'knox',
        icon('MapPinned') +
          '<div><b>Knoxville, Tennessee</b><small>Explore the street map' +
          (map.table ? ' in 3D' : '') +
          '</small></div>',
        'listbtn gold',
      ),
    );
  $('results').innerHTML = choices.join('') || '<p class="pad">No place found.</p>';
  results = Array.from($('results').querySelectorAll('button'));
  index = -1;
  $('results').hidden = false;
}
function closeSearch() {
  search.value = '';
  $('results').hidden = true;
}
search.onfocus = find;
search.oninput = find;
document.addEventListener('focusin', (e) => {
  if (!e.target.closest('#find')) closeSearch();
});
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#find')) closeSearch();
});
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if (k === 'Escape') {
    if (!$('results').hidden) {
      closeSearch();
      search.blur();
    } else if (moving || placing) {
      clearSelection();
      placing = false;
      render();
    } else {
      collapsed = !collapsed;
      render();
    }
    return;
  }
  if (e.target === search) {
    if (k === 'Enter' && results.length) {
      e.preventDefault();
      results[Math.max(0, index)].click();
      closeSearch();
      search.blur();
    } else if (k === 'ArrowDown' || k === 'ArrowUp') {
      e.preventDefault();
      index = Math.max(0, Math.min(results.length - 1, index + (k === 'ArrowDown' ? 1 : -1)));
      Array.from($('results').children).forEach((a, i) => {
        a.classList.toggle('active', i === index);
        if (i === index) a.scrollIntoView({ block: 'nearest' });
      });
    }
    return;
  }
  if (k === '/') {
    e.preventDefault();
    search.focus();
    return;
  }
  if (k.toLowerCase() === 'b' && !e.repeat) {
    action('bordersOnly');
    return;
  }
  if (s && k.toLowerCase() === 'h' && !e.repeat) {
    action('citizens');
    return;
  }
  if (s && k.toLowerCase() === 't' && !e.repeat) {
    action('units');
    return;
  }
  if (s && k.toLowerCase() === 'd' && !e.repeat) {
    action('command');
    return;
  }
  if (s && k.toLowerCase() === 'a' && !e.repeat) {
    action('selectAll');
    return;
  }
  if (k.toLowerCase() === 'g' && !e.repeat) {
    action('globe');
    return;
  }
  if (planning() && [' ', '1', '2', '4'].includes(k)) {
    e.preventDefault();
    return;
  }
  if (s && k === ' ' && !e.repeat) {
    e.preventDefault();
    action('pause');
    return;
  }
  if (s && ['1', '2', '4'].includes(k)) action('speed:' + k);
  if (k === 'Home') {
    e.preventDefault();
    pick(s?.home ?? selected, 'normal');
  }
  if (k === '+' || k === '=' || k === '-') map.control(k === '-' ? 'minus' : 'plus');
  const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (Object.hasOwn(dirs, k)) {
    e.preventDefault();
    const [dx, dy] = dirs[k];
    map.pan(dx * 34, dy * 34);
  }
});
// Never replace a pressed button between pointerdown and click on a day change.
let pressing = false;
document.addEventListener('pointerdown', (e) => {
  pressing = !!e.target.closest('button');
});
for (const event of ['pointerup', 'pointercancel', 'blur'])
  window.addEventListener(event, () => {
    pressing = false;
  });
let prev = performance.now(),
  drawn = 0,
  elapsed = 0;
function frame(now) {
  const realDelta = Math.max(0, now - prev);
  const delta = Math.min(200, realDelta);
  prev = now;
  // Freeze the world during a festival. Let the player finish the current
  // round if a math break falls due, then gate further rewards and play.
  if (citizens.playing() && !document.hidden && clock.advance(realDelta, true)) {
    paused = true;
    storeTime();
    updateCountdown();
  }
  if (
    !loadingCity &&
    !document.hidden &&
    !document.querySelector('dialog[open]:not(#local-atlas)') &&
    (!viewer || (watch && owned(selected)))
  ) {
    elapsed += delta;
    if (s && !paused && !pressing && !planning() && !clock.locked && $('results').hidden) {
      if (clock.advance(realDelta, true)) {
        requestTime();
        requestAnimationFrame(frame);
        return;
      }
      updateCountdown();
      viewer?.updateClock();
      part += (delta * speed) / 4000;
      if (part >= 1) {
        part -= 1;
        advance();
      }
    }
    if (
      !viewer &&
      (now - drawn >= 1000 / (prefs.quality === 'low' ? 24 : 60) - 0.8 || map.dirty || map.changed)
    ) {
      drawn = now;
      try {
        map.render(elapsed / 1000, part);
      } catch (e) {
        console.error(e);
        if (map.table) map.fallback();
        else throw e;
      }
      $('north').style.transform = 'rotate(' + map.v.az + 'rad)';
    }
  }
  requestAnimationFrame(frame);
}
render();
map.focus(selected, s ? 'normal' : 'start');
map.ready
  .then(() => {
    $('loader').hidden = true;
    requestAnimationFrame(frame);
  })
  .catch((e) => {
    console.error(e);
    $('loader').textContent = 'Could not open map data. Keep the entire Game folder together.';
  });
