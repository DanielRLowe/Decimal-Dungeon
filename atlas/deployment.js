// Only movement previews live here. All confirmed orders still go through
// the simulation, including travel time, access, influence and saved groups.
const S = AtlasStrategy;
const board = DungeonCampaign.NATIONS;

export const borders = S.borders;

export function enclosures(s) {
  const result = [];
  for (const { id } of board) {
    const progress = S.enclosure(s, id);
    if (progress) result.push({ id, ...progress });
  }
  return result.sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.days - a.days || a.id - b.id);
}

// Keep the last guard on each contested edge, and leave all active defenders
// in place during a challenge. Manual selection can override the suggestion.
function available(rows) {
  return new Map(rows.map((row) => [row.id, row.due ? 0 : Math.max(0, row.guards - 1)]));
}
function candidates(s, paths, to, limits, assigned, opponent) {
  const counter = opponent == null ? null : S.matchup(s, opponent).counter;
  const choices = [];
  for (const [id, { unit, options }] of paths) {
    const route = options.get(to);
    if (!route || assigned.has(id) || limits.get(unit.country) === 0) continue;
    choices.push({
      id,
      from: unit.country,
      to,
      type: unit.type,
      days: route.days,
      matched: unit.type === counter,
    });
  }
  return choices.sort((a, b) => a.days - b.days || Number(b.matched) - Number(a.matched) || a.id - b.id);
}
export function deployment(s, to) {
  const ids = S.readyUnits(s);
  const paths = S.orderPaths(s, ids, to) ?? new Map();
  const reachable = [];
  for (const [id, record] of paths) {
    const trip = record.options.get(to);
    if (trip) reachable.push([id, { days: trip.days, from: record.unit.country }]);
  }
  const rows = borders(s);
  const opponent = s.owners[to] !== 0 ? to : rows.find((r) => r.id === to)?.opponent;
  const assigned = S.guardDuty(s);
  const limits = available(rows);
  const [best] = candidates(s, paths, to, limits, assigned, opponent);
  // Keep arrival order independent of the suggestion. The nearest unit
  // may be a country's only guard or have a standing assignment.
  const options = new Map(
    reachable.sort(
      ([a, x], [b, y]) =>
        x.days - y.days ||
        S.name(s, x.from).localeCompare(S.name(s, y.from)) ||
        Number(b === best?.id) - Number(a === best?.id) ||
        a - b,
    ),
  );
  const guards = new Set(
    [...options].filter(([id, o]) => assigned.has(id) || limits.get(o.from) === 0).map(([id]) => id),
  );
  let reason = '';
  if (!best) {
    reason = !ids.length
      ? 'No troops are ready. Train a group or wait for one to arrive.'
      : options.size
        ? 'Moving a guard would weaken a border. Select a unit manually.'
        : S.previewOrder(s, ids, to).reason;
  }
  return { suggested: best ? [best.id] : [], options, guards, reason, paths };
}

export function coverPlan(s, rows = borders(s)) {
  const gaps = rows.filter((row) => !row.guards && !row.incoming);
  if (!gaps.length) return [];
  const paths = S.orderPaths(s, S.readyUnits(s)) ?? new Map();
  const limits = available(rows),
    assigned = new Set(S.guardDuty(s).keys()),
    moves = [];
  for (const row of gaps) {
    const [best] = candidates(s, paths, row.id, limits, assigned, row.opponent);
    if (!best || (row.due && s.day + best.days > row.due)) continue;
    assigned.add(best.id);
    if (limits.has(best.from)) limits.set(best.from, limits.get(best.from) - 1);
    moves.push(best);
  }
  return moves;
}

// Recompute the displayed moves and stage them as a batch. A stale proposal
// never leaves half of the player's reserve on the road.
export function cover(s, proposed, campaign) {
  const moves = coverPlan(s);
  if (!moves.length || JSON.stringify(proposed) !== JSON.stringify(moves))
    return { ok: false, reason: 'Border conditions changed. Review the new routes.' };
  const draft = structuredClone(s);
  for (const move of moves) {
    const r = S.order(draft, [move.id], move.to, campaign + '-' + draft.operations);
    if (!r.ok || r.attack) return { ok: false, reason: 'A friendly route is no longer available.' };
  }
  Object.assign(s, draft);
  return { ok: true };
}

