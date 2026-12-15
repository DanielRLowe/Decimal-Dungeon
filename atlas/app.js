import { AtlasMap } from './map.js';
import { guide } from './guide.js';

const S = AtlasStrategy,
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
const flag = (id) => '<img class="flag" alt="" src="' + AtlasArt.flags[N[id].iso2] + '">';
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
const key = 'atlas-command.world.v1';
const uid = () => Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-');
const layers = { Political: 'Flag', Terrain: 'Mountain', Economy: 'ChartNoAxesColumn', Diplomacy: 'Handshake' };
let moving = null,
  s = null,
  selected = 58,
  route = [],
  campaign = uid(),
  collapsed = false,
  placing = false,
  layer = 'Political',
  paused = false,
  speed = 1,
  part = 0;
let prefs = {
  quality: 'balanced',
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  music: false,
  sound: true,
};
const name = (id) => (s ? S.name(s, id) : N[id].name),
  show = (id) => html(name(id));
const cap = (id) => (s ? S.capital(s, id) : DungeonCapitals.get(id));
const front = () => (s ? S.frontier(s, route) : []);
const owned = (id) => s?.owners[id] === 0;
const compact = (num) =>
  num == null
    ? 'Unknown'
    : new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(num);
const world = () => ({ version: 1, campaign, s, selected, route, prefs, speed, layer });
function valid(v) {
  return (
    v?.version === 1 &&
    (v.s === null || S.valid(v.s)) &&
    Number.isInteger(v.selected) &&
    !!N[v.selected] &&
    typeof v.campaign === 'string' &&
    /^[0-9-]{1,64}$/.test(v.campaign) &&
    Array.isArray(v.route) &&
    (!v.route.length || (v.s && S.preview(v.s, v.route).ok)) &&
    [1, 2, 4].includes(v.speed) &&
    Object.hasOwn(layers, v.layer) &&
    ['balanced', 'low', 'high'].includes(v.prefs?.quality) &&
    ['motion', 'music', 'sound'].every((k) => typeof v.prefs[k] === 'boolean')
  );
}
function load(v) {
  ({ s, selected, route, campaign, prefs, layer, speed } = v);
  part = 0;
  moving = null;
  paused = !!s;
  placing = false;
  collapsed = false;
}
let writeBlocked = false;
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
  try {
    if (writeBlocked) return;
    localStorage.setItem(key, JSON.stringify(world()));
    $('save-error').hidden = L.storageAvailable;
  } catch {
    $('save-error').hidden = false;
  }
}
const music = new Audio('assets/empire-overture.m4a');
const study = new Audio('assets/frontier-battle.m4a');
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
function celebrate(ids, achievement) {
  clearTimeout(celebration);
  if (!prefs.motion) {
    toast(ids.map(name).join(', ') + ' joined your empire.');
    return;
  }
  $('celebrate').innerHTML =
    '<div>' + ids.map(flag).join('') + '<h2>' + achievement + '</h2>' + ids.map(show).join(' · ') + '</div>';
  $('celebrate').hidden = false;
  celebration = setTimeout(() => ($('celebrate').hidden = true), 2350);
  [440, 554, 659, 880].forEach((n, i) => setTimeout(() => sound(n), 150 * i));
}
function planMove(id) {
  const u = s.units.find((u) => u.id === id);
  if (!u || u.move || u.owner || u.transit) return false;
  if (route.length) {
    toast('Finish or clear your expansion route first.');
    return false;
  }
  moving = id;
  selected = u.country;
  collapsed = false;
  placing = false;
  const targets = S.destinations(s, id);
  if (!targets.length) {
    moving = null;
    modal(
      group[u.type] + ' ' + id,
      '<p>Expand to another connected country first. Ships travel between ports along marked sea routes.</p>' +
        btn('units', 'Back to units', 'secondary'),
    );
    return true;
  }
  if (dialog.open) dialog.close();
  render();
  return true;
}
function pick(id, zoom) {
  if (moving != null) {
    if (id < 0) {
      moving = null;
      render();
      return;
    }
    const r = S.move(s, moving, id);
    if (!r.ok) {
      toast('Select a highlighted country or cancel the move.');
      return;
    }
    moving = null;
    selected = id;
    accept(r, paused ? 'Press play to start the journey.' : 'Group on the move.');
    return;
  }
  if (placing) {
    placing = false;
  }
  if (id < 0) {
    collapsed = true;
  } else {
    selected = id;
    collapsed = innerWidth < 680 && route.length > 0;
    $('panel').scrollTop = 0;
  }
  render();
  save();
  if (zoom && id >= 0) map.focus(id, zoom);
}
const map = new AtlasMap($('map'), $('mini'), {
  unit: (id) => !placing && !moving && !route.length && planMove(id),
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
  hover: (id, x, y) => {
    const a = $('hover');
    a.hidden = id < 0 || id === selected;
    if (!a.hidden) {
      a.textContent = name(id);
      a.style.left = Math.max(5, Math.min(map.v.w - a.offsetWidth - 5, x + 14)) + 'px';
      a.style.top = Math.max(y - 38, 4) + 'px';
    }
  },
});
document.querySelector('.seal').innerHTML = rose(false);
document.querySelector('#lookup span').innerHTML = icon('Search');
$('controls').innerHTML =
  `<button type="button" data-act="north" id="north" title="Face north" aria-label="Face north">${rose(true)}</button>
 <div class="glass">${sq('plus', 'Plus', 'Zoom in') + sq('minus', 'Minus', 'Zoom out') + line + sq('world', 'Globe', 'View whole world') + sq('focus', 'LocateFixed', 'Go to selection')}</div>
 <div class="glass only3d">${sq('tilt', 'Box', 'Switch camera tilt') + sq('left', 'RotateCcw', 'Rotate left') + sq('right', 'RotateCw', 'Rotate right')}</div>`;
