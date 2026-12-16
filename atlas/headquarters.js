import { routeChart } from './route-chart.js';
import { compareRoutes } from './routes.mjs';
import { trainingPanel } from './training.js';

const S = AtlasStrategy;
const buildings = Object.keys(S.BUILDINGS);
const labels = {
  city: 'City',
  industry: 'Industry',
  rail: 'Railway',
  airport: 'Airport',
  harbor: 'Harbor',
  university: 'University',
};
const tips = {
  city: 'Your city earns 2 extra points every day.',
  industry: 'Get a tank group, earn 1 more influence each day and cut future build times here in half.',
  rail: 'Trips across this border take 1 day instead of 2. Jets already fly in 1 day.',
  airport: 'Get a jet and train more here. Jets fly to any country you own in 1 day.',
  harbor: 'Get a ship and train more here. Ships travel between countries by sea.',
  university: 'Earn 1 extra point each day and 5 per new country. Store 5 more influence.',
};
const tiles = [
  'infantry',
  'tank',
  'jet',
  'ship',
  ...buildings,
  'parcel',
  'beacon',
  'aurora',
  '',
  'villa',
  'mill',
];
export function miniature(key) {
  const i = tiles.indexOf(key);
  return (
    '<span aria-hidden="true" class="island island-' +
    key +
    '" style="background-position:' +
    ((i % 4) * 100) / 3 +
    '% ' +
    (Math.floor(i / 4) * 100) / 3 +
    '%"></span>'
  );
}

export function openHeadquarters(ui, tab, focus) {
  const { s, name, show, icon, btn, flag, modal, dialog } = ui;
  let id = ui.id;
  const sites = DungeonCampaign.NATIONS.filter((n) => s.owners[n.id] === 0)
    .sort((a, b) => name(a.id).localeCompare(name(b.id)))
    .map((n) => `<option value="${n.id}" ${n.id === id ? 'selected' : ''}>${show(n.id)}</option>`)
    .join('');
  modal(
    'Build and train',
    `
    <div class="base">
      <header>
        <div class="base-site">
          <span class="base-flag">${flag(id)}</span>
          <select id="train-site" aria-label="Country for building and training">${sites}</select>
        </div>
        <div class="base-tabs" role="group" aria-label="Choose an activity">
          <button type="button" data-base="build">${icon('Hammer')}Build</button>
          <button type="button" data-base="train">${icon('ShieldPlus')}Train</button>
        </div>
        <b class="base-points">${icon('Coins')} ${s.points.toLocaleString()} points</b>
        ${btn('close', icon('X'), 'square', 'Close')}
      </header>
      <div class="base-body"></div>
    </div>`,
  );
  dialog.querySelector('.heading').remove();
  const root = dialog.querySelector('.base');
  const body = root.querySelector('.base-body');
  const stash = new Map();
  const site = root.querySelector('select');
  // A trip to a building requirement or a different country is just a
  // preview. Keep the player's draft while they compare their options.
  function switchTab(next, key = '') {
    tab = next;
    for (const b of root.querySelectorAll('[data-base]'))
      b.setAttribute('aria-pressed', String(b.dataset.base === tab));
    body.replaceChildren();
    const props = { ...ui, id, body, miniature, labels };
    if (tab === 'build') buildingPanel(props, key);
    else {
      if (!stash.has(id)) stash.set(id, {});
      trainingPanel(props, stash.get(id), (project) => switchTab('build', project));
    }
    dialog.scrollTop = 0;
  }
  site.onchange = () => {
    id = Number(site.value);
    root.querySelector('.base-flag').innerHTML = flag(id);
    switchTab(tab);
  };
  for (const b of root.querySelectorAll('[data-base]')) b.onclick = () => switchTab(b.dataset.base);
  switchTab(tab, focus);
}