export function recommendRecruit(s, rows = borders(s), lossAt = null) {
  const candidates = rows.filter((r) => !r.incoming && (!r.guards || r.risk));
  const row = candidates.find((r) => r.due && !r.guards) ?? candidates.find((r) => r.due) ?? candidates[0];
  if (
    !row &&
    (s.owners[lossAt] !== 0 ||
      s.units.some((u) => !u.owner && !u.transit && (u.route?.at(-1) ?? u.move?.to ?? u.country) === lossAt))
  )
    return null;
  const id = row?.id ?? lossAt;
  const counter = row?.opponent != null ? S.matchup(s, row.opponent).counter : null;
  const type = counter && S.canTrain(s, id, counter).ok ? counter : 'infantry';
  const reason = !row
    ? 'Replace a group lost here.'
    : row.due
      ? (row.risk ? 'The guards may take losses' : 'No guard will be here') + ' on day ' + row.due + '.'
      : 'No guard here. ' +
        row.rivals +
        (row.rivals === 1
          ? ' neighboring territory belongs to a rival.'
          : ' neighboring territories belong to rivals.');
  return { id, type, reason, cost: S.citizens.price(s, id, S.TROOPS[type].cost) };
}

// Prefer a first economic project where its effects are most useful. A country
// must be available to build in right now, and no purchase is automatic.
export function recommendProject(s, rows = borders(s)) {
  const frontier = new Map(rows.map((r) => [r.id, r]));
  const options = [];
  for (const { id, neighbors } of board) {
    if (s.owners[id] !== 0) continue;
    const edge = frontier.get(id);
    const country = s.countries[id];
    const connections = neighbors.filter(
      (i) => s.owners[i] === 0 && !s.countries[i].built.includes('rail'),
    ).length;
    const priority = edge?.due ? -20 : edge && !edge.guards ? -4 : 0;
    function consider(key, score, reason) {
      const plan = S.canBuild(s, id, key);
      if (plan.ok)
        options.push({
          id,
          key,
          score: score + priority,
          reason,
          days: plan.days,
          cost: S.BUILDINGS[key].cost,
          materials: S.BUILDINGS[key].materials,
        });
    }
    consider('city', 10 + (country.built.includes('industry') ? 3 : 0), 'Earn 2 more points per day.');
    if (connections >= 2)
      consider(
        'rail',
        8 + connections + (edge ? 3 : 0),
        'Cut travel to one day on ' + connections + ' friendly links.',
      );
    consider(
      'industry',
      14 - country.built.length + (edge ? 2 : 0),
      'Gain a group, earn 1 influence per day and halve future build times here.',
    );
    consider('university', 7, 'Store 5 more influence and earn 5 points per new country.');
  }
  return (
    options.sort(
      (a, b) =>
        b.score - a.score ||
        a.days - b.days ||
        Number(b.id === s.home) - Number(a.id === s.home) ||
        a.id - b.id,
    )[0] ?? null
  );
}

export function agreementBlock(s, id) {
  const pact = S.relation(s, id);
  if (!pact) return '';
  const owner = s.factions[s.owners[id]];
  const label = pact === 'trade' ? 'Trade' : pact === 'peace' ? 'The non-aggression pact' : 'The alliance';
  return owner
    ? label +
        ' with ' +
        owner.name +
        ' blocks your attacks on all its holdings, including ' +
        S.name(s, id) +
        '.'
    : label + ' with ' + S.name(s, id) + ' blocks your attack.';
}

// The same estimate appears before confirming on either map or in the roster.
export function battleNote(battle) {
  if (!battle || !battle.ours) return '';
  if (!battle.theirs) return 'No rival groups here · No losses expected';
  function band({ min, max, low, high }) {
    if (min === max) return String(min);
    if (max === 1) return Math.max(1, Math.min(99, Math.round((low + high) * 50))) + '% chance of 1';
    return min + '–' + max;
  }
  return (
    battle.ours +
    ' vs ' +
    battle.theirs +
    ' · Estimated losses · You ' +
    band(battle.us) +
    ' · Rival ' +
    band(battle.them) +
    (battle.repel ? ' · ' + battle.repel + '% chance of being turned back' : '')
  );
}

export function surrenderNote(count) {
  return count
    ? 'Capture this home country and ' +
        count +
        ' other ' +
        (count === 1 ? 'country joins' : 'countries join') +
        ' your empire.'
    : '';
}
