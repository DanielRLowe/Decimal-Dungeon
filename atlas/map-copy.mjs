import { recordMap } from './history.mjs';

// Moving a border must never silently move a campaign onto an unrelated set
// of country IDs. Only fork maps whose existing countries retain their IDs.
export function campaignCopy(world, target, current, strategy, selected, campaign) {
  if (!world.s) return null;
  const nations = target.board.NATIONS;
  const previous = current.filter((d) => !d.into);
  const additions = target.design.filter((d) => !d.into);
  if (
    previous.some(
      (d, i) => !additions[i] || d.source !== additions[i].source || d.territory !== additions[i].territory,
    )
  )
    return null;
  const rules = strategy.forBoard(target.board, target.capitals);
  const next = structuredClone(world);
  const { s } = next;
  const count = s.countries.length;
  const extra = nations.length - count;
  if (extra < 0 || extra !== additions.length - previous.length) return null;
  if (extra) {
    // New countries are independent. None of the original country's units,
    // buildings or projects are confiscated when part of its land is split off.
    const defaults = rules.create(s.home, s.seed);
    s.owners.push(...Array(extra).fill(-1));
    s.countries.push(...defaults.countries.slice(count));
    for (const frame of next.mapLog) frame.map += '0'.repeat(extra);
    recordMap(next.mapLog, s);
  }
  for (let i = 0; i < previous.length; i++) {
    const id = count - previous.length + i,
      old = previous[i],
      edit = additions[i];
    const c = s.countries[id];
    if (old.name !== edit.name) c.name = '';
    if (old.capital !== edit.capital) c.capital = '';
    if (id === s.home) {
      const empire = s.factions[0];
      if (empire.name === old.name) empire.name = edit.name;
      if (empire.color === old.color) empire.color = edit.color;
    }
  }
  s.countries.forEach((c, id) => {
    if (c.site && !target.capitals.containsPoint(id, c.site.x, c.site.y)) c.site = null;
    c.materials = Math.min(c.materials, rules.constructionInfo(s, id).capacity);
  });
  for (const id of Object.keys(s.enclosures)) if (!rules.enclosure(s, +id)?.eligible) delete s.enclosures[id];
  // Preserve all orders and projects. If new geography makes an order or
  // building queue invalid, offer a fresh start and leave this save alone.
  if (!rules.valid(s)) return null;
  next.selected = selected;
  next.campaign = campaign;
  next.layer = 'Political';
  return next;
}