function renderBar() {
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
        btn('standings', icon('Flag') + S.total(s) + ' / ' + S.GOAL, '', 'Standings') +
        btn(
          'income',
          icon('Coins') + s.points + ' <span class="gain">+' + S.income(s) + '/day</span>',
          'gold',
          'Development points',
        )
      : '<span class="era">Modern world</span>');
  const nav = (a, k, t) => btn(a, icon(k) + '<span>' + t + '</span>', '', t);
  $('actions').innerHTML =
    (s
      ? nav('units', 'Shield', 'Units') +
        nav('news', 'Newspaper', 'News') +
        sq('standings', 'Trophy', 'Standings')
      : '') +
    nav('academy', 'GraduationCap', 'Academy') +
    divide +
    sq('music', prefs.music ? 'Volume2' : 'VolumeX', prefs.music ? 'Mute music' : 'Play music') +
    sq('guide', 'CircleHelp', 'How to play') +
    sq('settings', 'Settings', 'Settings');
  $('clock').hidden = !s;
  if (s) {
    const planning = !!(route.length || moving || placing);
    $('clock').innerHTML = planning
      ? '<span>Day ' + s.day + ' · Paused for planning</span>'
      : '<span>Day ' +
        s.day +
        '</span>' +
        divide +
        sq('pause', paused ? 'Play' : 'Pause', paused ? 'Play' : 'Pause') +
        [1, 2, 4]
          .map((k) => btn('speed:' + k, k + '×', k === speed && !paused ? 'active' : '', 'Play at ' + k + '×'))
          .join('');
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
function chip(i) {
  return btn('pick:' + i, flag(i) + show(i), 'chip');
}
function facts(n) {
  const d = DungeonCountryProfiles.get(n.code);
  const label = (k, t, v) => '<div>' + icon(k) + t + '<b>' + v + '</b></div>';
  return (
    '<div class="facts">' +
    label('MapPin', 'Capital', html(cap(n.id).name)) +
    label('Users', 'Population', compact(d?.population?.value)) +
    label(
      'Route',
      'Connections',
      n.neighbors.length + (n.seaNeighbors.length ? ' · ' + n.seaNeighbors.length + ' by sea' : ''),
    ) +
    '</div>'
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
  if (moving) {
    const u = s.units.find((u) => u.id === moving);
    return (
      '<div class="pad"><span class="eyebrow">Move group</span><h2>' +
      group[u.type] +
      ' ' +
      moving +
      '</h2><p>From ' +
      show(u.country) +
      '. Click a highlighted holding on the map or choose a destination below.</p>' +
      line +
      btn('cancelMove', 'Cancel move', 'secondary full') +
      line +
      countryList(S.destinations(s, moving), 'pick') +
      '</div>'
    );
  }
  const identity =
    '<div class="identity row">' +
    flag(selected) +
    '<div><h1>' +
    show(selected) +
    '</h1><small>' +
    html(n.region) +
    '</small></div></div>';
  const profile = btn('profile', 'Country profile ' + icon('ArrowUpRight'), 'textlink');
  if (!s)
    return (
      head('Choose your nation') +
      '<div class="pad">' +
      identity +
      '<p class="intro">Select any of 195 countries on the map to make it your home.</p>' +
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
  const c = s.countries[selected],
    warn = s.warnings.find((w) => w.target === selected),
    pact = S.relation(s, selected);
  const frontiers = front(),
    can = frontiers.includes(selected),
    idx = route.indexOf(selected);
  let t =
    head(
      own
        ? selected === s.home
          ? 'Home nation'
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
  if (warn) t += btn('news', icon('TriangleAlert') + ' Challenge by day ' + warn.due, 'danger full');
  if (owner && !own) t += '<p>Led by ' + html(owner.name) + '</p>';
  if (own) {
    t +=
      '<div class="row between muted">' +
      html(cap(selected).name) +
      btn('edit', icon('Pencil') + ' Customize', 'textlink') +
      '</div>' +
      line;
    if (c.queue) t += '<p>' + S.BUILDINGS[c.queue.key].name + ' · ' + c.queue.days + ' days left</p>';
    t +=
      '<div class="pair">' +
      btn('build', icon('Hammer') + ' Build', 'secondary') +
      btn('units', icon('Shield') + ' Units', 'secondary') +
      btn('city', icon('Focus') + ' City view', 'secondary') +
      btn('profile', icon('BookOpen') + ' Profile', 'secondary') +
      '</div>';
  } else {
    t += facts(n);
    if (pact) t += '<p>' + S.PACTS[pact].name + ' in effect</p>';
    t +=
      '<div class="row between">' +
      profile +
      btn('pact', icon('Handshake') + ' Agreements', 'textlink') +
      '</div>' +
      line;
    if (idx >= 0) t += btn('undo:' + idx, 'Remove from here', 'secondary full');
    else if (can) t += btn('add', icon('Plus') + ' Add to route', 'primary full');
    else
      t +=
        '<p class="muted">' +
        (route.length === 3
          ? 'Your route is full.'
          : pact
            ? 'End this agreement to add the country.'
            : 'Choose a country connected to ' + (route.length ? 'your route.' : 'your territory.')) +
        '</p>';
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
      (route.length ? 'Next stops' : 'Frontier') +
      '</span>' +
      btn('front', 'See all ' + frontiers.length + icon('ChevronRight'), 'textlink') +
      '</div>' +
      '<div class="row wrap">' +
      list.slice(0, 5).map(chip).join('') +
      '</div>';
  } else if (!route.length && S.total(s) < 195)
    t += line + btn('treaties', 'Manage agreements', 'secondary full');
  return t + '</div>';
}
function renderRoute() {
  $('route').hidden = !route.length;
  if (!route.length) return;
  const a = S.preview(s, route),
    q = L.next();
  $('route').innerHTML =
    '<div class="row between"><span class="eyebrow">Operation · ' +
    route.length +
    ' / 3</span><div>' +
    btn('undo:' + (route.length - 1), icon('Undo2') + ' Undo', 'smallbtn') +
    btn('undo:0', 'Clear', 'smallbtn') +
    '</div></div>' +
    '<div class="steps">' +
    a.paths
      .map(
        ([from, to]) => '<span>' + flag(from) + ' ' + show(from) + icon('ChevronRight') + show(to) + '</span>',
      )
      .join('') +
    '</div>' +
    '<small>' +
    (a.units.length
      ? a.units.map((i) => group[s.units.find((u) => u.id === i).type]).join(', ')
      : 'Expedition') +
    ' · One problem · ' +
    html(q.title) +
    '</small>' +
    btn('brief', 'Start briefing ' + icon('ArrowRight'), 'primary full');
}
function render() {
  renderBar();
  $('panel').innerHTML = panel();
  renderRoute();
  $('layers').innerHTML = Object.entries(layers)
    .filter(([l]) => s || ['Terrain', 'Political'].includes(l))
    .map(([l, k]) => btn('layer:' + l, icon(k) + '<span>' + l + '</span>', layer === l ? 'active' : '', l))
    .join('');
  $('overview').lastElementChild.textContent = 'World overview';
  map.update({
    s,
    selected,
    route,
    moving,
    front: moving ? S.destinations(s, moving) : front(),
    layer,
    placing,
    ...prefs,
  });
}
function modal(title, content) {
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
      option('sound', 'Sound effects') +
      line +
      '<h3>Save & transfer</h3><p>Keep the folder in one place and return in the same Safari profile. Your backup includes the world, math journal and local parent PIN verifier. Keep it private.</p>' +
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
function buildMenu() {
  const queue = s.countries[selected].queue;
  modal(
    'Build in ' + name(selected),
    '<p>' +
      s.points +
      ' development points · +' +
      S.income(s) +
      ' each day</p>' +
      (queue
        ? '<div class="row between">' +
          S.BUILDINGS[queue.key].name +
          ' · ' +
          queue.days +
          ' days left' +
          btn('cancelBuild', 'Cancel & refund', 'secondary') +
          '</div>' +
          line
        : '') +
      '<div class="stack">' +
      Object.entries(S.BUILDINGS)
        .map(([k, b]) => {
          const ok = S.canBuild(s, selected, k);
          return (
            '<div class="option">' +
            piece(k) +
            '<div><b>' +
            b.name +
            '</b><small>' +
            b.description +
            '</small><small>' +
            (ok.ok ? ok.days + ' days' : html(ok.reason)) +
            '</small></div>' +
            btn(
              'buy:' + k,
              icon('Coins') + b.cost,
              ok.ok ? 'primary' : 'secondary',
              'Build ' + b.name + ' for ' + b.cost,
              !ok.ok,
            ) +
            '</div>'
          );
        })
        .join('') +
      '</div>',
  );
}
function units() {
  modal(
    'Units',
    '<p>Move groups between your countries. Expand to reach more destinations. Build an airport for a jet or a harbor for a ship.</p><div class="stack">' +
      s.units
        .filter((u) => u.owner === 0 && !u.transit)
        .map(
          (u) =>
            '<div class="option">' +
            piece(u.type) +
            '<div><b>' +
            group[u.type] +
            ' ' +
            u.id +
            '</b><small>' +
            show(u.country) +
            (u.move ? ' → ' + show(u.move.to) + ' · Day ' + u.move.end : '') +
            '</small></div>' +
            btn('locate:' + u.country, icon('Focus'), 'square', 'Locate ' + group[u.type]) +
            btn('move:' + u.id, u.move ? 'Moving' : 'Move', 'secondary', '', !!u.move) +
            '</div>',
        )
        .join('') +
      '</div>',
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
      '</div><p>Signing an agreement replaces any existing one and takes these countries off your expansion route.</p>' +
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
          '.</p>' +
          btn('units', 'Units', 'secondary') +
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
  modal(
    'Standings',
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
              '</small></div><strong class="end">' +
              S.total(s, f.id) +
              '</strong>',
            'listbtn',
            '',
            id < 0,
          );
        })
        .join('') +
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
      btn('place', icon('MapPinPlus') + ' Place capital on map', 'secondary') +
      (c.site ? btn('resetPlace', 'Restore original site', 'secondary') : '') +
      '</div>',
  );
}
function advance() {
  S.tick(s);
  save();
  if (s.warnings.some((w) => w.due === s.day + 10)) {
    paused = true;
    news();
  }
  const focused = document.activeElement?.dataset.act;
  render();
  if (focused)
    document.querySelector('[data-act="' + CSS.escape(focused) + '"]')?.focus({ preventScroll: true });
}
function accept(r, msg) {
  if (!r.ok) {
    error(r.reason);
    return false;
  }
  if (route.length && !S.preview(s, route).ok) route = [];
  if (dialog.open) dialog.close();
  if (msg) toast(msg);
  save();
  render();
  return true;
}
function briefing() {
  if (!S.preview(s, route).ok) return;
  const id = campaign + '-' + s.operations,
    ids = route.slice();
  save();
  L.briefing({
    id,
    label: ids.map(name).join(' → '),
    onSuccess() {
      const previous = s.victory;
      const r = S.launch(s, ids, id);
      if (!r.ok) {
        toast(r.reason);
        return;
      }
      route = [];
      selected = ids.at(-1);
      collapsed = false;
      part = 0;
      save();
      render();
      map.focus(selected, 'same');
      celebrate(
        ids,
        S.total(s) === 195
          ? 'World united'
          : !previous && s.victory
            ? 'World power · 25 countries'
            : 'New territory',
      );
    },
    onClose: () => {
      render();
      save();
      musicPlay();
    },
  });
  musicPlay();
}
function backup() {
  const data = { format: 'atlas-command-1', world: world(), learning: L.backup() };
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
    if (obj.format !== 'atlas-command-1' || !valid(obj.world) || !L.valid(obj.learning)) throw Error();
    imported = obj;
    modal(
      'Restore backup?',
      '<p>Replace your current world and learning record with the selected backup? It includes ' +
        obj.learning.history.length +
        ' completed problems.</p>' +
        btn('confirmImport', 'Restore this backup', 'primary full'),
    );
  } catch {
    error('Choose a valid Atlas Command backup. To import just Decimal Dungeon math, use Academy.');
  }
};
const navKeys = ['plus', 'minus', 'tilt', 'left', 'right', 'world', 'north'];
function action(raw) {
  const [a, val] = raw.split(':'),
    i = Number(val);
  if (moving && ['home', 'locate', 'talk', 'new', 'world'].includes(a)) moving = null;
  if (a === 'units' && moving) {
    moving = null;
    render();
  }
  if (navKeys.includes(a)) {
    if (a === 'world' && !route.length) {
      collapsed = true;
      render();
    }
    map.control(a);
    breeze();
    return;
  }
  switch (a) {
    case 'close':
      dialog.close();
      return;
    case 'focus':
      map.focus(selected);
      return;
    case 'home':
      pick(s.home, 'normal');
      return;
    case 'city':
      map.focus(selected, 'city');
      return;
    case 'random':
      pick(Math.floor(Math.random() * 195), 'normal');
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
      DungeonCountryGuide.open(
        { id: 'modern', board: DungeonCampaign, capitals: DungeonCapitals },
        { ...N[selected], name: name(selected) },
        document.activeElement,
      );
      return;
    case 'lead':
      s = S.create(selected, crypto.getRandomValues(new Uint32Array(1))[0]);
      paused = false;
      part = 0;
      toast('Choose a neighbor to expand, or start building at home.');
      break;
    case 'guide':
      modal('How to play', guide());
      return;
    case 'academy':
      L.open({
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
    case 'layer':
      layer = val;
      if (layer === 'Economy') toast('Darker green means more completed buildings.');
      if (layer === 'Diplomacy') toast('Teal · alliance     Blue · peace     Gold · trade     Red · rivals');
      break;
    case 'pause':
      paused = !paused;
      break;
    case 'speed':
      speed = i;
      paused = false;
      break;
    case 'front':
      modal('Available countries', countryList(front()));
      return;
    case 'add':
      if (!front().includes(selected)) return;
      route.push(selected);
      if (innerWidth < 680) collapsed = true;
      break;
    case 'undo':
      route.splice(i);
      break;
    case 'brief':
      briefing();
      return;
    case 'build':
      buildMenu();
      return;
    case 'buy':
      accept(
        S.build(s, selected, val),
        paused ? 'Project started. Press play to advance.' : 'Construction started in ' + name(selected) + '.',
      );
      return;
    case 'cancelBuild':
      accept(S.cancelBuild(s, selected), 'Project refunded.');
      return;
    case 'pact':
      agreements();
      return;
    case 'agree':
      accept(S.agree(s, selected, val), 'Agreement signed.');
      return;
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
    case 'units':
      units();
      return;
    case 'move':
      if (route.length) error('Finish or clear your route before moving units.');
      else planMove(i);
      return;
    case 'cancelMove':
      moving = null;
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
    case 'place':
      placing = true;
      dialog.close();
      map.focus(selected, 'city');
      break;
    case 'resetPlace':
      accept(S.relocate(s, selected), 'Capital restored.');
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
      modal(
        'Development points',
        '<p>Your empire earns ' +
          S.income(s) +
          ' points each day. Start with 2 points per day and earn another for every five countries you hold. Add city expansions, universities and trade agreements to earn more.</p>' +
          btn('locate:' + s.home, 'Return home', 'secondary'),
      );
      return;
    case 'settings':
      setting();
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
        L.restore(imported.learning);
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
      s = null;
      campaign = uid();
      route = [];
      paused = false;
      placing = false;
      layer = 'Political';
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
dialog.addEventListener('change', (e) => {
  const k = e.target.dataset.setting;
  if (!k) return;
  prefs[k] = k === 'quality' ? e.target.value : e.target.checked;
  musicPlay();
  render();
  save();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) save();
  musicPlay();
});
window.addEventListener('pagehide', save);
let results = [],
  index = -1;
const clean = (t) =>
  t
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
function find() {
  const q = clean(search.value);
  results = N.map((n) => n.id)
    .filter((i) => [name(i), N[i].name, N[i].code, cap(i).name].some((t) => clean(t).includes(q)))
    .sort(
      (a, b) =>
        Number(clean(name(b)).startsWith(q)) - Number(clean(name(a)).startsWith(q)) ||
        name(a).localeCompare(name(b)),
    );
  index = -1;
  $('results').innerHTML = countryList(results) || '<p class="pad">No country found.</p>';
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
      moving = null;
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
      pick(results[Math.max(0, index)], 'normal');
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
  if ((route.length || moving || placing) && [' ', '1', '2', '4'].includes(k)) return;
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
    const [dx, dy] = dirs[k],
      v = map.v,
      [x, y] = map.world(v.w / 2 + dx * 34, v.h / 2 + dy * 34, false);
    v.x = x;
    v.y = y;
    map.limit();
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
  const delta = Math.min(200, now - prev);
  prev = now;
  if (!document.hidden && !document.querySelector('dialog[open]')) {
    elapsed += delta;
    if (s && !paused && !pressing && !route.length && !moving && !placing && $('results').hidden) {
      part += (delta * speed) / 4000;
      if (part >= 1) {
        part -= 1;
        advance();
      }
    }
    if (now - drawn >= 1000 / (prefs.quality === 'low' ? 24 : 60) - 0.8 || map.dirty || map.changed) {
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
