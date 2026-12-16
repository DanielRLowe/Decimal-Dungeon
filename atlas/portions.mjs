// A country with 2,000 infantry should take up one line. Keep the unit IDs
// behind each count so the simulation, named groups and save format agree.
export const portionSize = (size, percent) =>
  !size || percent <= 0 ? 0 : Math.min(size, Math.max(1, Math.round((size * percent) / 100)));

export function makePool(units, borders, duty, trip, counter) {
  const ready = units.filter((u) => !u.owner && !u.move && !u.transit);
  const bySite = new Map();
  const days = (u) => (trip ? (trip.options.get(u.id)?.days ?? Infinity) : 0);
  const priority = (a, b) =>
    days(a) - days(b) || Number(b.type === counter) - Number(a.type === counter) || a.id - b.id;
  for (const unit of ready) {
    if (!bySite.has(unit.country)) bySite.set(unit.country, []);
    bySite.get(unit.country).push(unit);
  }
  const protectedIds = new Set(ready.filter((u) => duty.has(u.id)).map((u) => u.id));
  for (const row of borders) {
    const here = bySite.get(row.id);
    if (!here) continue;
    if (row.due != null) {
      for (const u of here) protectedIds.add(u.id);
    } else if (!here.some((u) => protectedIds.has(u.id))) {
      // Leave a non-traveler or the slowest option to hold the border.
      protectedIds.add(here.slice().sort(priority).at(-1).id);
    }
  }
  const candidates = ready.filter((u) => Number.isFinite(days(u))).sort(priority);
  const scope = (site, protect) =>
    candidates.filter((u) => (site == null || u.country === site) && (!protect || !protectedIds.has(u.id)));
  return { ready, candidates, bySite, protectedIds, days, scope };
}

// Evenly interleave types, using the fastest available members of each.
// Taking a longer prefix always keeps every previous unit. Rounding each
// type independently could select 4 of 4 when the player asked for half.
export function mixOrder(candidates) {
  const totals = new Map(),
    seen = new Map();
  for (const u of candidates) totals.set(u.type, (totals.get(u.type) ?? 0) + 1);
  return candidates
    .map((unit, rank) => {
      const index = seen.get(unit.type) ?? 0;
      seen.set(unit.type, index + 1);
      return { unit, rank, position: (index + 0.5) / totals.get(unit.type) };
    })
    .sort((a, b) => a.position - b.position || a.rank - b.rank)
    .map((row) => row.unit.id);
}

export function suggestion(s, target, pool, strategy, site = null) {
  const spare = pool.scope(site, true);
  if (target == null || !spare.length) return [];
  const first = spare[0];
  const plan = strategy.previewOrder(s, [first.id], target);
  if (!plan.ok) return [];
  const due = s.warnings.find((w) => w.target === target)?.due;
  if (due != null && s.day + pool.days(first) > due) return [];
  const count = plan.rebels ? (plan.needed ?? 0) + 1 : plan.battle?.theirs || 1;
  // Only use units that arrive by the deadline when suggesting a defense.
  return spare
    .filter((u) => due == null || s.day + pool.days(u) <= due)
    .slice(0, count)
    .map((u) => u.id);
}

// A map click can change which units can travel. Keep the pool from the
// order sheet (source and guard choices included), then apply the chosen
// percentage to the reachable part. No new units may enter the selection.
export function mapPortion(s, basis, target, percentage, strategy, prepared = null) {
  if (target == null)
    return { ids: basis.slice(0, portionSize(basis.length, percentage)), total: basis.length };
  const routes = prepared ?? readyPaths(s, basis, strategy, target);
  const eligible = [];
  for (const { unit, options } of routes?.values() || []) {
    const path = options.get(target);
    if (path) eligible.push({ unit, days: path.days });
  }
  eligible.sort((a, b) => a.days - b.days);
  const list = mixOrder(eligible.map((r) => r.unit));
  return { ids: list.slice(0, portionSize(list.length, percentage)), total: list.length };
}

function readyPaths(s, basis, strategy, target) {
  const ready = new Set(strategy.readyUnits(s));
  return strategy.orderPaths(
    s,
    basis.filter((id) => ready.has(id)),
    target,
  );
}

// A read-only table for one render. Timers, changes of team and new orders
// all refresh it. Hover and the list of destinations use the same paths.
export function travelTable(s, moving, portion, strategy) {
  const paths = readyPaths(s, portion?.basis ?? moving, strategy);
  const targets = new Set();
  const seen = new Set();
  for (const { options } of paths?.values() ?? []) {
    if (seen.has(options)) continue;
    seen.add(options);
    for (const id of options.keys()) targets.add(id);
  }
  return {
    targets: [...targets],
    preview(id) {
      if (!targets.has(id)) return null;
      const ids = portion ? mapPortion(s, portion.basis, id, portion.percent, strategy, paths).ids : moving;
      return strategy.previewOrder(s, ids, id, paths);
    },
  };
}
