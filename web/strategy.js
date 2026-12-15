/* Atlas Command. All world changes run on game days. The UI owns the clock,
   pause state, validated lesson completions and persistence. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const board = node ? require('./campaign-data.js') : root.DungeonCampaign;
  const capitals = node ? require('./capitals.js') : root.DungeonCapitals;
  const nations = board.NATIONS,
    GOAL = 25;
  const BUILDINGS = {
    city: { name: 'City expansion', cost: 25, days: 5, description: 'Earn 2 extra points each day.' },
    industry: {
      name: 'Industrial district',
      cost: 35,
      days: 8,
      description: 'Halve future build times here and add a tank group.',
    },
    rail: {
      name: 'Railway',
      cost: 20,
      days: 6,
      description: 'Cut travel to one day on each link touching this country.',
    },
    airport: {
      name: 'Airport',
      cost: 55,
      days: 9,
      description: 'Add a jet that can fly directly to any of your countries.',
    },
    harbor: {
      name: 'Harbor',
      cost: 40,
      days: 7,
      description: 'On a sea route, add a ship and reach one extra sea crossing from here.',
    },
    university: {
      name: 'University',
      cost: 50,
      days: 10,
      description: 'Earn 1 extra point daily and 5 for each newly claimed country.',
    },
  };
  const PACTS = {
    trade: {
      name: 'Trade',
      cost: 15,
      description: 'Earn 1 extra point each day. This does not prevent challenges.',
    },
    peace: {
      name: 'Non-aggression',
      cost: 20,
      description: 'Neither side can challenge the other until the pact ends.',
    },
    alliance: {
      name: 'Alliance',
      cost: 40,
      description: 'Prevent challenges and earn 2 extra points each day.',
    },
  };
  const personalities = ['Ambitious', 'Cooperative', 'Isolationist'];
  const intervals = { Ambitious: 8, Cooperative: 12, Isolationist: 16 };
  const colors = [
    '#f3bf65',
    '#e17976',
    '#78bf9d',
    '#a791d8',
    '#6ea6dc',
    '#df94bd',
    '#a5c36c',
    '#53bfc7',
    '#de915a',
  ];
  const regions = [
    'USA CAN MEX CUB',
    'BRA ARG CHL COL',
    'FRA DEU GBR ESP',
    'EGY MAR DZA ETH',
    'ZAF KEN NGA COD',
    'IND PAK IRN TUR',
    'CHN JPN KOR MNG',
    'AUS IDN NZL PHL',
  ];
  const isId = (id) => Number.isInteger(id) && id >= 0 && id < nations.length;
  const natural = (n) => Number.isSafeInteger(n) && n >= 0;
  const colorOK = (value) => typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value);
  const textOK = (value) => typeof value === 'string' && value.length <= 60 && !/[<>\x00-\x1f\x7f]/.test(value);
  const clean = (value) => value?.trim().replace(/\s+/g, ' ');
  const ok = () => ({ ok: true, reason: '' });
  const fail = (reason) => ({ ok: false, reason });
  const total = (s, owner = 0) => s.owners.reduce((n, v) => n + (v === owner), 0);
  const name = (s, id) => s.countries[id].name || nations[id].name;
  function capital(s, id) {
    const c = s.countries[id],
      base = capitals.get(id);
    return { name: c.capital || base.name, x: c.site?.x ?? base.x, y: c.site?.y ?? base.y };
  }
  function story(s, text, country) {
    s.news.unshift({ day: s.day, text, country });
    if (s.news.length > 100) s.news.pop();
  }
  function medal(s, label) {
    if (!s.medals.includes(label)) s.medals.push(label);
  }
  function randomItem(s, list) {
    s.seed = (Math.imul(1664525, s.seed) + 1013904223) >>> 0;
    return list[Math.floor((s.seed / 4294967296) * list.length)];
  }
  function group(s, owner, country, type) {
    const u = { id: s.nextUnit++, owner, type, country, move: null };
    s.units.push(u);
    return u;
  }
  function create(home = board.CAPITAL_ID, seed = 42) {
    if (!isId(home)) throw RangeError('Choose a playable country.');
    const s = {
      version: 1,
      day: 1,
      seed: seed >>> 0,
      home,
      points: 60,
      owners: nations.map(() => -1),
      countries: nations.map(() => ({
        name: '',
        capital: '',
        site: null,
        built: [],
        queue: null,
        protectedUntil: 0,
      })),
      factions: [],
      units: [],
      nextUnit: 1,
      pacts: {},
      warnings: [],
      news: [],
      medals: [],
      rounds: [],
      victory: false,
      winner: null,
      operations: 0,
    };
    function addSide(id, personality) {
      const index = s.factions.length;
      s.owners[id] = index;
      s.factions.push({ id: index, home: id, name: nations[id].name, color: colors[index], personality });
      group(s, index, id, index % 2 ? 'tank' : 'infantry');
    }
    addSide(home, 'Player');
    group(s, 0, home, 'tank');
    group(s, 0, home, 'infantry');
    regions.forEach((codes, i) => {
      const choices = codes
        .split(' ')
        .map((code) => nations.find((n) => n.code === code).id)
        .filter((id) => id !== home);
      const distant = choices.filter((id) => !nations[home].neighbors.includes(id));
      addSide(randomItem(s, distant.length ? distant : choices), personalities[i % 3]);
    });
    story(s, capital(s, home).name + ' is your capital. Build a city or select a neighboring country.', home);
    return s;
  }
  function setFlag(s, title, color) {
    if (!textOK(title) || !clean(title) || !colorOK(color)) return fail('Choose a name and a flag color.');
    s.factions[0].name = clean(title);
    s.factions[0].color = color;
    return ok();
  }
  function rename(s, id, title = '', city = '') {
    if (!isId(id) || s.owners[id] !== 0) return fail('Choose one of your countries.');
    if (!textOK(title) || !textOK(city)) return fail('Use up to 60 characters for each name.');
    s.countries[id].name = clean(title);
    s.countries[id].capital = clean(city);
    return ok();
  }
  function relocate(s, id, x, y) {
    if (!isId(id) || s.owners[id] !== 0) return fail('Choose one of your countries.');
    if (x == null && y == null) s.countries[id].site = null;
    else if (capitals.containsPoint(id, x, y)) s.countries[id].site = { x, y };
    else return fail('Choose a spot on land in this country.');
    return ok();
  }

  // Pacts belong to an independent country or to the whole rival faction.
  // A faction can lose its founding country without losing the agreement.
  const pactId = (s, id) => (s.owners[id] > 0 ? s.factions[s.owners[id]].home : id);
  function relation(s, id) {
    if (!isId(id) || s.owners[id] === 0) return null;
    const key = pactId(s, id);
    return s.pacts[key] ?? null;
  }
  const peaceful = (s, owner) => ['peace', 'alliance'].includes(s.pacts[s.factions[owner].home]);
  function canAgree(s, id, key) {
    if (!isId(id) || s.owners[id] === 0) return fail('Choose another nation.');
    if (!Object.hasOwn(PACTS, key)) return fail('Choose an agreement.');
    if (relation(s, id) === key) return fail('This agreement is active.');
    if (s.points < PACTS[key].cost) return fail('Need ' + (PACTS[key].cost - s.points) + ' more points.');
    return ok();
  }
  function agree(s, id, key) {
    const check = canAgree(s, id, key);
    if (!check.ok) return check;
    s.points -= PACTS[key].cost;
    s.pacts[pactId(s, id)] = key;
    const owner = s.owners[id];
    if (key !== 'trade') s.warnings = s.warnings.filter((w) => w.owner !== owner);
    story(s, PACTS[key].name + ' agreement signed with ' + (s.factions[owner]?.name || name(s, id)) + '.', id);
    medal(s, 'Diplomat');
    return ok();
  }
  function cancelPact(s, id) {
    if (!relation(s, id)) return fail('There is no agreement here.');
    delete s.pacts[pactId(s, id)];
    story(s, 'The agreement with ' + name(s, id) + ' has ended.', id);
    return ok();
  }

  function countBuilt(s, key) {
    return s.countries.reduce((n, c, i) => n + (s.owners[i] === 0 && c.built.includes(key)), 0);
  }
  function income(s) {
    const treaties = Object.values(s.pacts).reduce(
      (sum, key) => sum + (key === 'trade' ? 1 : key === 'alliance' ? 2 : 0),
      0,
    );
    return 2 + Math.floor(total(s) / 5) + 2 * countBuilt(s, 'city') + countBuilt(s, 'university') + treaties;
  }
  function canBuild(s, id, key) {
    if (!isId(id) || s.owners[id] !== 0) return fail('Choose one of your countries.');
    if (!Object.hasOwn(BUILDINGS, key)) return fail('Choose a project.');
    const c = s.countries[id],
      item = BUILDINGS[key];
    if (c.built.includes(key)) return fail('Already built.');
    if (c.queue) return fail('Another project is underway.');
    if (key === 'harbor' && !nations[id].seaNeighbors.length) return fail('Needs a marked sea route.');
    if (item.cost > s.points) return fail('Need ' + (item.cost - s.points) + ' more points.');
    return { ...ok(), days: c.built.includes('industry') ? Math.ceil(item.days / 2) : item.days };
  }
  function build(s, id, key) {
    const check = canBuild(s, id, key);
    if (!check.ok) return check;
    s.countries[id].queue = { key, days: check.days };
    s.points -= BUILDINGS[key].cost;
    return ok();
  }
  function cancelBuild(s, id) {
    if (!isId(id) || s.owners[id] !== 0 || !s.countries[id].queue) return fail('No project to cancel.');
    s.points += BUILDINGS[s.countries[id].queue.key].cost;
    s.countries[id].queue = null;
    return ok();
  }
  function construction(s) {
    s.countries.forEach((c, i) => {
      if (!c.queue || --c.queue.days > 0) return;
      const key = c.queue.key;
      c.built.push(key);
      c.queue = null;
      const unit = { industry: 'tank', airport: 'jet', harbor: 'ship' }[key];
      if (unit) group(s, 0, i, unit);
      medal(s, 'Builder');
      if (c.built.length === Object.keys(BUILDINGS).length) medal(s, 'Metropolis');
      story(s, BUILDINGS[key].name + ' complete in ' + name(s, i) + '.', i);
    });
  }
  function links(s, id) {
    const n = nations[id];
    if (!s.countries[id].built.includes('harbor')) return n.neighbors;
    const extra = n.seaNeighbors.flatMap((i) => nations[i].seaNeighbors);
    return [...new Set([...n.neighbors, ...extra])].filter((i) => i !== id);
  }
  function waterLink(a, b) {
    return nations[a].seaNeighbors.includes(b) || !nations[a].neighbors.includes(b);
  }
  function daysBetween(s, a, b) {
    return [a, b].some((i) => s.countries[i].built.includes('rail')) ? 1 : 2;
  }
  function depart(u, from, to, start, days) {
    u.country = from;
    u.move = { from, to, start, end: start + days };
  }
  function arrive(s) {
    for (const u of s.units) {
      if (!u.move || u.move.end > s.day) continue;
      u.country = u.move.to;
      u.move = null;
      if (u.route?.length) {
        const next = u.route.shift();
        depart(u, u.country, next, s.day, daysBetween(s, u.country, next));
      }
    }
    s.units = s.units.filter((u) => !u.transit || u.move);
  }
  function pathsFrom(s, u) {
    const paths = new Map();
    if (!u || u.owner || u.move) return paths;
    if (u.type === 'jet') {
      s.owners.forEach((owner, i) => {
        if (owner === 0 && i !== u.country) paths.set(i, [i]);
      });
      return paths;
    }
    paths.set(u.country, []);
    for (const [from, path] of paths) {
      // Once opened, a harbor route between holdings works in both directions.
      const connections = new Set(links(s, from));
      for (const via of nations[from].seaNeighbors) {
        for (const to of nations[via].seaNeighbors) {
          if (s.countries[to].built.includes('harbor')) connections.add(to);
        }
      }
      for (const to of connections) {
        if (s.owners[to] !== 0 || paths.has(to)) continue;
        if (u.type === 'ship' && !waterLink(from, to)) continue;
        paths.set(to, [...path, to]);
      }
    }
    paths.delete(u.country);
    return paths;
  }
  const destinations = (s, unitId) =>
    Array.from(
      pathsFrom(
        s,
        s.units.find((u) => u.id === unitId),
      ).keys(),
    );
  function move(s, unitId, to) {
    const u = s.units.find((u) => u.id === unitId);
    const path = pathsFrom(s, u).get(to);
    if (!path) return fail('Choose a reachable holding and an available group.');
    const next = path.shift();
    u.route = path;
    depart(u, u.country, next, s.day, u.type === 'jet' ? 1 : daysBetween(s, u.country, next));
    return ok();
  }

  // The plan forms a connected tree, so a route can branch while remaining
  // anchored to the player's territory. It may not jump to a second frontier.
  function frontier(s, route = []) {
    if (route.length >= 3) return [];
    const sources = route.length ? route : nations.filter((n) => s.owners[n.id] === 0).map((n) => n.id);
    return [...new Set(sources.filter(isId).flatMap((id) => links(s, id)))].filter(
      (id) => s.owners[id] !== 0 && !route.includes(id) && !relation(s, id),
    );
  }
  function preview(s, route) {
    const error = (message) => ({ ...fail(message), from: null, paths: [], units: [] });
    if (!Array.isArray(route) || !route.length || route.length > 3)
      return error('Pick one to three connected countries.');
    const paths = [],
      units = [],
      sources = [];
    for (const to of route) {
      if (!isId(to) || s.owners[to] === 0 || sources.includes(to)) return error('Choose a new country.');
      if (relation(s, to)) return error('End the agreement with ' + name(s, to) + ' first.');
      const from = sources.length
        ? sources.find((i) => links(s, i).includes(to))
        : nations.find((n) => s.owners[n.id] === 0 && links(s, n.id).includes(to))?.id;
      if (from === undefined)
        return error('Select a country connected to ' + (sources.length ? 'this route.' : 'your territory.'));
      const available = s.units.filter(
        (u) =>
          !u.owner &&
          !u.move &&
          u.country === from &&
          !units.includes(u.id) &&
          !s.warnings.some((w) => w.target === from) &&
          (u.type !== 'ship' || waterLink(from, to)),
      );
      const unit = available.find((u) => u.type === 'ship') || available[0];
      if (unit) units.push(unit.id);
      paths.push([from, to]);
      sources.push(to);
    }
    return { ...ok(), from: paths[0][0], paths, units };
  }
  function checkGoal(s, owner, id) {
    const count = total(s, owner);
    if (count >= GOAL && s.winner === null) {
      s.winner = owner;
      story(s, s.factions[owner].name + ' reached ' + GOAL + ' countries first! The world keeps moving.', id);
      if (!owner) medal(s, 'First to 25');
    }
    if (owner) return;
    if (count >= GOAL && !s.victory) {
      s.victory = true;
      medal(s, 'World power');
      story(s, 'Victory! You hold ' + GOAL + ' countries. Keep exploring to unite the world.', id);
    }
    if (count === nations.length) {
      medal(s, 'United world');
      story(s, 'Every country on Earth is now part of your empire!', id);
    }
  }
  function changeOwner(s, id, owner) {
    const previous = s.owners[id];
    if (previous === -1) delete s.pacts[id];
    if (s.countries[id].queue) cancelBuild(s, id);
    s.owners[id] = owner;
    s.countries[id].protectedUntil = s.day + 15;
    // A lost province can interrupt a journey. Return the group to the
    // remaining faction rather than leaving it stranded or duplicating it.
    const refuge = s.owners.indexOf(previous);
    if (previous > 0 && refuge < 0) {
      delete s.pacts[s.factions[previous].home];
      s.warnings = s.warnings.filter((w) => w.owner !== previous);
    }
    s.units = s.units.filter((u) => {
      if (u.owner !== previous || !(u.country === id || u.move?.to === id || u.route?.includes(id)))
        return true;
      if (refuge < 0 || u.transit) return false;
      u.country = previous === 0 ? s.home : refuge;
      u.route = [];
      u.move = null;
      return true;
    });
    checkGoal(s, owner, id);
  }
  function launch(s, route, roundId) {
    if (
      (!natural(roundId) && !(typeof roundId === 'string' && roundId.length > 0 && roundId.length < 128)) ||
      s.rounds.includes(String(roundId))
    )
      return fail('This problem cannot authorize another operation.');
    const plan = preview(s, route);
    if (!plan.ok) return plan;
    s.rounds.push(String(roundId));
    s.operations++;
    const bonus = countBuilt(s, 'university') * 5 * route.length;
    s.points += bonus;
    const times = new Map([[plan.from, s.day]]);
    for (const [from, to] of plan.paths) {
      changeOwner(s, to, 0);
      let u = s.units.find((item) => item.country === from && plan.units.includes(item.id) && !item.move);
      if (!u) {
        // A temporary moving marker represents the rest of a connected
        // operation without issuing a new permanent group on every capture.
        u = group(s, 0, from, waterLink(from, to) ? 'ship' : 'infantry');
        u.transit = true;
      }
      depart(u, from, to, times.get(from), daysBetween(s, from, to));
      times.set(to, u.move.end);
    }
    medal(s, 'First expansion');
    if (route.length === 3) medal(s, 'Three flags');
    story(
      s,
      route.map((id) => name(s, id)).join(' · ') +
        ' joined your empire.' +
        (bonus ? ' University bonus +' + bonus + '.' : ''),
      route.at(-1),
    );
    return plan;
  }

  function canReach(s, owner, id) {
    return nations[id].neighbors.some((i) => s.owners[i] === owner);
  }
  function guarded(s, id) {
    return s.units.some((u) => u.owner === 0 && !u.move && u.country === id);
  }
  function settle(s) {
    const outstanding = [];
    for (const w of s.warnings) {
      const { owner, target, due } = w;
      if (s.owners[target] !== 0 || peaceful(s, owner) || !canReach(s, owner, target)) continue;
      if (s.day < due) {
        outstanding.push(w);
        continue;
      }
      if (guarded(s, target)) {
        s.countries[target].protectedUntil = s.day + 15;
        story(s, 'Your group kept ' + name(s, target) + ' safe.', target);
        medal(s, 'Peacekeeper');
      } else {
        changeOwner(s, target, owner);
        story(s, s.factions[owner].name + ' took over ' + name(s, target) + '. You can reclaim it.', target);
      }
    }
    s.warnings = outstanding;
  }
  function rivalTurn(s, f) {
    const i = f.id;
    if ((s.day + i) % intervals[f.personality] !== 0) return;
    const adjacent = new Map();
    s.owners.forEach((owner, from) => {
      if (owner !== i) return;
      for (const id of nations[from].neighbors) {
        if (s.owners[id] === i || s.countries[id].protectedUntil > s.day) continue;
        if (s.owners[id] === -1 && relation(s, id) && relation(s, id) !== 'trade') continue;
        if (s.owners[id] > 0 && (s.factions[s.owners[id]].home === id || peaceful(s, s.owners[id]))) continue;
        adjacent.set(id, from);
      }
    });
    const candidates = [...adjacent.keys()];
    const neutral = candidates.filter((id) => s.owners[id] === -1);
    const rival = candidates.filter((id) => s.owners[id] > 0);
    const player = candidates.filter((id) => s.owners[id] === 0 && id !== s.home);
    if (
      player.length &&
      s.day > 15 &&
      !s.warnings.length &&
      !peaceful(s, i) &&
      (f.personality === 'Ambitious' || (!neutral.length && f.personality === 'Cooperative'))
    ) {
      const target = randomItem(s, player);
      s.warnings.push({ owner: i, target, due: s.day + 10 });
      story(
        s,
        f.name + ' challenges ' + name(s, target) + '! Send a group or sign a peace agreement within 10 days.',
        target,
      );
      return;
    }
    const choices = neutral.length ? neutral : f.personality === 'Ambitious' ? rival : [];
    if (!choices.length) return;
    const id = randomItem(s, choices),
      from = adjacent.get(id);
    changeOwner(s, id, i);
    const u = s.units.find((unit) => unit.owner === i && !unit.move);
    if (u) depart(u, from, id, s.day, 2);
    story(s, f.name + ' expanded into ' + name(s, id) + '.', id);
  }
  function tick(s, days = 1) {
    if (!natural(days) || days > 10000) return fail('Choose a valid number of days.');
    for (let i = 0; i < days; i++) {
      s.day++;
      s.points += income(s);
      construction(s);
      arrive(s);
      settle(s);
      for (const faction of s.factions.slice(1)) rivalTurn(s, faction);
    }
    return ok();
  }

  // Validate portable saves before passing their values to the map or clock.
  function valid(s) {
    const array = Array.isArray;
    const side = (i) => natural(i) && i < colors.length;
    const unique = (arr) => new Set(arr).size === arr.length;
    const building = (key) => typeof key === 'string' && Object.hasOwn(BUILDINGS, key);
    if (
      !s ||
      s.version !== 1 ||
      !isId(s.home) ||
      !natural(s.day) ||
      s.day < 1 ||
      !natural(s.seed) ||
      !natural(s.points) ||
      !natural(s.nextUnit) ||
      !array(s.owners) ||
      s.owners.length !== nations.length ||
      s.owners[s.home] !== 0 ||
      !s.owners.every((owner) => owner === -1 || side(owner)) ||
      !array(s.factions) ||
      s.factions.length !== colors.length ||
      s.factions[0]?.home !== s.home ||
      !s.factions.every(
        (f, id) =>
          f &&
          f.id === id &&
          isId(f.home) &&
          colorOK(f.color) &&
          textOK(f.name) &&
          (id ? personalities.includes(f.personality) : f.personality === 'Player'),
      ) ||
      !unique(s.factions.map((f) => f.home))
    )
      return false;
    if (
      !array(s.countries) ||
      s.countries.length !== nations.length ||
      !s.countries.every(
        (c, i) =>
          c &&
          textOK(c.name) &&
          textOK(c.capital) &&
          natural(c.protectedUntil) &&
          (c.site === null || (c.site && capitals.containsPoint(i, c.site.x, c.site.y))) &&
          array(c.built) &&
          c.built.every(building) &&
          unique(c.built) &&
          (c.queue === null ||
            (c.queue &&
              s.owners[i] === 0 &&
              building(c.queue.key) &&
              !c.built.includes(c.queue.key) &&
              natural(c.queue.days) &&
              c.queue.days > 0 &&
              c.queue.days <= BUILDINGS[c.queue.key].days)),
      )
    )
      return false;
    if (
      !array(s.units) ||
      !s.units.every(
        (u) =>
          u &&
          natural(u.id) &&
          u.id < s.nextUnit &&
          side(u.owner) &&
          ['infantry', 'tank', 'jet', 'ship'].includes(u.type) &&
          isId(u.country) &&
          s.owners[u.country] === u.owner &&
          (u.route == null ||
            (array(u.route) && u.route.every((id) => isId(id) && s.owners[id] === u.owner))) &&
          (u.move === null ||
            (u.move &&
              u.move.from === u.country &&
              isId(u.move.to) &&
              s.owners[u.move.to] === u.owner &&
              natural(u.move.start) &&
              natural(u.move.end) &&
              u.move.start < u.move.end &&
              u.move.end > s.day)),
      ) ||
      !unique(s.units.map((u) => u.id))
    )
      return false;
    return !!(
      s.pacts &&
      typeof s.pacts === 'object' &&
      !array(s.pacts) &&
      Object.entries(s.pacts).every(
        ([k, key]) => isId(+k) && k === String(+k) && typeof key === 'string' && Object.hasOwn(PACTS, key),
      ) &&
      array(s.warnings) &&
      s.warnings.every(
        (w) =>
          w &&
          side(w.owner) &&
          w.owner > 0 &&
          isId(w.target) &&
          w.target !== s.home &&
          s.owners[w.target] === 0 &&
          natural(w.due) &&
          w.due > s.day,
      ) &&
      array(s.news) &&
      s.news.every(
        (n) => n && natural(n.day) && typeof n.text === 'string' && n.text.length < 500 && isId(n.country),
      ) &&
      array(s.medals) &&
      s.medals.every(textOK) &&
      array(s.rounds) &&
      s.rounds.every((id) => typeof id === 'string') &&
      unique(s.rounds) &&
      s.operations === s.rounds.length &&
      (s.winner === null || side(s.winner)) &&
      typeof s.victory === 'boolean'
    );
  }
  const api = Object.freeze({
    GOAL,
    BUILDINGS,
    PACTS,
    create,
    valid,
    tick,
    total,
    income,
    name,
    capital,
    frontier,
    preview,
    launch,
    canBuild,
    build,
    cancelBuild,
    destinations,
    move,
    relation,
    canAgree,
    agree,
    cancelPact,
    rename,
    relocate,
    setFlag,
  });
  root.AtlasStrategy = api;
  if (node) module.exports = api;
})(globalThis);
