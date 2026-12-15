import { facilityIcon } from './facilities.js';

const S = AtlasStrategy;
const buildings = S.BUILDINGS;
const keys = Object.keys(buildings);
const label = {
  city: 'City',
  industry: 'Industry',
  rail: 'Railway',
  airport: 'Airport',
  harbor: 'Harbor',
  university: 'University',
};
const escapeText = (value) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const remaining = (q) => q.days + (q.days === 1 ? ' day left' : ' days left');

// This is a local stockpile, independent of the campaign's shared points.
// Use the same counts in the map, project menu and street view.
export function buildingMeter(s, id) {
  if (!s || s.owners[id] !== 0) return '';
  const { slots, used, capacity, available, recovery } = S.constructionInfo(s, id);
  const pct = capacity ? Math.min(100, Math.max(0, (100 * available) / capacity)) : 0;
  return (
    '<div class="building-meter" title="Materials recover locally each day. Completed buildings and active projects both use slots.">' +
    '<span>Materials <b>' +
    available +
    '/' +
    capacity +
    '</b></span>' +
    '<span class="material-track" aria-hidden="true"><i style="width:' +
    pct +
    '%"></i></span>' +
    '<span>+' +
    recovery +
    '/day</span>' +
    '<span class="building-slots' +
    (used >= slots ? ' full-slots' : '') +
    '">' +
    used +
    '/' +
    slots +
    ' slots</span></div>'
  );
}

function localKeys(s, id, active) {
  const c = s.countries[id];
  return s.owners[id] === 0
    ? keys
    : keys.filter((k) => c.built.includes(k) || active.some((p) => p.key === k));
}

function nextProject(projects) {
  return projects.reduce((first, p) => (!first || p.days < first.days ? p : first), null);
}

// Badge order matches the icons on both maps. Custom nations have ordinary
// construction queues and benefits but no detailed street map to visit.
function badge(s, id, key, active, compact, { btn, icon }) {
  const city = !DungeonCampaign.NATIONS[id].custom;
  const pending = active.find((p) => p.key === key);
  const missing = !pending && !s.countries[id].built.includes(key);
  const item = buildings[key];
  const status = missing ? 'Not built' : pending ? remaining(pending) : 'Complete';
  const cost = item.cost + ' points · ' + item.materials + ' materials';
  const title = item.name + ' · ' + status + ' · ' + cost;
  const cls = 'facility-badge' + (missing ? ' missing' : pending ? ' pending' : '');
  const image =
    facilityIcon(key) + (pending || missing ? '<i>' + icon(missing ? 'Plus' : 'Timer') + '</i>' : '');
  const content =
    '<span class="facility-tile">' +
    image +
    '</span>' +
    (compact ? '' : '<span><b>' + label[key] + '</b><small>' + status + '</small></span>');
  // Even unavailable projects open the planning menu to show the requirement.
  if (missing) {
    const check = S.canBuild(s, id, key);
    const info = check.ok ? check.days + (check.days === 1 ? ' day' : ' days') : check.reason;
    return btn(
      'planBuilding:' + id + ',' + key,
      content,
      cls,
      'Plan ' + item.name + ' · ' + cost + ' · ' + info,
    );
  }
  if (!city) {
    return (
      '<span class="' +
      cls +
      '" role="img" aria-label="' +
      title +
      '" title="' +
      title +
      ' · Custom nation">' +
      content +
      '</span>'
    );
  }
  return btn('facility:' + id + ',' + key, content, cls, 'Visit ' + title);
}

