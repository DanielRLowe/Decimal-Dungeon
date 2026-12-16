// Keep challenges and actual rebellions ahead of notices about the economy.
// At most one badge is needed at a capital. The country panel still has all
// the details when a challenge coincides with a change in happiness.
export function mapAlerts({ s, selected }, borders, enclosures, { urgent, compareNeeds }) {
  if (!s) return [];
  const challenges = Array.from(borders.values()).filter((b) => b.due != null);
  const challenged = new Set(challenges.map((b) => b.id));
  const rebels = [],
    selectedMood = [],
    risks = [],
    recovering = [],
    stars = [];
  s.countries.forEach((c, id) => {
    if (s.owners[id] !== 0 || challenged.has(id)) return;
    if (c.rebels) {
      rebels.push({ id, rebels: c.rebels });
      return;
    }
    if (!c.unrest && c.happiness < 80) return;
    const item = { id, unrest: c.unrest, golden: !c.unrest, urgent: !!c.unrest && urgent(c) };
    if (id === selected) selectedMood.push(item);
    else if (item.urgent) risks.push(item);
    else if (item.unrest) recovering.push(item);
    else stars.push(item);
  });
  rebels.sort((a, b) => Number(b.id === selected) - Number(a.id === selected) || b.rebels - a.rebels);
  risks.sort((a, b) => compareNeeds(s.countries[a.id], s.countries[b.id]));
  return [
    ...challenges,
    ...rebels,
    ...selectedMood,
    ...risks,
    ...Array.from(enclosures.values()).filter((e) => e.eligible),
    ...recovering,
    ...stars,
  ];
}

// The globe has its own zoom range. Share a single allowance across wrapped
// copies of the flat map. Only spend it once a badge actually fits on screen.
export function alertBudget({ selected, layer, bordersOnly }, { scale, w, h }, globeZoom) {
  const zoom = globeZoom == null ? scale : globeZoom * 2;
  const room = Math.max(3, Math.min(6, Math.round((w * h) / 180000)));
  const focus = bordersOnly || layer === 'Buildings' || layer === 'Defense' || layer === 'Regions';
  const details = zoom >= 6 && !focus;
  let left = zoom >= 12 ? Infinity : zoom >= 6 ? room * 3 : zoom >= 3 ? room * 2 : room;
  const limited = (item) => (item.unrest || item.golden) && item.id !== selected;
  return {
    allows: (item) => !limited(item) || (left > 0 && (item.urgent || details)),
    placed(item) {
      if (limited(item)) left--;
    },
  };
}

export function moodHint(c, urgent) {
  if (c.rebels) return c.rebels + (c.rebels === 1 ? ' rebel' : ' rebels') + ' · Click to reclaim';
  if (c.unrest)
    return urgent(c)
      ? 'Unrest · ' + c.unrest + (c.unrest === 1 ? ' recovery check left' : ' recovery checks left')
      : 'Recovering in peace · Next check in ' + c.moodDays + (c.moodDays === 1 ? ' day' : ' days');
  if (c.happiness >= 80) return 'Golden Age · +25% production';
}
