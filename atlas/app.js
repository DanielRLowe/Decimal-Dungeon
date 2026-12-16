import { recordMap, recoverMaps } from './history.mjs';
import { campaignCopy } from './map-copy.mjs';
import { getTour, restoreCrowns } from './pachinko-boards.mjs';
import { showRecap } from './recap.js';
import { journeys, remainingPaths } from './journeys.mjs';
import { greatProjects, goalCabinet, rankings, preferences, directory } from './desk.js';
import { mapPortion, travelTable } from './portions.mjs';
import { mapInspector } from './inspection.js';
import { readySky, refuel } from './skyship.mjs';
import { skyport } from './skyport.js';
import { bindNavigation, defaultControl } from './navigation.mjs';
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
import { openOrders } from './orders.js';
import { standingOrders } from './standing.js';
import { citizenUI } from './citizens.js';
import { openHeadquarters, miniature } from './headquarters.js';
import { places, placesIn, placeMatches, clean, knox, regionFor } from './places.js';
import { openCity, loadCity } from './city.js';
import { AtlasMap } from './map.js';
import { guide } from './guide.js';
import playtime from './playtime.cjs';

import { theater, exercises } from './theater.js';
import { effects } from './score.js';
import { entry, MAX_SCENES, safeHistory, resultText } from './chronicle.mjs';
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
const medal = (i) =>
  '<i class="nav-medal" aria-hidden="true" style="background-position:' +
  ((i % 4) * 100) / 3 +
  '% ' +
  Math.floor(i / 4) * 50 +
  '%"></i>';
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
let portion = null,
  moving = null,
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
let historyLog = [],
  mapLog = [],
  ship = null;