export function buildingStrip(s, selected, ui) {
  const c = s?.countries[selected];
  if (!c) return '';
  const active = S.projects(c);
  const local = localKeys(s, selected, active);
  if (!local.length) return '';
  const next = nextProject(active);
  const summary = next
    ? label[next.key] + ' · ' + remaining(next) + (active.length > 1 ? ' +' + (active.length - 1) : '')
    : c.built.length
      ? c.built.length + ' built'
      : 'Choose + to plan';
  return (
    '<section class="facility-strip">' +
    ui.btn(
      'layer:Buildings',
      'Buildings <small>' + summary + '</small>' + ui.icon('ChevronRight'),
      'textlink full',
    ) +
    '<div class="facility-strip-icons">' +
    local.map((key) => badge(s, selected, key, active, true, ui)).join('') +
    '</div>' +
    buildingMeter(s, selected) +
    '</section>'
  );
}

export function buildingPanel(s, selected, buildingFilter, ui) {
  if (!s) return '';
  const { btn, icon, flag, name } = ui;
  const own = s.owners[selected] === 0;
  const active = S.projects(s.countries[selected]);
  const filter = keys.includes(buildingFilter) ? buildingFilter : 'all';
  const counts = Object.fromEntries(keys.map((k) => [k, 0]));
  const matches = [];
  let total = 0;
  for (const [id, country] of s.countries.entries()) {
    const items = country.built.concat(S.projects(country).map((p) => p.key));
    for (const key of items) counts[key]++;
    total += items.length;
    if (items.length && (filter === 'all' || items.includes(filter))) matches.push(id);
  }
  // Keep the directory stable when a country is focused on the map.
  matches.sort(
    (a, b) => Number(s.owners[b] === 0) - Number(s.owners[a] === 0) || name(a).localeCompare(name(b)),
  );
  const local = localKeys(s, selected, active);
  const custom = DungeonCampaign.NATIONS[selected].custom;
  const actions =
    '<div class="row between facility-actions">' +
    btn('layer:Political', icon('ArrowLeft') + 'Country actions', 'textlink') +
    (own ? btn('build', icon('Hammer') + (active.length ? 'Manage' : 'Build'), 'secondary') : '') +
    '</div>';
  const here = local.length
    ? '<div class="facility-local">' +
      local.map((key) => badge(s, selected, key, active, false, ui)).join('') +
      '</div>' +
      (custom ? '<small>Custom nation · World map only</small>' : '')
    : '<small>No projects here yet.</small>';

  function filterButton(key, count) {
    const active = key === filter;
    const all = key === 'all';
    const title = all ? 'All projects' : buildings[key].name;
    return btn(
      'filterBuilding:' + key,
      (all ? 'All' : facilityIcon(key) + label[key]) + '<b>' + count + '</b>',
      'facility-filter ' + (active ? 'active' : 'secondary'),
      title + ' · ' + count + (active ? ' · Showing' : ''),
    );
  }
  function location(id) {
    const country = s.countries[id];
    const pending = nextProject(S.projects(country).filter((p) => filter === 'all' || p.key === filter));
    const detail = pending
      ? remaining(pending)
      : filter === 'all'
        ? country.built.length + ' built'
        : 'Complete';
    return btn(
      'focusBuilding:' + id,
      flag(id) +
        '<b>' +
        escapeText(name(id)) +
        '</b>' +
        '<small class="' +
        (pending ? 'gold' : '') +
        '">' +
        detail +
        '</small>' +
        icon('LocateFixed'),
      'facility-location' + (id === selected ? ' active' : ''),
      'Find ' + name(id) + ' · ' + detail,
    );
  }

  return (
    '<section class="facility-panel">' +
    actions +
    buildingMeter(s, selected) +
    here +
    '<div class="row between facility-heading"><span class="eyebrow">World projects</span>' +
    filterButton('all', total) +
    '</div>' +
    '<div class="facility-filters">' +
    keys.map((k) => filterButton(k, counts[k])).join('') +
    '</div>' +
    '<div class="row between facility-heading"><span class="eyebrow">Locations · ' +
    matches.length +
    '</span><small>' +
    (filter === 'all' ? 'All projects' : buildings[filter].name) +
    '</small></div>' +
    (matches.length
      ? matches.map(location).join('')
      : '<small>No matching projects on the map yet.</small>') +
    '</section>'
  );
}
