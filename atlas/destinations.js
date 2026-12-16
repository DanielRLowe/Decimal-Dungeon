// All three views use country IDs. A thousand units stationed in one
// country still make a single card. The search box stays independent.
export function destinationBook({ s, frontier, exposed, countryOrder, icon, flag, show, html, button }) {
  const urgent = new Map();
  const byCountry = new Map(exposed.map((row) => [row.id, row]));
  for (const w of [...s.warnings].sort((a, b) => a.due - b.due))
    urgent.set(w.target, 'Defend by day ' + w.due);
  const friendly = s.owners.flatMap((owner, id) => (owner === 0 ? [id] : [])).sort(countryOrder);
  for (const id of friendly) {
    const c = s.countries[id];
    if (c.rebels) urgent.set(id, c.rebels + ' rebels');
  }
  const stationed = new Map();
  for (const u of s.units) {
    if (!u.move && !u.transit && u.owner === s.owners[u.country])
      stationed.set(u.country, (stationed.get(u.country) ?? 0) + 1);
  }
  const title = ['Attack', 'Defend', 'Urgent'];
  const lists = [frontier.slice(), friendly, [...urgent.keys()]];
  let tab = urgent.size ? 2 : frontier.length ? 0 : 1;
  let page = 0;
  const size = innerHeight < 600 ? 6 : 8;
  // All groups of a given type at one site share a route. Compute each
  // possibility just once when the source or the guard switch changes.
  let pool;
  const days = new Map();
  function rank(available) {
    if (pool === available) return;
    pool = available;
    days.clear();
    const reps = new Map();
    for (const u of pool) reps.set(u.country + ':' + u.type, u.id);
    const paths = AtlasStrategy.orderPaths(s, [...reps.values()]);
    for (const { options } of paths?.values() ?? [])
      for (const [id, route] of options) days.set(id, Math.min(days.get(id) ?? Infinity, route.days));
    for (const list of lists.slice(0, 2))
      list.sort(
        (a, b) =>
          Number(urgent.has(b)) - Number(urgent.has(a)) ||
          (days.get(a) ?? Infinity) - (days.get(b) ?? Infinity) ||
          countryOrder(a, b),
      );
  }
  function select(id) {
    if (id == null) return;
    if (!lists[tab].includes(id)) tab = s.owners[id] === 0 ? 1 : 0;
    page = Math.max(0, Math.floor(lists[tab].indexOf(id) / size));
  }
  function note(id) {
    const count = stationed.get(id) ?? 0;
    if (urgent.has(id)) return urgent.get(id);
    const first = days.get(id);
    const trip = first ? ' · ' + first + 'd' : '';
    if (!first && pool?.length && !count) return 'No route from here';
    if (s.owners[id] !== 0) {
      if (s.owners[id] === -1) return 'Independent' + trip;
      return count + ' here' + trip + ' · ' + html(s.factions[s.owners[id]].name);
    }
    const border = byCountry.get(id);
    if (border && !count) return (border.incoming ? border.incoming + ' on the way' : 'Unguarded') + trip;
    return count + ' ready here' + trip;
  }
  function flip(direction) {
    const list = lists[tab],
      n = list.length;
    page = (page + direction + Math.ceil(n / size)) % Math.ceil(n / size);
  }
  function change(index) {
    tab = index;
    page = 0;
  }
  const swap = (id, dir) => {
    const list = lists[tab],
      i = list.indexOf(id);
    return list[(i + dir + list.length) % list.length];
  };
  function arrows(id) {
    if (lists[tab].length < 2 || !lists[tab].includes(id)) return '';
    return (
      '<div class="ord-switch">' +
      [-1, 1]
        .map((d) =>
          button(
            'swap:' + d,
            icon(d < 0 ? 'ArrowLeft' : 'ArrowRight'),
            'square',
            false,
            (d < 0 ? 'Previous' : 'Next') + ' destination · ' + AtlasStrategy.name(s, swap(id, d)),
          ),
        )
        .join('') +
      '</div>'
    );
  }
  function menu(available) {
    rank(available);
    const list = lists[tab],
      n = list.length;
    const headings = lists
      .map((ids, i) =>
        ids.length
          ? '<button type="button" data-order="list:' +
            i +
            '" aria-pressed="' +
            (i === tab) +
            '">' +
            (i === 2 ? icon('TriangleAlert') : '') +
            title[i] +
            ' <small>' +
            ids.length +
            '</small></button>'
          : '',
      )
      .join('');
    const rows = list
      .slice(page * size, (page + 1) * size)
      .map((id) =>
        button(
          'destination:' + id,
          flag(id) + '<span><b>' + show(id) + '</b><small>' + note(id) + '</small></span>',
          'ord-land' + (urgent.has(id) ? ' help-here' : ''),
          false,
          AtlasStrategy.name(s, id) + ' · ' + AtlasStrategy.capital(s, id).name,
        ),
      )
      .join('');
    const nav =
      n > size
        ? '<div class="ord-pager">' +
          button('page:-1', icon('ArrowLeft') + ' Back', 'secondary', false, 'Previous countries') +
          '<small>' +
          (page * size + 1) +
          '–' +
          Math.min(n, (page + 1) * size) +
          ' of ' +
          n +
          '</small>' +
          button('page:1', 'More ' + icon('ArrowRight'), 'secondary', false, 'More countries') +
          '</div>'
        : '<small class="ord-tip">Fastest routes first. Choose a country to check your team’s arrival day.</small>';
    return '<div class="ord-tabs">' + headings + '</div><div class="ord-grid">' + rows + '</div>' + nav;
  }
  return { select, menu, arrows, swap, flip, change };
}
