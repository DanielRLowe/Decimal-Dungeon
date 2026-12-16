// A short, passive readout. Only a click changes the planned destination.
// Keep the pointer clear and reuse both markup and layout on the same land.
export function mapInspector(node, { flag, html, cap, show, icon }) {
  let key = null,
    width = 0,
    height = 0;
  function clear(map) {
    key = null;
    node.hidden = true;
    if (map.survey) {
      map.survey = null;
      map.fresh = true;
    }
  }
  function report(map, id, travel) {
    const { s, front } = map.data;
    const title = flag(id) + '<b>' + show(id) + '</b>';
    const detail = (text, kind = '') => '<small class="' + kind + '">' + text + '</small>';
    const heading = '<div>' + title + '</div>';
    if (travel) {
      const plan = travel.preview(id);
      if (plan?.ok) {
        map.survey = { id, paths: plan.paths };
        map.fresh = true;
        const day = s.day + plan.days;
        const due = s.warnings.find((w) => w.target === id)?.due;
        const count = plan.units.length;
        const summary =
          (plan.attack ? 'Attack' : 'Defend') + ' · ' + count + (count === 1 ? ' group' : ' groups');
        const price = plan.attack ? plan.cost + ' influence' : 'Free';
        return (
          heading +
          detail(summary) +
          detail(icon('Route') + 'By day ' + day + ' · ' + price, 'trip-estimate') +
          (!plan.affordable
            ? detail('Need ' + plan.shortfall + ' more influence', 'trip-warn')
            : due && day > due
              ? detail('Challenge on day ' + due, 'trip-warn')
              : '')
        );
      }
      return heading + detail('No route with this team');
    }
    const capital = html(cap(id).name);
    if (!s) return heading + detail(capital);
    const ruling = s.factions[s.owners[id]];
    const team = ruling && ruling.home !== id ? ' · ' + html(ruling.name) : '';
    const units = s.units.filter(
      (u) => u.country === id && u.owner === ruling?.id && !u.move && !u.transit,
    ).length;
    let info = '';
    if (s.owners[id] === 0) {
      const place = s.countries[id];
      const due = s.warnings.find((w) => w.target === id)?.due;
      info = place.rebels
        ? detail(place.rebels + ' rebels', 'trip-warn')
        : due
          ? detail('Defend by day ' + due + ' · ' + units + ' here', 'trip-warn')
          : detail(units + ' ready · ' + place.happiness + '% happy', 'trip-estimate');
    } else if (map.contested.has(id)) {
      info = detail('Arriving on day ' + s.attacks.find((a) => a.to === id).due, 'trip-estimate');
    } else if (front.includes(id)) {
      info = detail(
        (units ? units + (units === 1 ? ' rival group' : ' rival groups') : 'Open border') + ' · Plan attack',
        'trip-estimate',
      );
    }
    return heading + detail(capital + team) + info;
  }
  function inspect(map, id, x, y, poi, travel) {
    const data = map.data;
    if (!data || (!poi && (id < 0 || (id === data.selected && (!travel || data.target === id)))))
      return clear(map);
    const next = poi ? 'point:' + poi.name + ' · ' + poi.label : id;
    if (key !== next) {
      clear(map);
      key = next;
      node.hidden = false;
      if (poi) node.textContent = poi.name + ' · ' + poi.label;
      else node.innerHTML = report(map, id, travel);
      width = node.offsetWidth;
      height = node.offsetHeight;
    }
    const dx = x + width + 20 > map.v.w ? x - width - 16 : x + 16;
    const dy = y - height - 12 < 5 ? y + 15 : y - height - 12;
    const left = Math.max(5, Math.min(map.v.w - width - 5, dx));
    const top = Math.max(5, Math.min(map.v.h - height - 5, dy));
    node.style.transform = 'translate3d(' + Math.round(left) + 'px,' + Math.round(top) + 'px,0)';
  }
  return { inspect, clear };
}
