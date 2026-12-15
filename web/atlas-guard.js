/* Standing orders use the same friendly links, travel times and challenge
   deadlines as manual orders. Only the assignment is saved. The front and
   each route are derived from the current board, including custom maps. */
(function (root, makeGuard) {
  if (typeof module === 'object' && module.exports) module.exports = makeGuard;
  else root.AtlasGuard = makeGuard;
})(globalThis, function makeGuard(rules) {
  'use strict';
  const {
    nations,
    friendlyLinks,
    travelDays,
    pathsFrom,
    depart,
    guardRisk,
    peaceful,
    enclosure,
    name,
    story,
  } = rules;

  function duty(s) {
    const map = new Map();
    for (const group of s.squads || []) if (group.guard) for (const id of group.ids) map.set(id, group);
    return map;
  }
  function conflict(s, groupId, ids) {
    const assigned = duty(s);
    for (const id of ids) {
      const other = assigned.get(id);
      if (other && other.id !== groupId)
        return (
          'Unit ' + id + ' already guards with ' + other.name + '. End that order or edit the group first.'
        );
    }
    return '';
  }
  function validScope(s, scope) {
    if (scope === 'all') return true;
    if (typeof scope !== 'string' || !/^(near|rival):(0|[1-9]\d*)$/.test(scope)) return false;
    const [kind, id] = scope.split(':');
    return kind === 'near' ? s.owners[+id] === 0 : +id > 0 && !!s.factions[+id] && s.owners.includes(+id);
  }

  // Also count reinforcements already in motion, at their final stop only.
  function borders(s, neutral = false) {
    const challenges = new Map(s.warnings.map((w) => [w.target, w]));
    const frontier = new Map();
    for (const { id, neighbors } of nations) {
      if (s.owners[id] !== 0 || id === s.home) continue;
      const rivals = neighbors.filter(
        (n) => s.owners[n] > 0 && !peaceful(s, s.owners[n]) && !enclosure(s, n)?.eligible,
      );
      const warning = challenges.get(id);
      if (!rivals.length && !warning && !(neutral && neighbors.some((n) => s.owners[n] === -1))) continue;
      frontier.set(id, {
        id,
        guards: 0,
        incoming: 0,
        late: 0,
        due: warning?.due ?? null,
        rivals: rivals.length,
        opponent: warning ? rivals.find((n) => s.owners[n] === warning.owner) : rivals[0],
        risk: warning ? guardRisk(s, id) : 0,
        ...(neutral ? { facing: rivals.map((n) => s.owners[n]) } : {}),
      });
    }
    for (const u of s.units) {
      if (u.owner || u.transit) continue;
      const row = frontier.get(u.route?.at(-1) ?? u.move?.to ?? u.country);
      if (!row) continue;
      if (!u.move) {
        row.guards++;
        continue;
      }
      let { end, to } = u.move;
      for (const step of u.route || []) {
        end += travelDays(s, u, to, step);
        to = step;
      }
      if (row.due && end > row.due) row.late++;
      else row.incoming++;
    }
    return [...frontier.values()].sort(
      (a, b) =>
        (a.due ?? Infinity) - (b.due ?? Infinity) ||
        a.guards + a.incoming - (b.guards + b.incoming) ||
        b.rivals - a.rivals ||
        a.id - b.id,
    );
  }

  function front(s, scope) {
    let rows = borders(s, true);
    const [kind, key] = scope.split(':');
    if (kind === 'rival') return rows.filter((r) => r.facing.includes(+key));
    if (kind === 'near') {
      // Follow the local edge as the anchor moves into the interior. Stay
      // within one link of the nearest edge, on the same connected land.
      const distance = new Map([[+key, 0]]);
      for (const [id, steps] of distance)
        for (const n of friendlyLinks(s, id))
          if (s.owners[n] === 0 && !distance.has(n)) distance.set(n, steps + 1);
      rows = rows.filter((r) => distance.has(r.id));
      const nearest = Math.min(...rows.map((r) => distance.get(r.id)));
      rows = rows.filter((r) => distance.get(r.id) <= nearest + 1);
    }
    const exposed = rows.filter((r) => r.due || r.rivals);
    return exposed.length ? exposed : rows;
  }

  function plan(s, id, scope) {
    const group = s.squads.find((g) => g.id === id);
    const fail = (reason) => ({ ok: false, reason, moves: [], rows: [] });
    if (!group) return fail('Choose a saved group.');
    if (scope === undefined) scope = group.guard;
    if (!validScope(s, scope)) return fail('Choose a current rival or one of your own countries.');
    const overlap = conflict(s, id, group.ids);
    if (overlap) return fail(overlap);
    const rows = front(s, scope);
    const members = new Set(group.ids);
    const held = new Set(s.warnings.map((w) => w.target));
    s.countries.forEach((c, id) => {
      if (c.rebels) held.add(id);
    });
    const available = s.units.filter((u) => members.has(u.id) && !u.move && !held.has(u.country));
    const moves = [];
    const count = new Map(rows.map((r) => [r.id, r.guards + r.incoming]));
    const paths = new Map();
    // Prefer an open challenge first, then spread extra troops evenly.
    // A transfer within the line must improve its balance. Equal positions
    // stay in place, so groups never trade places on successive days.
    const rank = (r) => (r.due && !count.get(r.id) ? -1 : count.get(r.id));
    const waiting = rows.slice();
    while (available.length && waiting.length) {
      waiting.sort(
        (a, b) =>
          rank(a) - rank(b) ||
          (a.due ?? Infinity) - (b.due ?? Infinity) ||
          b.rivals - a.rivals ||
          a.id - b.id,
      );
      const row = waiting[0];
      let best;
      for (const u of available) {
        const from = u.country;
        const strength = count.get(from) ?? Infinity;
        if (from === row.id || strength <= rank(row) + 1) continue;
        const key = from + ':' + u.type;
        if (!paths.has(key)) paths.set(key, pathsFrom(s, u));
        const path = paths.get(key).get(row.id);
        if (!path) continue;
        let days = 0;
        for (let i = 0; i < path.length; i++) days += travelDays(s, u, i ? path[i - 1] : from, path[i]);
        if (row.due && s.day + days > row.due) continue;
        if (!best || strength > best.strength || (strength === best.strength && days < best.days))
          best = { u, from, strength, path, days };
      }
      if (!best) {
        waiting.shift();
        continue;
      }
      const { u, from, path, days } = best;
      moves.push({ id: u.id, from, to: row.id, days, path });
      available.splice(available.indexOf(u), 1);
      if (count.has(from)) count.set(from, count.get(from) - 1);
      count.set(row.id, count.get(row.id) + 1);
    }
    return { ok: true, reason: '', moves, rows: rows.map((r) => ({ ...r, planned: count.get(r.id) })) };
  }

  function send(s, group, moves) {
    if (!moves.length) return;
    const roster = new Map(s.units.map((u) => [u.id, u]));
    for (const m of moves) {
      const unit = roster.get(m.id);
      const [first, ...rest] = m.path;
      unit.route = rest;
      depart(unit, m.from, first, s.day, travelDays(s, unit, m.from, first));
    }
    const destinations = [...new Set(moves.map((m) => m.to))];
    story(
      s,
      group.name +
        ' sent ' +
        moves.length +
        (moves.length === 1 ? ' unit' : ' units') +
        ' to guard ' +
        destinations
          .slice(0, 3)
          .map((i) => name(s, i))
          .join(', ') +
        (destinations.length > 3 ? ' and ' + (destinations.length - 3) + ' more' : '') +
        '.',
      destinations[0],
    );
  }

  function assign(s, id, scope) {
    const group = s.squads.find((g) => g.id === id);
    if (!group) return { ok: false, reason: 'Choose a saved group.' };
    if (scope === null) {
      delete group.guard;
      return { ok: true, reason: '', moves: [] };
    }
    if (scope === undefined) return { ok: false, reason: 'Choose a border to guard.' };
    const result = plan(s, id, scope);
    if (!result.ok) return result;
    group.guard = scope;
    send(s, group, result.moves);
    return result;
  }

  function advance(s) {
    for (const group of s.squads) {
      if (!group.guard) continue;
      if (!validScope(s, group.guard)) {
        delete group.guard;
        story(s, group.name + ' is available again. Its assigned border no longer exists.', s.home);
        continue;
      }
      const result = plan(s, group.id);
      send(s, group, result.moves);
    }
  }
  return { duty, borders, conflict, validScope, plan, assign, advance };
});