function buildingPanel(ui, focus) {
  const { s, id, body, show, icon, html, btn, labels, miniature } = ui;
  const c = s.countries[id];
  const { projects, slots, used, available, capacity, recovery } = S.constructionInfo(s, id);
  const checks = Object.fromEntries(buildings.map((k) => [k, S.canBuild(s, id, k)]));
  const days = (n) => n + (n === 1 ? ' day' : ' days');
  const pending = (key) => projects.find((p) => p.key === key);
  const initial = buildings.includes(focus)
    ? focus
    : (buildings.find((k) => checks[k].ok) ??
      projects[0]?.key ??
      buildings.find((k) => !c.built.includes(k)) ??
      'city');
  const card = (key) => {
    const job = pending(key);
    const done = c.built.includes(key);
    const status = done
      ? icon('CircleCheck') + ' Built'
      : job
        ? icon('Timer') + ' ' + days(job.days)
        : icon('Coins') + ' ' + S.BUILDINGS[key].cost;
    const locked = !done && !job && !checks[key].ok;
    return `<button type="button" data-project="${key}" class="base-card ${locked ? 'locked' : ''}" aria-pressed="false">
      ${miniature(key)}
      <b>${labels[key]}</b>
      <span class="${done ? 'aqua' : 'gold'}">${status}</span>
      <i>${icon(locked ? 'LockKeyhole' : 'Check')}</i>
    </button>`;
  };
  body.innerHTML = `
    <section class="base-picks">
      <div class="base-instruction"><h3>Pick a project</h3>
        <span>${icon('Boxes')} ${available}/${capacity} materials</span>
        <span>${slots - used > 0 ? slots - used + ' free ' + (slots - used === 1 ? 'slot' : 'slots') : 'No free slots'}</span>
      </div>
      <div class="base-grid">${buildings.map(card).join('')}</div>
    </section>
    <section class="base-detail" aria-live="polite"></section>`;
  const detail = body.querySelector('.base-detail');
  function plan(key) {
    const check = checks[key],
      item = S.BUILDINGS[key],
      job = pending(key),
      done = c.built.includes(key);
    for (const b of body.querySelectorAll('[data-project]'))
      b.setAttribute('aria-pressed', String(key === b.dataset.project));
    const comparison = compareRoutes(S, s, id, key);
    const count = comparison?.rows.length;
    const extra = key === 'harbor' ? S.harborExtras(id) : [];
    const info = count
      ? '<button class="route-compare" type="button">' +
        icon('Route') +
        'Compare ' +
        count +
        (count === 1 ? ' route' : ' routes') +
        icon('ChevronRight') +
        '</button>'
      : extra.length
        ? '<p class="aqua base-route">Sea links to ' +
          extra.slice(0, 3).map(show).join(', ') +
          (extra.length > 3 ? ' and more' : '') +
          '.</p>'
        : comparison && key === 'rail'
          ? '<p class="aqua base-route">All current trips here are already as fast.</p>'
          : '';
    let action, cost;
    if (job) {
      cost = `<div class="base-progress"><b>${days(job.days)} to go</b><div class="meter"><i style="width:${100 * (1 - job.days / job.duration)}%"></i></div>
        <small>Cancel to get ${item.cost} points back. Materials return up to the limit.</small></div>`;
      action = btn('cancelBuild:' + key, icon('RotateCcw') + ' Cancel &amp; refund', 'secondary full');
    } else if (done) {
      cost = '<div class="base-progress aqua">' + icon('CircleCheck') + ' Complete</div>';
      action = !DungeonCampaign.NATIONS[id].custom
        ? btn('facility:' + id + ',' + key, icon('Focus') + ' Visit ' + labels[key], 'primary full')
        : '';
    } else {
      cost = `<div class="base-prices">
        <span class="${s.points < item.cost ? 'danger' : ''}">${icon('Coins')} ${item.cost} points</span>
        <span class="${available < item.materials ? 'danger' : ''}">${icon('Boxes')} ${item.materials} materials</span>
        ${check.ok ? '<span>' + icon('Timer') + ' ' + days(check.days) + ' · Ready on day ' + (s.day + check.days) + '</span>' : ''}
      </div>`;
      action = check.ok
        ? btn(
            'buy:' + key,
            icon('Hammer') + ' Build ' + labels[key],
            'primary full',
            'Build ' + item.name + ' for ' + item.cost + ' points and ' + item.materials + ' materials',
          )
        : `<div class="base-reason">${icon('LockKeyhole')} ${html(check.reason)}${available < item.materials && used < slots && s.points >= item.cost && recovery ? '<small>Materials grow by ' + recovery + ' a day.</small>' : ''}</div>`;
    }
    detail.innerHTML = `
      <div class="base-info">
        <div class="eyebrow">${job ? 'Under construction' : done ? 'In your country' : 'Your choice'}</div>
        <h2>${item.name}</h2>
        <p>${tips[key]}</p>
        ${info}
        ${cost}
      </div>
      <div class="base-finish">
        ${action}
        ${btn('festival:' + id, icon('Sparkles') + ' Fairs &amp; festivals ' + icon('ArrowRight'), 'textlink full')}
      </div>`;
    const compare = detail.querySelector('.route-compare');
    if (compare)
      compare.onclick = () => {
        compare.hidden = true;
        routeChart(ui, comparison, () => {
          buildingPanel(ui, key);
          body.querySelector('.route-compare')?.focus({ preventScroll: true });
        });
      };
  }
  for (const b of body.querySelectorAll('[data-project]')) b.onclick = () => plan(b.dataset.project);
  plan(initial);
}