let trips = new Map();
let travel;
let prefs = {
  cinema: 'all',
  countryNames: false,
  bordersOnly: false,
  quality: 'balanced',
  controls: defaultControl(),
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
const world = () => ({
  version: 1,
  campaign,
  s,
  selected,
  route: [],
  prefs,
  speed,
  layer,
  historyLog,
  mapLog,
  ship,
});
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
  historyLog = safeHistory(v.historyLog, s);
  mapLog = recoverMaps(s, v.mapLog);
  ship = readySky(s, v.ship);
  if (ship) refuel(s, ship);
  if (!['all', 'battles', 'off'].includes(prefs.cinema))
    prefs.cinema = prefs.cinema === false ? 'off' : 'all';
  prefs.bordersOnly = prefs.bordersOnly === true;
  prefs.countryNames = prefs.countryNames === true;
  if (!['trackpad', 'mouse'].includes(prefs.controls)) prefs.controls = defaultControl();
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
const clock = playtime.create(globalThis.AtlasPlaySettings, uid, savedTime, __ATLAS_MATH_ENABLED__);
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
  const focusKey = key + '.focus';
  const focus = sessionStorage.getItem(focusKey);
  if (focus != null && Number.isInteger(+focus) && N[+focus]) selected = +focus;
  sessionStorage.removeItem(focusKey);
} catch {}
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
  recordBattle(event) {
    const record = entry(event);
    historyLog = [record, ...historyLog].slice(0, MAX_SCENES);
    // Finish closing the citizens panel before starting the replay.
    return () => {
      if (showScene(record)) cinema.play(record, true);
    };
  },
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
  timer = setTimeout(() => ($('toast').hidden = true), text.length > 66 ? 4000 : 2300);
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
  portion = null;
  target = null;
  waitForInfluence = false;
}
function selectUnits(ids, destination = null, share = null) {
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
  portion = share ? { ...share, total: share.basis.length } : null;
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
function units(destination = null, prepared = null, site = null) {
  openOrders({
    s,
    initial: prepared ?? moving,
    initialTarget: destination,
    initialSite: site ?? (moving && prepared == null ? portion?.site : null) ?? null,
    initialShare: moving && prepared == null && site == null ? portion : null,
    flag,
    selected,
    icon,
    piece,
    html,
    show,
    modal,
    dialog,
    save,
    onPreview: cinema.preview,
    onChoose(ids, to, share) {
      selectUnits(ids, to, share);
      if (to != null) map.frameRoute(map.order?.paths, to, true);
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
function applyPortion(percent) {
  if (!portion || !(percent > 0 && percent <= 100)) return;
  portion.percent = percent;
  const { ids, total } = mapPortion(s, portion.basis, target, percent, S);
  if (ids.length) moving = ids;
  portion.total = total;
}
function ordersPanel() {
  const targets = travel.targets,
    nearby = (isOurs) =>
      targets
        .filter((id) => owned(id) === isOurs)
        .sort((left, right) => name(left).localeCompare(name(right))),
    many = targets.length > 10,
    enemies = nearby(false).slice(0, many ? 4 : 10),
    friends = nearby(true)
      .sort(
        (a, b) =>
          Number(s.warnings.some((w) => w.target === b)) - Number(s.warnings.some((w) => w.target === a)),
      )
      .slice(0, many ? 4 : 10),
    selectedIds = new Set(moving),
    summary = Object.keys(group)
      .map((type) => {
        const count = s.units.filter((unit) => unit.type === type && selectedIds.has(unit.id)).length;
        return count ? '<span>' + group[type] + ' × ' + count + '</span>' : '';
      })
      .join('');
  return (
    '<div class="pad map-orders"><div class="row between"><span class="eyebrow">Troop orders</span>' +
    sq('cancelMove', 'X', 'Cancel orders') +
    '</div><h2>' +
    moving.length +
    ' selected</h2><div class="unit-summary row wrap">' +
    summary +
    '</div>' +
    (portion && portion.basis.length > 1
      ? '<div class="map-portion"><small>' +
        (target == null ? 'Choose a highlighted country' : portion.total + ' can reach ' + show(target)) +
        '</small><div class="ord-percent">' +
        [25, 50, 75, 100]
          .map((percent) =>
            btn(
              'share:' + percent,
              percent === 100 ? 'All' : percent + '%',
              percent === portion.percent ? 'secondary active' : 'secondary',
              'Send ' + percent + '% of reachable units',
            ),
          )
          .join('') +
        '</div></div>'
      : '<p class="order-help">Pick a highlighted country. Shift-click troops to change your selection.</p>') +
    '<div class="' +
    (portion ? 'map-adjust' : 'pair') +
    '">' +
    (portion
      ? ''
      : btn(
          'selectAll',
          icon('Users') + ' All troops',
          'secondary',
          'Select every ready unit, including guards',
        )) +
    btn('units', icon('SlidersHorizontal') + ' Adjust troops', portion ? 'secondary full' : 'secondary') +
    '</div>' +
    (many
      ? btn('destinations', icon('Search') + ' Browse destinations', 'secondary full route-search')
      : '') +
    (enemies.length
      ? line +
        '<div class="eyebrow">Attack</div><div class="row wrap orders-picks">' +
        enemies.map(chip).join('') +
        '</div>'
      : '') +
    (friends.length
      ? line +
        '<div class="eyebrow">Defend</div><div class="row wrap orders-picks">' +
        friends.map(chip).join('') +
        '</div>'
      : '') +
    (targets.length
      ? ''
      : '<p>No destinations for this selection. Try a different group, train at another holding or check your agreements.</p>') +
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
  if (focus) map.frameRoute(order.paths, to);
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
    } else target = null;
    applyPortion(portion?.percent);
    waitForInfluence = false;
    render();
    if (id >= 0 && (zoom || map.routeClipped(map.order?.paths))) map.frameRoute(map.order?.paths, id, true);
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
const inspector = mapInspector($('hover'), { flag, html, cap, show, icon });
const map = new AtlasMap($('map'), $('mini'), {
  nameMode(wide) {
    $('map-names').hidden = !wide;
    $('map-caption').hidden = wide;
  },
  projection: (isGlobe) => {
    $('game').classList.toggle('globe', isGlobe);
    document.querySelector('[data-act="globe"]')?.setAttribute('aria-pressed', String(isGlobe));
    inspector.clear(map);
  },
  unit: (id, additive) => !!s && !placing && planMove(id, additive),
  travel: (to) => action('track:' + to),
  stack(country) {
    if (!s || moving || placing) return;
    pick(country);
    if (owned(country)) units(null, null, country);
  },
  skyship: () => action('skyship'),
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
    inspector.inspect(map, id, x, y, poi, travel);
  },
});
const cinema = theater({
  table: () => map.table,
  config: () => prefs,
  state: () => s,
  show,
  html,
  flag,
  icon,
  name,
  canWatch: () => (clock.locked ? (requestTime(), false) : true),
  sound: (cue) => {
    if (prefs.sound) effects(audio, cue);
  },
});
document.querySelector('.seal').innerHTML = rose(false);
document.querySelector('#lookup span').innerHTML = icon('Search');
$('controls').innerHTML =
  `<button type="button" data-act="north" id="north" title="Face north" aria-label="Face north">${rose(true)}</button>
 <div class="glass">${sq('globe', 'Earth', 'Toggle globe view (G)') + sq('plus', 'Plus', 'Zoom in') + sq('minus', 'Minus', 'Zoom out') + line + sq('world', 'Maximize2', 'View whole world on the flat map') + sq('focus', 'LocateFixed', 'Go to selection') + sq('empire', 'Scan', 'Show my empire (E)')}</div>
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
  $('game').dataset.controls = prefs.controls;
  $('game').classList.toggle('minimal', collapsed);
  $('status').innerHTML =
    divide +
    (s
      ? btn(
          'home',
          flag(s.home) + '<strong class="nation">' + html(s.factions[0].name) + '</strong>',
          '',
          'Go home',
        ) +
        btn('standings', medal(9) + S.total(s) + ' / ' + (s.victory ? N.length : S.GOAL), '', 'Standings') +
        btn(
          'income',
          medal(10) + s.points + ' <span class="gain">+' + S.income(s) + '/day</span>',
          'gold',
          'Development points',
        ) +
        btn(
          'income',
          medal(11) + s.influence + ' <span class="gain">+' + S.influenceIncome(s) + '/day</span>',
          'aqua',
          'Influence for expansion',
        )
      : '<span class="era">' + (B.design.length ? 'Custom map' : 'Modern world') + '</span>');
  const nav = (action, index, text) =>
    btn(
      action,
      medal(index) +
        '<span>' +
        text +
        '</span>' +
        (action === 'skyship'
          ? '<b class="flight-count">' + ship.fuel + '</b>'
          : action === 'news' && s?.warnings.length
            ? '<b class="flight-count urgent">' + s.warnings.length + '</b>'
            : ''),
      'nav-topic',
      action === 'skyship' ? 'Skyship · ' + ship.fuel + ' fuel' : text,
    );
  $('actions').innerHTML =
    (s
      ? nav('goals', 0, 'Goals') +
        nav('policy', 1, 'Policy') +
        nav('units', 2, 'Troops') +
        nav('citizens', 3, 'Citizens') +
        nav('skyship', 4, 'Skyship') +
        nav('news', 5, 'News')
      : btn(
          'drill',
          icon('Swords') + '<span>Try a battle</span>',
          'nav-topic trial',
          'Try a free practice battle',
        ) + nav('borders', 8, 'Create country')) +
    (clock.enabled ? nav('practice', 6, 'Practice') + nav('academy', 7, 'Academy') : '') +
    divide +
    sq('music', prefs.music ? 'Volume2' : 'VolumeX', prefs.music ? 'Mute music' : 'Play music') +
    sq('guide', 'CircleHelp', 'How to play') +
    sq('settings', 'Settings', 'Settings');
  $('clock').hidden = !s;
  $('mission').hidden = !s || !!moving || collapsed;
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
      (clock.enabled
        ? divide +
          btn(
            'time',
            icon('Timer') + '<b id="remaining"></b>',
            'time',
            clock.locked ? 'Solve to unlock more time' : 'Playing time until the next math break',
          )
        : '');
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
            : s.day === 1 && s.news[0]?.text?.includes('is your capital.')
              ? cap(s.home).name + ' is your capital. Choose a neighbor.'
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
              return clock.enabled ? (clock.locked ? 'Unlock' : clock.display) : 'Day ' + s.day;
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
      controls: prefs.controls,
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
  const toolsMenu = () =>
      spotCard() +
      '<div class="home-tools">' +
      (hasDistrict(selected)
        ? btn(
            'explore',
            icon('MapPinned') + 'Explore',
            'textlink',
            'Explore ' + DungeonCapitals.get(selected).name + (map.table ? ' in 3D' : ''),
          )
        : '') +
      btn('city', icon('Focus') + 'Capital', 'textlink', 'Zoom to capital') +
      btn('browse:cities', icon('Map') + 'Places', 'textlink', 'Cities and regions') +
      btn(
        'profile',
        icon('ScrollText') + 'Profile',
        'textlink',
        n.custom ? 'Map details' : 'Country profile',
      ) +
      (own
        ? btn('edit', icon('Pencil') + 'Edit', 'textlink', 'Customize country')
        : btn('pact', icon('Handshake') + 'Pact', 'textlink', 'Agreements')) +
      '</div>',
    profile = btn(
      'profile',
      (n.custom ? 'Map details ' : 'Country profile ') + icon('ArrowUpRight'),
      'textlink',
    );
  if (!s)
    return (
      head('Choose your nation') +
      '<div class="welcome-art" aria-hidden="true"></div><div class="pad welcome">' +
      identity +
      '<p class="intro">Race 8 rivals to <b>25 countries</b>. Keep going to unite the world.</p>' +
      btn('lead', 'Lead ' + show(selected) + icon('ArrowRight'), 'primary full') +
      '<div class="row between welcome-picks">' +
      btn('random', icon('Shuffle') + ' Surprise me', 'textlink') +
      (n.code !== 'MEX'
        ? btn(
            'locate:' + N.find((nation) => nation.code === 'MEX').id,
            'Try Mexico',
            'textlink',
            'An easy start with nearby countries',
          )
        : profile) +
      '</div>' +
      spotCard() +
      facts(n) +
      exploreBtn(selected) +
      '<div class="row between welcome-links">' +
      btn('browse:cities', icon('Map') + ' Cities & regions', 'textlink') +
      (n.code === 'MEX' ? '' : profile) +
      '</div></div>'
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
    '<div class="pad' +
    (!placing && layer !== 'Buildings' ? (own ? ' homeland' : ' abroad') : '') +
    '">' +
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
      'quick',
      icon('TriangleAlert') +
        ' Challenge by day ' +
        warn.due +
        (S.guardRisk(s, selected) ? ' · Loss risk' : ''),
      'danger full order-cta',
    );
  if (owner && !own)
    t +=
      '<div class="overlord row">' +
      flag(owner.home) +
      '<b>' +
      html(owner.name) +
      '</b> · ' +
      S.total(s, owner.id) +
      ' held</div>';
  if (own) {
    const ready = new Set(S.readyUnits(s));
    const here = s.units.filter((u) => u.country === selected && ready.has(u.id)).length;
    const active = S.projects(s.countries[selected])
        .slice()
        .sort((a, b) => a.days - b.days)[0],
      nearby = frontiers.filter(
        (id) =>
          n.neighbors.includes(id) ||
          (s.countries[selected].built.includes('harbor') && S.harborRoutes(selected).includes(id)),
      ),
      choices = (nearby.length ? nearby : frontiers)
        .slice()
        .sort((a, b) => +(s.owners[b] === -1) - +(s.owners[a] === -1) || name(a).localeCompare(name(b)));
    t +=
      '<div class="home-actions">' +
      btn(
        'build',
        miniature('city') + 'Build' + (active ? '<span class="job-days">' + active.days + 'd</span>' : ''),
        'secondary',
        active ? S.BUILDINGS[active.key].name + ' · ' + active.days + ' days left' : 'Build',
      ) +
      btn('train', miniature('infantry') + 'Train', 'secondary') +
      btn('moveHere', miniature('jet') + 'Move', 'secondary', 'Move troops · ' + here + ' ready here') +
      '</div>' +
      (choices.length
        ? '<div class="next-lands"><div class="row between"><b>' +
          (nearby.length ? 'Neighbors' : 'Frontier') +
          '</b>' +
          btn('front', 'See all ' + frontiers.length + icon('ChevronRight'), 'textlink') +
          '</div><div class="row wrap">' +
          choices
            .slice(0, 3)
            .map((id) =>
              btn('pick:' + id, flag(id) + '<span>' + show(id) + '</span>', 'chip', 'Go to ' + name(id)),
            )
            .join('') +
          '</div></div>'
        : '') +
      citizens.panel(selected) +
      '<div class="row between here-count"><span>' +
      icon('ShieldCheck') +
      ' ' +
      here +
      ' ready here</span>' +
      btn('quick', 'Defend here ' + icon('ChevronRight'), 'textlink') +
      '</div>' +
      toolsMenu() +
      buildingStrip(s, selected, tools);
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
    if (pending) t += tripCard(selected, pending);
    else if (can)
      t += btn('direct', icon('Flag') + ' Plan attack ' + icon('ArrowRight'), 'primary full order-cta');
    if (!pending && !pact && can) t += matchupInfo(selected);
    if (!pending && !can && !pact)
      t += '<p class="out-of-reach">Reach this country by taking a neighbor or opening a sea route.</p>';
    if (!pending && !can && !pact && !S.surrender(s, selected)) t += facts(n);
    t += toolsMenu();
    if (!pending && !pact)
      t += btn('pact', icon('Handshake') + ' Make an agreement', 'secondary full talk-action');
    if (frontiers.length)
      t += btn(
        'front',
        icon('Compass') +
          ' See ' +
          frontiers.length +
          ' available ' +
          (frontiers.length === 1 ? 'country' : 'countries') +
          icon('ChevronRight'),
        'textlink full view-front',
      );
    t += buildingStrip(s, selected, tools);
  }
  if (!frontiers.length && S.total(s) < N.length)
    t += line + btn('treaties', 'Manage agreements', 'secondary full');
  return t + '</div>';
}
function tripCard(id, attack) {
  const trip = trips.get(id);
  if (!trip) return '<p class="order-cta aqua">Troops arriving on day ' + attack.due + '</p>';
  const days = trip.arrival - s.day,
    parts = Object.entries(trip.counts)
      .map(
        ([type, count]) => '<span title="' + group[type] + '">' + miniature(type) + '× ' + count + '</span>',
      )
      .join('');
  return (
    '<section class="arrivals"><div class="row between"><b>On the way</b><small>' +
    days +
    ' day' +
    (days === 1 ? '' : 's') +
    ' left</small></div><div class="trip-types">' +
    parts +
    '</div>' +
    btn(
      'track:' + id,
      icon('Route') + 'View trip · Day ' + trip.arrival,
      'secondary full',
      'See the route to ' + name(id) + '. Arrive on day ' + trip.arrival + '.',
    ) +
    '</section>'
  );
}
function tripLog() {
  return trips.size
    ? '<div class="trip-log"><small>On the way</small>' +
        [...trips.values()]
          .sort((a, b) => a.arrival - b.arrival)
          .map((trip) =>
            btn(
              'track:' + trip.destination,
              flag(trip.destination) +
                '<span class="rank-name"><b>' +
                show(trip.destination) +
                '</b><small>' +
                trip.total +
                ' traveling · Arrive by day ' +
                trip.arrival +
                '</small></span>' +
                icon('Route'),
              'trip-link',
              'View trip to ' + name(trip.destination) + ' · Day ' + trip.arrival,
            ),
          )
          .join('') +
        '</div>'
    : '';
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
      'Each country normally adds one point per day. Cities, universities and trade add more. A Golden Age boosts local output by 25%. Unrest halves it.' +
        (s.medals.includes('University towns') ? ' University towns adds 2 per day.' : ''),
      'gold',
    ) +
      card(
        'Compass',
        'Influence',
        s.influence + ' / ' + S.influenceCap(s),
        S.influenceIncome(s),
        'Spend influence to add countries. Industrial districts and every five holdings raise daily income. New territory and universities increase capacity.' +
          (s.medals.includes('Atlas Express') ? ' Atlas Express adds 1 per day.' : ''),
        'aqua',
      ) +
      '<p>Choose Build in a country you own to check its materials and free slots.</p>' +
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
    '<p>Choose a priority. ' +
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
  modal('Empire goals', goalCabinet({ s, icon, btn, html, medal, progressBar }));
}
function training(id = owned(selected) ? selected : s.home) {
  base(id, 'train');
}
function base(id, tab, focus) {
  if (!owned(id)) return;
  openHeadquarters(
    {
      s,
      id,
      selected,
      name,
      show,
      html,
      btn,
      icon,
      flag,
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
    },
    tab,
    focus,
  );
}
function render() {
  inspector.clear(map);
  travel = moving ? travelTable(s, moving, portion, S) : null;
  trips = journeys(s, S);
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
  $('map-names').innerHTML = icon('ArrowUpDown') + (prefs.countryNames ? 'Country names' : 'Empire names');
  $('map-names').title = prefs.countryNames
    ? 'Show empire names across connected territory'
    : 'Show individual country names';
  $('nav-hint').hidden = !!s;
  $('nav-hint').innerHTML =
    icon(prefs.controls === 'trackpad' ? 'Pointer' : 'Mouse') +
    (prefs.controls === 'trackpad' ? 'Two fingers to move · Pinch to zoom' : 'Drag to move · Scroll to zoom');
  map.update({
    s,
    selected,
    spot,
    moving,
    target,
    front: travel?.targets ?? front(),
    defense,
    enclosures: pockets,
    layer,
    buildingFilter,
    sky: ship,
    trip: !moving ? trips.get(selected) : null,
    minimalPins: layer === 'Political',
    placing,
    ...prefs,
  });
}
function modal(title, content) {
  inspector.clear(map);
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
    <small>${s ? 'Changes future turns. Existing troops and deadlines stay in place.' : 'Applies when you choose your home country.'}${clock.enabled ? ' Math stays the same.' : ''}</small>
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
  modal('Settings', preferences({ s, prefs, clock, btn, icon, difficulty }));
}
function about() {
  modal(
    'About Atlas Command',
    '<div class="about-art"></div><p>Country profiles show real-world facts and sources. The campaign, travel links and rival behavior are fictional.</p><p>Natural Earth geography and shaded relief. GEBCO_08 elevation via NASA. World Bank and UN statistics. Heritage sites from UNESCO. Original miniatures made in Blender and terrain generated with Godot.</p>' +
      (clock.enabled
        ? '<p>Music · Meridian on the map and Contour Lines during math. To bring in Decimal Dungeon history, open Academy and choose Move learning progress.</p>'
        : '') +
      '<p><a href="atlas-ui/licenses.txt" target="_blank" rel="noopener">Open-source credits</a></p>' +
      btn('settings', icon('ArrowLeft') + ' Back to settings', 'secondary full'),
  );
}
function buildMenu(focus = '') {
  base(selected, 'build', focus);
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
    '<section class="desk reports"><div class="dispatch"><div class="row between"><h3>' +
      icon('Newspaper') +
      ' Day ' +
      s.day +
      '</h3>' +
      btn('command', icon('ShieldCheck') + ' Review borders', 'secondary') +
      '</div><div class="dispatch-log" tabindex="0" aria-label="Latest reports">' +
      s.warnings
        .map((warning) => {
          const rival = s.factions[warning.owner],
            id = s.owners.indexOf(warning.owner);
          return (
            '<div class="option"><div><strong>' +
            html(rival.name) +
            ' challenges ' +
            show(warning.target) +
            '</strong><p>Send a group here or make peace by day ' +
            warning.due +
            '. A ' +
            group[S.matchup(s, id).counter] +
            ' match earns up to 10 extra influence.</p>' +
            btn('locate:' + warning.target, 'Go there', 'secondary') +
            ' ' +
            btn('defend:' + warning.target, 'Defend here', 'secondary') +
            ' ' +
            btn('talk:' + id, 'Agreements', 'secondary') +
            '</div></div>'
          );
        })
        .join('') +
      tripLog() +
      s.news
        .map((item) =>
          btn(
            'locate:' + item.country,
            flag(item.country) + '<div><small>Day ' + item.day + '</small><br>' + html(item.text) + '</div>',
            'listbtn',
          ),
        )
        .join('') +
      '</div></div><div class="replays"><h3>' +
      icon('Swords') +
      ' Practice battles</h3><div class="film-posters">' +
      exercises
        .map(([title], index) =>
          btn(
            'drill:' + index,
            '<img src="atlas-ui/drill-' + index + '.webp" alt=""><b>' + icon('CirclePlay') + title + '</b>',
            'film-poster',
            title + ' · Free practice battle',
          ),
        )
        .join('') +
      '</div><div class="replay-link"><h3>' +
      icon('History') +
      ' Battle replays</h3>' +
      btn('recap:news', icon('Globe2') + ' Time-lapse', 'secondary') +
      '</div>' +
      (historyLog.length
        ? '<div class="film-list" tabindex="0" aria-label="Recent replays">' +
          historyLog
            .map((record, index) =>
              btn(
                'replay:' + index,
                flag(record.country) +
                  '<span><b>' +
                  show(record.country) +
                  '</b><small>Day ' +
                  record.day +
                  ' · ' +
                  resultText(record) +
                  '</small></span>' +
                  icon('CirclePlay'),
                'film-entry',
              ),
            )
            .join('') +
          '</div>'
        : '<small>Your last 12 battles and arrivals will appear here. Practice battles are free.</small>') +
      '</div></section>',
  );
}
function standings() {
  modal('Standings', rankings({ s, icon, btn, html, flag, group, difficulty }));
}
function generalEdit() {
  const f = s.factions[0],
    c = s.countries[selected];
  const field = (title, id, value) =>
    '<label>' + title + '<input maxlength="60" id="' + id + '" value="' + html(value) + '"></label>';
  modal(
    'Customize',
    '<div class="edit-map-actions">' +
      btn('borders', icon('Map') + (N[selected].custom ? 'Edit my map' : 'Create a country'), 'secondary') +
      btn('borders:transfer', icon('Pencil') + 'Move a border', 'secondary') +
      '</div><div class="edit-fields">' +
      field('Country name', 'cn', c.name || N[selected].name) +
      field('Capital', 'city', cap(selected).name) +
      field('Empire name', 'emp', f.name) +
      '<label>Empire color<input type="color" id="color" value="' +
      f.color +
      '"></label>' +
      btn('apply', 'Save changes', 'primary full') +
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
function showScene(record) {
  if (!record || !prefs.motion || viewer || clock.locked) return false;
  return (
    prefs.cinema === 'all' || (prefs.cinema === 'battles' && (record.kind !== 'attack' || record.owner > 0))
  );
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
  const priorProject = s.ambition;
  const priorMood = citizens.summary(s);
  const scenes = [];
  const { battles, defections } = S.tick(s, 1, (e) => scenes.push(entry(e)));
  recordMap(mapLog, s);
  refuel(s, ship);
  const playable = scenes.filter(showScene);
  const scene = playable.find((r) => !r.won) ?? playable.find((r) => r.them.some(Boolean)) ?? playable[0];
  const playing = !!scene;
  if (scenes.length) historyLog = [...scenes, ...historyLog].slice(0, MAX_SCENES);
  let caption = '';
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
    if (playing)
      caption = [
        ...(added.length > 1 ? [added.length + ' countries joined'] : []),
        ...gains,
        '+' + (S.income(s) - before) + ' development per day',
      ].join(' · ');
    else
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
  if (firstRevolt || mood.urgent > priorMood.urgent) {
    paused = true;
    if (viewer) viewer.dialog.close();
    const i = s.countries.findIndex((c, id) => owned(id) && (firstRevolt ? c.rebels : S.citizens.urgent(c)));
    advisory(
      (firstRevolt ? 'Rebellion in ' : 'Unrest in ') + name(i),
      firstRevolt
        ? (defections.length ? defections.length + ' switched sides. ' : '') +
            'Reconquer with troops or win people back.'
        : 'Peace helps people recover. Use Help all or a festival to reach 40% before a rebellion.',
      true,
      'citizens',
    );
  } else if (!s.warnings.length && priorProject && !s.ambition) {
    const project = S.greatProjects(s).find((p) => p.key === priorProject);
    advisory(
      project.name + ' complete!',
      project.prize + ' · ' + project.bonus + '. See your reward.',
      false,
      'great',
    );
    sound(880);
  } else if (!s.warnings.length && !priorReserves && s.reserves) {
    advisory('Great Projects unlocked!', 'Choose a passenger train or a star observatory.', false, 'great');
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
  if (added.length && prefs.motion) map.celebrate(added);
  if (playing) cinema.play(scene, true, scene.kind === 'attack' && scene.won ? caption : '');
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
  if (!clock.enabled) return;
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
    crowns: getTour().crowns,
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
        ' map and your saved progress with this backup?' +
        (clock.enabled ? ' It includes ' + obj.learning.history.length + ' completed problems.' : '') +
        '</p>' +
        btn('confirmImport', 'Restore this backup', 'primary full'),
    );
  } catch {
    error(
      'Choose a valid Atlas Command backup.' +
        (clock.enabled ? ' To import just Decimal Dungeon math, use Academy.' : ''),
    );
  }
};
const playActions = new Set([
  'venue',
  'playFestival',
  'replay',
  'drill',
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
  'ambition',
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
    case 'empire':
      if (!s) return;
      collapsed = true;
      render();
      map.frameEmpire();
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
    case 'track': {
      const trip = trips.get(i);
      if (!trip) return;
      if (dialog.open) dialog.close();
      if (moving) clearSelection();
      pick(i);
      map.frameRoute(remainingPaths(trip), i);
      return;
    }
    case 'pick':
      pick(i, 'same');
      return;
    case 'locate':
      if (dialog.open) dialog.close();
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
      ship = readySky(s);
      mapLog = recoverMaps(s);
      if (prefs.difficulty != null) S.setDifficulty(s, prefs.difficulty);
      paused = false;
      part = 0;
      $('panel').scrollTop = 0;
      map.focus(selected);
      toast('Choose a neighbor to plan your first move.');
      break;
    case 'borders':
      if (dialog.open) dialog.close();
      if (writeBlocked) {
        toast('Could not save this world. Download a backup first.');
        return;
      }
      B.open({
        selected,
        transfer: val === 'transfer',
        fork: s ? (target, focus) => campaignCopy(world(), target, B.design, S, focus, uid()) : null,
        navigation: bindNavigation,
        controls: prefs.controls,
        math: clock.enabled,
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
      modal('How to play', guide({ math: clock.enabled, s, page: val, btn, icon }));
      if (val) dialog.querySelector('.current-topic')?.focus({ preventScroll: true });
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
      if (!clock.enabled) return;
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
    case 'names':
      prefs.countryNames = !prefs.countryNames;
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
    case 'partners':
    case 'treaties':
      directory({
        s,
        diplomacy: a !== 'front',
        signedFirst: a === 'treaties',
        nations: N,
        icon,
        btn,
        html,
        flag,
        name,
        cap,
        clean,
        dialog,
        modal,
      });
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
    case 'share':
      applyPortion(i);
      waitForInfluence = false;
      break;
    case 'untarget':
      target = null;
      applyPortion(portion?.percent);
      waitForInfluence = false;
      break;
    case 'selectAll':
      {
        const ready = S.readyUnits(s);
        selectUnits(ready, target, { basis: ready, percent: 100 });
      }
      return;
    case 'moveHere':
      units(null, null, selected);
      return;
    case 'quick':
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
    case 'cancelBuild': {
      const site = Number(dialog.querySelector('#train-site')?.value ?? selected);
      if (
        (a === 'buy'
          ? accept(S.build(s, site, val), S.BUILDINGS[val].name + ' started in ' + name(site) + '.')
          : accept(S.cancelBuild(s, site, val), 'Points and materials refunded up to local capacity.')) &&
        site !== selected
      )
        pick(site, 'normal');
      return;
    }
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
    case 'projectSite': {
      const [id, kind] = val.split(',');
      if (!owned(+id)) return;
      clearSelection();
      pick(+id, 'normal');
      base(+id, 'build', kind);
      return;
    }
    case 'landmark': {
      const project = S.greatProjects(s).find((p) => p.key === val);
      if (!project?.done || !project.connected) return;
      dialog.close();
      clearSelection();
      layer = 'Political';
      prefs.bordersOnly = false;
      paused = true;
      pick(project.plan[1].id);
      map.landmark(project);
      toast(
        val === 'rail' && prefs.motion
          ? 'Move the map to end the ride'
          : project.name + ' · ' + project.bonus,
      );
      return;
    }
    case 'ambition': {
      const result = S.chooseProject(s, val);
      if (!result.ok) return error(result.reason);
      save();
      render();
      sound(result.earned ? 880 : 660);
      action('great');
      return;
    }
    case 'great':
      clearAdvisory();
      modal('Great Projects', greatProjects({ s, icon, btn, show, flag, progressBar }));
      return;
    case 'goals':
      objectives();
      return;
    case 'destinations':
      units(null);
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
    case 'skyship':
      if (!s || !ship) return;
      if (clock.locked) return requestTime();
      skyport({
        s,
        ship,
        selected,
        cinema,
        icon,
        flag,
        show,
        html,
        modal,
        dialog,
        save,
        sound,
        refresh: render,
        math: clock.enabled,
        animate: prefs.motion,
        unlocked: () => (clock.locked ? (requestTime(), false) : true),
      });
      return;
    case 'drill':
      cinema.drill(selected, null, i || 0);
      return;
    case 'replay':
      cinema.play(historyLog[i]);
      return;
    case 'recap':
      if (s)
        showRecap({
          s,
          log: mapLog,
          modal,
          dialog,
          icon,
          btn,
          from: val === 'standings' ? 'standings' : 'news',
        });
      return;
    case 'news':
      news();
      return;
    case 'standings':
      standings();
      return;
    case 'income':
      resources();
      return;
    case 'about':
      about();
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
          restoreCrowns(imported.crowns);
          location.reload();
          return;
        }
        L.restore(imported.learning);
        clock.sync(imported.playtime);
        load(imported.world);
        restoreCrowns(imported.crowns);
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
        '<p>Your current strategy campaign will be replaced. ' +
          (clock.enabled ? 'You keep your math history, parent settings and mastery. ' : '') +
          'Download a backup first to keep your empire.</p><div class="stack">' +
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
      historyLog = [];
      mapLog = [];
      ship = null;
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
  prefs[k] = ['quality', 'controls', 'cinema'].includes(k) ? e.target.value : e.target.checked;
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
  if (k.toLowerCase() === 'c' && !e.repeat) {
    action('borders');
    return;
  }
  if (s && k.toLowerCase() === 'e' && !e.repeat) {
    action('empire');
    return;
  }
  if (s && k.toLowerCase() === 'f' && !e.repeat) {
    action('skyship');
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
    if (!viewer && map.needsFrame(now, drawn)) {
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
