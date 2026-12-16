/* Country clocks travel with ownership. Festivals never tick the strategy clock. */
(function (root, make) {
  if (typeof module !== 'undefined' && module.exports) module.exports = make;
  else root.AtlasCitizens = make;
})(globalThis, function makeCitizens(rules) {
  'use strict';
  const {
    nations,
    total,
    name,
    story,
    medal,
    fail,
    ok,
    guardsAt,
    estimate,
    removeLosses,
    random,
    limits,
    types,
  } = rules;
  const TURN = 12,
    STREAK = 36,
    FEE = 5;
  const venues = [
    { name: 'Town square', floor: 0, relief: 0 },
    { name: 'Local Fair', floor: 25, relief: 1, points: 30, materials: 15 },
    { name: 'Grand Stadium', floor: 35, relief: 3, points: 80, materials: 30 },
    { name: 'Mega Amusement Park', floor: 45, relief: 5, points: 165, materials: 55 },
  ];
  const games = {
    diplomacy: { name: 'Diplomacy Cards', level: 0, max: 20 },
    supply: { name: 'Supply Drop Match-3', level: 1, max: 30 },
    pachinko: { name: 'Royal Pachinko', level: 2, max: 50 },
  };
  const fresh = (venue = 0) => ({
    happiness: 50,
    venue,
    moodDays: TURN,
    unrest: 0,
    rebels: 0,
    defectors: [],
    retakeDay: 0,
    materialQuarter: 0,
  });
  const ledger = () => ({ points: 0, influence: 0, days: 0, best: 0 });
  function upgrade(s) {
    if (s.civic) return;
    s.civic = ledger();
    s.countries.forEach((c, id) => {
      Object.assign(c, fresh());
      // Give established empires a staggered first turn to prepare.
      if (!s.owners[id]) c.moodDays += id % TURN;
    });
  }
  const within = (v, max, min = 0) => Number.isSafeInteger(v) && v >= min && v <= max;
  function valid(s) {
    if (!Object.hasOwn(s, 'civic'))
      return s.countries.every((c) => Object.keys(fresh()).every((k) => !Object.hasOwn(c, k)));
    const l = s.civic;
    const seen = new Set(s.units.map((u) => u.id));
    function validRebels(c) {
      if (
        !Array.isArray(c.defectors) ||
        !within(c.rebels, 4 + c.defectors.length, c.defectors.length ? c.defectors.length + 1 : 0)
      )
        return false;
      if (c.retakeDay !== 0 && (!c.rebels || !within(c.retakeDay, s.day + 2 * nations.length, s.day + 1)))
        return false;
      return c.defectors.every((u) => {
        if (!u || !within(u.id, s.nextUnit - 1, 1) || seen.has(u.id) || !types.includes(u.type)) return false;
        seen.add(u.id);
        return true;
      });
    }
    return (
      !!l &&
      within(l.points, 3) &&
      within(l.influence, 3) &&
      within(l.best, s.day) &&
      within(l.days, l.best) &&
      s.countries.every(
        (c, i) =>
          within(c.happiness, 100) &&
          within(c.venue, 3) &&
          within(c.moodDays, 2 * TURN - 1, 1) &&
          within(c.materialQuarter, 3) &&
          within(c.unrest, 3) &&
          validRebels(c) &&
          !(c.unrest && c.rebels) &&
          (c.happiness < 40 && s.owners[i] === 0) === !!(c.unrest || c.rebels),
      )
    );
  }
  const tier = (c) => (c.happiness >= 80 ? 'Golden Age' : c.happiness < 40 ? 'Unrest' : 'Content');
  const rate = (c) => (c.happiness >= 80 ? 1.25 : c.happiness < 40 ? 0.5 : 1);
  const pressure = (count) => 1 + [5, 15, 40, 80, 140].filter((n) => count >= n).length;
  const decay = (c, count) => Math.max(0, pressure(count) - venues[c.venue].relief);
  // Pool quarter points across countries so a small country's bonus isn't rounded away.
  function production(s, key, commit) {
    let amount = (s.civic?.[key] ?? 0) / 4;
    s.countries.forEach((c, i) => {
      if (s.owners[i] !== 0) return;
      const has = (b) => Number(c.built.includes(b));
      const base = key === 'points' ? 1 + 2 * has('city') + has('university') : has('industry');
      amount += base * rate(c);
    });
    if (commit) s.civic[key] = (amount % 1) * 4;
    return Math.floor(amount);
  }
  function recover(c, base, cap) {
    const amount = c.materialQuarter / 4 + base * rate(c);
    c.materials = Math.min(cap, c.materials + Math.floor(amount));
    c.materialQuarter = c.materials === cap ? 0 : (amount % 1) * 4;
  }
  // Instant training has no build timer. Apply output per point to the whole batch.
  const price = (s, id, base) => Math.ceil(base / rate(s.countries[id]));
  function boost(c, amount) {
    const before = c.happiness;
    c.happiness = Math.min(100, before + amount);
    if (c.happiness >= 40) c.unrest = 0;
    return c.happiness - before;
  }
  // Only settled units switch sides. Keep each unit's identity in the
  // rebel army, with a single owner even after a save and reload.
  function defect(s, revolt) {
    const changed = new Set();
    for (const id of revolt) {
      const c = s.countries[id];
      c.defectors = guardsAt(s, id).map(({ id, type }) => ({ id, type }));
      c.rebels += c.defectors.length;
      for (const u of c.defectors) changed.add(u.id);
    }
    if (changed.size) {
      s.units = s.units.filter((u) => !changed.has(u.id));
      for (const g of s.squads) g.ids = g.ids.filter((id) => !changed.has(id));
      s.squads = s.squads.filter((g) => g.ids.length);
      // Honor the last-survivor guarantee of pre-battle-model journeys.
      let spare = s.units.filter((u) => !u.owner && !u.transit).length - 1;
      for (const a of s.attacks) if (a.losses && spare-- <= 0) a.losses = 0;
    }
    return changed;
  }
  function advance(s) {
    const count = total(s);
    const unhappy = [],
      revolt = [];
    s.countries.forEach((c, id) => {
      if (s.owners[id] !== 0 || --c.moodDays > 0) return;
      c.moodDays = TURN;
      if (c.rebels) return;
      c.happiness = Math.max(venues[c.venue].floor, c.happiness - decay(c, count));
      if (c.happiness >= 40) return;
      if (!c.unrest) {
        c.unrest = 3;
        unhappy.push(id);
      } else if (!--c.unrest) {
        c.rebels = Math.max(1, limits[id].slots - 2);
        revolt.push(id);
      }
    });
    const changed = defect(s, revolt);
    if (changed.size)
      story(
        s,
        changed.size +
          (changed.size === 1 ? ' stationed troop joined' : ' stationed troops joined') +
          ' the rebellion.',
        revolt[0],
      );
    for (const [ids, event] of [
      [unhappy, 'Unrest'],
      [revolt, 'Rebellion'],
    ]) {
      if (ids.length)
        story(
          s,
          event +
            ' in ' +
            name(s, ids[0]) +
            (ids.length > 1 ? ' and ' + (ids.length - 1) + ' more' : '') +
            '.',
          ids[0],
        );
    }
    return changed;
  }
  function streak(s) {
    const l = s.civic;
    l.days = s.owners.every((side, i) => !side && s.countries[i].happiness >= 40) ? l.days + 1 : 0;
    l.best = Math.max(l.best, l.days);
    if (l.days === STREAK && !s.medals.includes('Happy world')) {
      medal(s, 'Happy world');
      story(s, 'Happy world medal! Every country stayed at 40% or higher for ' + STREAK + ' days.', s.home);
    }
  }
  const owns = (s, id) => Number.isInteger(id) && s.owners[id] === 0;
  function venueCheck(s, id) {
    if (!owns(s, id)) return fail('Choose one of your countries.');
    const c = s.countries[id],
      next = venues[c.venue + 1];
    if (c.rebels) return fail('Defeat the rebels first.');
    if (!next) return fail('Top venue built.');
    if (s.points < next.points) return fail('Need ' + (next.points - s.points) + ' more points.');
    if (c.materials < next.materials)
      return fail('Need ' + (next.materials - c.materials) + ' more materials.');
    return ok();
  }
  function build(s, id) {
    const check = venueCheck(s, id);
    if (!check.ok) return check;
    const c = s.countries[id],
      next = venues[++c.venue];
    s.points -= next.points;
    c.materials -= next.materials;
    boost(c, Math.max(0, next.floor - c.happiness));
    story(s, next.name + ' opened in ' + name(s, id) + '.', id);
    return ok();
  }
  function fightInfo(s, id, reinforcements = []) {
    const count = s.countries[id].rebels;
    const troops = guardsAt(s, id).concat(reinforcements);
    const { us } = estimate(s, troops, { length: count }, 'rebel', true);
    return { count, troops, us };
  }
  function fight(s, id, observe) {
    if (!owns(s, id) || !s.countries[id].rebels) return fail('No rebels here.');
    const { count, troops, us } = fightInfo(s, id);
    if (troops.length < count) return fail('Bring at least ' + count + ' troops here first.');
    const lost = us.high ? Math.floor(us.low + (us.high - us.low) * random(s) + random(s)) : 0;
    removeLosses(s, id, troops, lost, 'rebel');
    Object.assign(s.countries[id], { rebels: 0, defectors: [], retakeDay: 0, happiness: 50, moodDays: TURN });
    story(s, 'Reconquered ' + name(s, id) + '. Happiness restored to 50%.', id);
    observe?.({
      kind: 'reclaim', country: id, owner: -1, day: s.day, participants: troops,
      rebels: count, won: true, report: { lost, enemyLost: count },
    });
    return { ...ok(), lost };
  }
  function arrive(s, reports, observe) {
    s.countries.forEach((c, id) => {
      if (!c.retakeDay || c.retakeDay > s.day) return;
      c.retakeDay = 0;
      const enemyLost = c.rebels;
      const r = fight(s, id, observe);
      if (r.ok) reports.push({ country: id, reconquered: true, lost: r.lost, enemyLost });
      else story(s, name(s, id) + ' needs more troops to reconquer it.', id);
    });
  }

  function continent(region) {
    if (region === 'South America') return region;
    if (region.endsWith('America') || region === 'Caribbean') return 'North America';
    return ['Asia', 'Europe', 'Africa'].find((area) => region.endsWith(area)) || 'Oceania';
  }
  const areas = nations.map((n) => ({ region: n.region, continent: continent(n.region || '') }));
  function area(s, id, scope) {
    if (!owns(s, id) || !['local', 'region', 'continent'].includes(scope)) return null;
    const local = scope === 'local';
    const label = local ? name(s, id) : areas[id][scope];
    const all = local ? [id] : nations.map((_, i) => i).filter((i) => areas[i][scope] === label);
    const held = all.filter((i) => owns(s, i));
    const ids = held.filter((i) => local || !s.countries[i].rebels);
    return {
      label,
      held: held.length,
      size: all.length,
      ids,
      complete: held.length === all.length,
      venue: Math.max(0, ...ids.map((i) => s.countries[i].venue)),
      price: 30 + 24 * ids.length,
    };
  }
  function celebrate(s, id, group, amount) {
    let helped = 0,
      saved = 0;
    for (const i of group.ids) {
      const c = s.countries[i],
        danger = c.unrest || c.rebels;
      if (boost(c, amount)) helped++;
      if (danger && c.happiness >= 40) {
        saved++;
        if (c.rebels) {
          Object.assign(c, { rebels: 0, defectors: [], retakeDay: 0, moodDays: TURN });
          story(s, 'Citizens in ' + name(s, i) + ' ended the rebellion peacefully.', i);
        }
      }
    }
    story(
      s,
      group.label +
        ' festival · +' +
        amount +
        ' happiness in ' +
        helped +
        (helped === 1 ? ' country.' : ' countries.'),
      id,
    );
    return { ...ok(), helped, saved, amount };
  }
  function host(s, id, scope) {
    const group = area(s, id, scope);
    if (!group?.complete || scope === 'local' || !group.ids.length)
      return fail('Control the whole region first.');
    if (s.points < group.price) return fail('You need more points.');
    if (group.ids.every((i) => s.countries[i].happiness === 100)) return fail('Already at 100%.');
    s.points -= group.price;
    return celebrate(s, id, group, 30);
  }
  // A live round is single use and belongs to this campaign only. Save the
  // card fee at launch so closing a losing hand cannot undo the cost.
  const rounds = new WeakMap();
  function start(s, id, scope, key) {
    const group = area(s, id, scope);
    if (!group?.complete || !group.ids.length) return fail('Choose a place that can celebrate.');
    if (!Object.hasOwn(games, key) || games[key].level > group.venue)
      return fail('Upgrade your venue first.');
    if (key === 'diplomacy') {
      if (s.points < FEE) return fail('You need ' + FEE + ' points to play.');
      s.points -= FEE;
    }
    const ticket = { ...ok() };
    rounds.set(ticket, { s, id, scope, key });
    return ticket;
  }
  function finish(s, ticket, amount) {
    const round = rounds.get(ticket);
    if (round?.s !== s) return fail('This festival has ended.');
    rounds.delete(ticket);
    const { id, scope, key } = round;
    const group = area(s, id, scope);
    if (
      !group?.complete ||
      !group.ids.length ||
      !within(amount, games[key].max) ||
      (key === 'diplomacy' && amount !== 0 && amount !== 20)
    )
      return fail('Invalid festival result.');
    if (key === 'diplomacy' && amount) s.points += FEE;
    return celebrate(s, id, group, amount);
  }
  return {
    TURN,
    STREAK,
    FEE,
    venues,
    games,
    fresh,
    ledger,
    upgrade,
    valid,
    tier,
    rate,
    price,
    pressure,
    decay,
    production,
    recover,
    advance,
    arrive,
    streak,
    venueCheck,
    build,
    skyFestival: (s, id, amount) => celebrate(s, id, { ids: [id], label: 'Aurora' }, amount),
    fightInfo,
    fight,
    area,
    host,
    start,
    finish,
  };
});
