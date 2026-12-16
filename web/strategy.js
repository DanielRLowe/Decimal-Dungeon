/* Atlas Command. The strategy engine owns the world and its two economies.
   The UI owns play time, learning sessions and persistence. */
(function (root, forBoard) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const api = forBoard(
    node ? require('./campaign-data.js') : root.DungeonCampaign,
    node ? require('./capitals.js') : root.DungeonCapitals,
    node ? require('./country-profiles.js') : root.DungeonCountryProfiles,
    node ? require('./atlas-guard.js') : root.AtlasGuard,
    node ? require('./atlas-citizens.js') : root.AtlasCitizens,
  );
  root.AtlasStrategy = api;
  if (node) module.exports = api;
})(globalThis, function forBoard(board, capitals, profiles, makeGuard, makeCitizens) {
  'use strict';
  // Bind a simulation to one immutable map, so a backup can be checked against
  // its own borders without affecting the running game.
  const nations = board.NATIONS,
    GOAL = 25;
  const BUILDINGS = {
    city: {
      name: 'City expansion',
      cost: 25,
      materials: 20,
      days: 5,
      description: 'Earn 2 extra points each day.',
    },
    industry: {
      name: 'Industrial district',
      cost: 35,
      materials: 35,
      days: 8,
      description: 'Halve future build times here, earn 1 influence daily and add a tank group.',
    },
    rail: {
      name: 'Railway',
      cost: 20,
      materials: 20,
      days: 6,
      description: 'Cut travel to one day on each link touching this country.',
    },
    airport: {
      name: 'Airport',
      cost: 55,
      materials: 45,
      days: 9,
      description: 'Add a jet that can fly directly to any of your countries.',
    },
    harbor: {
      name: 'Harbor',
      cost: 40,
      materials: 30,
      days: 7,
      description: 'Add a ship and open new crossings from this coast.',
    },
    university: {
      name: 'University',
      cost: 50,
      materials: 30,
      days: 10,
      description: 'Earn 1 extra point daily and 5 per new country. Store 5 more influence.',
    },
  };
  // Atlas paths use a 360° longitude span and latitudes from 85° to -67°.
  // Integrate on the sphere so a custom region near a pole has fewer sites
  // than an equally wide region at the equator. Holes have opposite winding.
  function mappedArea(path) {
    const radians = Math.PI / 180;
    let sum = 0;
    for (const part of path.split('M').slice(1)) {
      const ring = part
        .slice(0, -1)
        .split(' ')
        .map((pair) => {
          const [x, y] = pair.split(',').map(Number);
          return [(x * 2 * Math.PI) / board.WIDTH, Math.sin((85 - (y * 152) / board.HEIGHT) * radians)];
        });
      let previous = ring.at(-1);
      for (const point of ring) {
        const delta = point[0] - previous[0];
        const width = delta - Math.round(delta / (2 * Math.PI)) * 2 * Math.PI;
        sum += width * (previous[1] + point[1]);
        previous = point;
      }
    }
    return (Math.abs(sum) * 6371 ** 2) / 2;
  }
  const divided = new Set(nations.filter((n) => n.custom && n.parent != null).map((n) => n.parent));
  const limits = nations.map((n) => {
    const area =
      (!n.custom && !n.redrawn && !divided.has(n.id) && profiles?.get(n.code)?.area?.value) || mappedArea(n.path);
    const slots = 2 + [10000, 100000, 300000, 500000].filter((threshold) => area >= threshold).length;
    return { slots, capacity: 40 + slots * 10, recovery: 5 };
  });
  // The original sea links connect islands and continents for everyone.
  // Give the other coasts optional crossings only after a harbor opens.
  // These game routes must never count toward borders or encirclement.
  const crossings = `
    IRL-FRA BEL-GBR NLD-GBR DNK-NOR DEU-SWE POL-SWE LTU-SWE LVA-SWE RUS-SWE EST-FIN
    PRT-MAR ESP-DZA TUN-ITA MCO-ITA LBY-MLT SVN-MNE HRV-ITA BIH-ITA ALB-ITA
    ISR-CYP EGY-CYP PSE-CYP SYR-CYP TUR-CYP TUR-UKR ROU-TUR BGR-GEO
    JOR-EGY SDN-SAU ERI-YEM DJI-YEM SOM-YEM OMN-IRN OMN-PAK ARE-IRN IRQ-BHR KWT-IRN
    MRT-CPV GMB-GNB GIN-CPV SLE-CIV LBR-GHA TGO-NGA BEN-GHA CMR-STP GNQ-NGA
    COG-STP COD-GAB AGO-GAB NAM-COG ZAF-MDG KEN-SYC
    BGD-LKA MMR-LKA THA-VNM KHM-MYS BRN-PHL TLS-AUS PRK-JPN
    BLZ-HND GTM-CUB SLV-NIC CRI-ECU PAN-ECU COL-JAM GUY-TTO SUR-TTO PER-PAN CHL-ECU ARG-ZAF URY-ZAF
  `
    .trim()
    .split(/\s+/);
  const byCode = new Map(nations.map((n) => [n.code, n]));
  const extras = nations.map(() => []);
  function crossing(a, b) {
    if (!a || !b || a.id === b.id || a.neighbors.includes(b.id)) return;
    extras[a.id].push(b.id);
    extras[b.id].push(a.id);
  }
  for (const pair of crossings) {
    const [a, b] = pair.split('-');
    crossing(byCode.get(a), byCode.get(b));
  }
  const hasPort = (n) => n.seaNeighbors.length || extras[n.id].length;
  for (const n of nations) {
    if (!n.custom || !n.coastal || hasPort(n)) continue;
    // A split that still touches its parent by land may have no marked
    // sea link. Prefer one of its parent's crossings, then a nearby coast.
    const parent = nations[n.parent];
    if (parent && !hasPort(parent)) continue;
    const inherited = parent ? [...parent.seaNeighbors, ...extras[parent.id]] : [];
    const distance = (other) => {
      const dx = Math.abs(n.x - other.x);
      return Math.hypot(Math.min(dx, board.WIDTH - dx), n.y - other.y);
    };
    const candidates = nations.filter((m) => !m.custom && hasPort(m) && !n.neighbors.includes(m.id));
    candidates.sort(
      (a, b) =>
        Number(inherited.includes(b.id)) - Number(inherited.includes(a.id)) || distance(a) - distance(b),
    );
    crossing(n, candidates[0]);
  }
  extras.forEach(Object.freeze);
  const routes = nations.map((n) => Object.freeze([...n.seaNeighbors, ...extras[n.id]]));
  const noRoutes = Object.freeze([]);
  const harborRoutes = (id) => (isId(id) ? routes[id] : noRoutes);
  const harborExtras = (id) => (isId(id) ? extras[id] : noRoutes);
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
  const POLICIES = {
    growth: {
      name: 'Growth',
      description: 'Earn 1 extra influence per day, plus 1 more for every 10 countries you hold.',
    },
    industry: {
      name: 'Industry',
      description: 'Earn 2 extra points per day. New projects take 25% fewer days, rounded up.',
    },
    diplomacy: {
      name: 'Diplomacy',
      description: 'Each of your first four agreements adds 1 point and 1 influence per day.',
    },
  };
  // A circular set of abstract game bonuses. Every piece has one favorable
  // and one unfavorable matchup, regardless of its price.
  const TROOPS = {
    infantry: { name: 'Infantry', cost: 18, beats: 'jet', requires: null },
    tank: { name: 'Tank group', cost: 28, beats: 'infantry', requires: 'industry' },
    jet: { name: 'Jet', cost: 36, beats: 'ship', requires: 'airport' },
    ship: { name: 'Ship', cost: 30, beats: 'tank', requires: 'harbor' },
  };
  const types = Object.keys(TROOPS);
  const COUNTERS = Object.fromEntries(types.map((type) => [TROOPS[type].beats, type]));
  const START_INFLUENCE = 50;
  const POLICY_DAYS = 10;
  const ENCLOSURE_DAYS = 10;
  const CHALLENGE_DAYS = 10;
  const NORMAL = 2;
  // Expansion and recruitment have separate clocks. A stalled rival can
  // still fill its ranks, up to one reserve plus its territory allowance.
  const DIFFICULTIES = [
    {
      name: 'Relaxed',
      description: 'Rivals recruit every 14 days, aiming for one group per 5 countries. Challenges are rare.',
      interval: 1.8,
      groupsPerCountry: 1 / 5,
      recruitDays: 14,
      challengeGap: 14,
    },
    {
      name: 'Easy',
      description:
        'Rivals take longer between turns and recruit every 10 days, aiming for one group per 3 countries.',
      interval: 1.35,
      groupsPerCountry: 1 / 3,
      recruitDays: 10,
      challengeGap: 7,
    },
    {
      name: 'Normal',
      description: 'Rivals recruit every 6 days, aiming for three groups per 4 countries.',
      interval: 1,
      groupsPerCountry: 3 / 4,
      recruitDays: 6,
      challengeGap: 3,
    },
    {
      name: 'Hard',
      description: 'Faster rivals reinforce borders every 4 days, aiming for one group per country.',
      interval: 0.8,
      groupsPerCountry: 1,
      recruitDays: 4,
      challengeGap: 2,
    },
    {
      name: 'Expert',
      description: 'Rivals expand fastest and reinforce every 2 days, aiming for two groups per country.',
      interval: 0.6,
      groupsPerCountry: 2,
      recruitDays: 2,
      challengeGap: 1,
    },
  ];
  const personalities = ['Ambitious', 'Cooperative', 'Isolationist'];
  const intervals = { Ambitious: 6, Cooperative: 9, Isolationist: 12 };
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
  const validDifficulty = (level) => natural(level) && level < DIFFICULTIES.length;
  const colorOK = (value) => typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value);
  const textOK = (value) =>
    typeof value === 'string' && value.length <= 60 && !/[<>\x00-\x1f\x7f]/.test(value);
  const clean = (value) => value?.trim().replace(/\s+/g, ' ');
  const ok = () => ({ ok: true, reason: '' });
  const fail = (reason) => ({ ok: false, reason });
  const total = (s, owner = 0) => s.owners.reduce((n, v) => n + (v === owner), 0);
  const name = (s, id) => s.countries[id].name || nations[id].name;
  // An earlier save can have a faction still active after losing its home.
  // Only a new capture of a home that the faction currently holds counts.
  function rivalHome(s, id) {
    return isId(id) && s?.owners[id] > 0 && s.factions[s.owners[id]].home === id;
  }
  function surrender(s, id) {
    return rivalHome(s, id) ? total(s, s.owners[id]) - 1 : 0;
  }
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
  function random(s) {
    s.seed = (Math.imul(1664525, s.seed) + 1013904223) >>> 0;
    return s.seed / 4294967296;
  }
  function randomItem(s, list) {
    return list[Math.floor(random(s) * list.length)];
  }
  function group(s, owner, country, type) {
    const u = { id: s.nextUnit++, owner, type, country, move: null };
    s.units.push(u);
    return u;
  }
  const reserveCount = (holdings) => (holdings < 5 ? 0 : 1 + Math.floor(holdings / 10));
  function empire(s) {
    const holdings = total(s);
    const reserves = Math.max(s.reserves ?? 0, reserveCount(holdings));
    const next = reserves ? 10 * reserves : 5;
    return {
      reserves,
      nextReserve: next <= nations.length ? next : null,
      warningLimit: holdings >= 25 ? 3 : holdings >= 10 ? 2 : 1,
    };
  }
  // Keep the highest award even if the empire later shrinks. Old campaigns
  // receive their missing groups at home the first time they are loaded.
  function awardReserves(s, holdings) {
    const earned = reserveCount(holdings);
    if (s.reserves >= earned) return;
    const added = earned - s.reserves;
    for (; s.reserves < earned; s.reserves++) group(s, 0, s.home, 'infantry');
    story(
      s,
      'Your empire grew to ' +
        holdings +
        ' countries. ' +
        added +
        (added === 1 ? ' reserve group is' : ' reserve groups are') +
        ' ready in ' +
        name(s, s.home) +
        '.',
      s.home,
    );
  }
  function normalize(s) {
    if (s?.version === 1 && !Object.hasOwn(s, 'difficulty')) s.difficulty = NORMAL;
    // v2.0 saves used one economy. Do not reset any pre-existing field or
    // accidentally repair a malformed modern backup.
    if (
      s &&
      s.version === 1 &&
      !['influence', 'policy', 'policyUntil', 'trained'].some((k) => Object.hasOwn(s, k))
    ) {
      Object.assign(s, { influence: START_INFLUENCE, policy: 'growth', policyUntil: 1, trained: 0 });
    }
    if (s?.version === 1 && !['squads', 'nextSquad', 'attacks'].some((k) => Object.hasOwn(s, k)))
      Object.assign(s, { squads: [], nextSquad: 1, attacks: [] });
    if (s?.version === 1 && !['enclosures', 'reserves', 'lastChallenge'].some((k) => Object.hasOwn(s, k)))
      Object.assign(s, { enclosures: {}, reserves: 0, lastChallenge: 0 });
    return s;
  }
  function upgrade(s) {
    const legacy = s?.version === 1 && !Object.hasOwn(s, 'influence');
    normalize(s);
    if (legacy && s.influence !== undefined) rewardGoals(s, s.home);
    if (s?.version === 1) {
      citizens.upgrade(s);
      awardReserves(s, total(s));
      // Preserve the original discount if another battle changes a rival's
      // specialty while an older, fixed-outcome order is traveling.
      for (const a of s.attacks) {
        if (!a.battle && s.owners[a.to] > 0) a.quoteCounter ??= matchup(s, a.to).counter;
      }
      // Older campaigns could have jets without airports, even ships
      // inland. Keep their IDs, orders and original quotes intact.
      for (const u of s.units) {
        if (!u.owner || u.transit) continue;
        if (u.move && !canStation(s, u.move.to, u.type)) u.type = 'infantry';
        stationRival(s, u, u.country);
        if (u.move) stationRival(s, u, u.move.to);
      }
      // Existing projects were paid for when started. Keep them, even if
      // there are more buildings than a new campaign could put here.
      s.countries.forEach((c, id) => {
        if (!Object.hasOwn(c, 'materials')) c.materials = limits[id].capacity;
        if (c.queue && !Object.hasOwn(c.queue, 'duration')) c.queue.duration = BUILDINGS[c.queue.key].days;
      });
    }
    return s;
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
      civic: citizens.ledger(),
      countries: nations.map((_, id) => ({
        ...citizens.fresh(),
        name: '',
        capital: '',
        site: null,
        built: [],
        queue: null,
        materials: limits[id].capacity,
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
    normalize(s);
    function addSide(id, personality) {
      const index = s.factions.length;
      s.owners[id] = index;
      const n = nations[id];
      const color = !index && n.custom && colorOK(n.color) ? n.color : colors[index];
      s.factions.push({ id: index, home: id, name: n.name, color, personality });
      if (index) {
        const unit = group(s, index, id, specialty(index, id));
        stationRival(s, unit, id);
      } else group(s, 0, id, 'infantry');
    }
    addSide(home, 'Player');
    group(s, 0, home, 'tank');
    group(s, 0, home, 'infantry');
    // Rotate leaders between styles, so each new campaign can have a different
    // set of fast-growing rivals. Preserve the rotation in the faction record.
    const rotation = s.seed % personalities.length;
    regions.forEach((codes, i) => {
      const choices = codes
        .split(' ')
        .map((code) => nations.find((n) => n.code === code).id)
        .filter((id) => id !== home);
      const distant = choices.filter((id) => !nations[home].neighbors.includes(id));
      addSide(
        randomItem(s, distant.length ? distant : choices),
        personalities[(i + rotation) % personalities.length],
      );
    });
    story(
      s,
      capital(s, home).name + ' is your capital. Select your troops and choose a neighbor to expand.',
      home,
    );
    return s;
  }
  function setDifficulty(s, level) {
    if (!validDifficulty(level)) return fail('Choose a campaign difficulty.');
    s.difficulty = level;
    return ok();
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
  // Count every border and sea connection on this board. An island linked
  // only by sea cannot be enclosed by controlling a single ferry route.
  const hasLandBorder = nations.map((n) => n.neighbors.some((id) => !n.seaNeighbors.includes(id)));
  function enclosure(s, id) {
    if (
      !isId(id) ||
      !hasLandBorder[id] ||
      s.owners[id] === 0 ||
      !nations[id].neighbors.every((neighbor) => s.owners[neighbor] === 0)
    )
      return null;
    const owner = s.owners[id];
    let reason = '';
    const pact = relation(s, id);
    const pending = s.attacks?.some((a) => a?.to === id);
    if (pact) reason = 'An agreement protects this country.';
    else if (pending) reason = 'Troops are already on the way.';
    else if (owner > 0 && s.factions[owner].home === id)
      reason = 'A rival home country must be claimed directly.';
    else if (owner > 0 && s.units.some((u) => u.owner === owner && (u.country === id || u.move?.to === id)))
      reason = 'A rival group is guarding this country.';
    else if (total(s) < 3) reason = 'Hold 3 countries to start peaceful growth.';
    return {
      required: ENCLOSURE_DAYS,
      days: reason ? 0 : (s.enclosures?.[id] ?? 0),
      eligible: !reason,
      reason,
      discount: !pact && !pending,
    };
  }
  function clearInterruptedEnclosures(s) {
    for (const id of Object.keys(s.enclosures ?? {})) {
      if (!enclosure(s, +id)?.eligible) delete s.enclosures[id];
    }
  }
  // Start and end the simulated day enclosed. Starting a new ring through
  // today's arrivals or another country's accession gives no instant day.
  function enclosedAtDawn(s) {
    const held = [];
    if (total(s) >= 3) {
      for (const { id } of nations) if (enclosure(s, id)?.eligible) held.push(id);
    }
    return held;
  }
  function growEnclosures(s, held) {
    clearInterruptedEnclosures(s);
    for (const id of held) {
      const state = enclosure(s, id);
      if (!state?.eligible) continue;
      if (state.days + 1 < ENCLOSURE_DAYS) {
        s.enclosures[id] = state.days + 1;
        continue;
      }
      const bonus = countBuilt(s, 'university') * 5;
      changeOwner(s, id, 0);
      finishExpansion(s, [id], { peaceful: true }, bonus);
    }
  }
  function canAgree(s, id, key) {
    if (!isId(id) || s.owners[id] === 0) return fail('Choose another nation.');
    if (!Object.hasOwn(PACTS, key)) return fail('Choose an agreement.');
    if (s.attacks?.some((a) => pactId(s, a.to) === pactId(s, id)))
      return fail('Wait for your troops to arrive before making an agreement.');
    if (relation(s, id) === key) return fail('This agreement is active.');
    if (s.points < PACTS[key].cost) return fail('Need ' + (PACTS[key].cost - s.points) + ' more points.');
    return ok();
  }
  function agree(s, id, key) {
    const check = canAgree(s, id, key);
    if (!check.ok) return check;
    s.points -= PACTS[key].cost;
    s.pacts[pactId(s, id)] = key;
    clearInterruptedEnclosures(s);
    const owner = s.owners[id];
    if (key !== 'trade') s.warnings = s.warnings.filter((w) => w.owner !== owner);
    story(
      s,
      PACTS[key].name + ' agreement signed with ' + (s.factions[owner]?.name || name(s, id)) + '.',
      id,
    );
    medal(s, 'Diplomat');
    rewardGoals(s, id);
    return ok();
  }
  function cancelPact(s, id) {
    if (!relation(s, id)) return fail('There is no agreement here.');
    delete s.pacts[pactId(s, id)];
    const party = s.factions[s.owners[id]]?.name ?? name(s, id);
    story(s, 'The agreement with ' + party + ' has ended.', id);
    return ok();
  }

  function countBuilt(s, key) {
    return s.countries.reduce((n, c, i) => n + (s.owners[i] === 0 && c.built.includes(key)), 0);
  }
  function setPolicy(s, key) {
    if (typeof key !== 'string' || !Object.hasOwn(POLICIES, key)) return fail('Choose a national policy.');
    if ((s.policy ?? 'growth') === key) return fail('This policy is already active.');
    if (s.day < s.policyUntil) return fail('Choose another policy on day ' + s.policyUntil + '.');
    upgrade(s);
    s.policy = key;
    s.policyUntil = s.day + POLICY_DAYS;
    story(
      s,
      POLICIES[key].name + ' is now your national policy. Review it on day ' + s.policyUntil + '.',
      s.home,
    );
    return ok();
  }
  const pactBonus = (s) => (s.policy === 'diplomacy' ? Math.min(4, Object.keys(s.pacts).length) : 0);
  function income(s, commit = false) {
    const treaties = Object.values(s.pacts).reduce(
      (sum, key) => sum + (key === 'trade' ? 1 : key === 'alliance' ? 2 : 0),
      0,
    );
    return (
      1 +
      citizens.production(s, 'points', commit) +
      treaties +
      (s.policy === 'industry' ? 2 : 0) +
      pactBonus(s) +
      (s.medals.includes(AMBITIONS.university.name) ? 2 : 0)
    );
  }
  function influenceIncome(s, commit = false) {
    const count = total(s);
    const growth = (s.policy ?? 'growth') === 'growth' ? 1 + Math.floor(count / 10) : 0;
    return (
      2 +
      Math.floor(count / 5) +
      citizens.production(s, 'influence', commit) +
      growth +
      pactBonus(s) +
      (s.medals.includes(AMBITIONS.rail.name) ? 1 : 0)
    );
  }
  function influenceCap(s) {
    return 120 + 2 * (total(s) - 1) + 5 * countBuilt(s, 'university');
  }
  function addInfluence(s, n) {
    const before = s.influence;
    s.influence = Math.min(before + n, influenceCap(s));
    return s.influence - before;
  }
  // The target can change as borders shift. Derive it from the live board,
  // including on custom maps. Only the choice and completed medals are saved.
  const AMBITIONS = {
    rail: {
      name: 'Atlas Express',
      target: 3,
      goal: 'Build a railway in each of 3 countries joined by land.',
      prize: 'Passenger train',
      bonus: '+1 influence a day',
    },
    university: {
      name: 'University towns',
      target: 2,
      goal: 'Finish a university in any 2 of your countries.',
      prize: 'Star observatory',
      bonus: '+2 points a day',
    },
  };
  function greatProject(s, key) {
    const project = AMBITIONS[key];
    const sites = new Map();
    for (const { id } of nations) {
      const c = s.countries[id];
      if (s.owners[id] !== 0 || c.rebels) continue;
      const built = c.built.includes(key);
      const info = constructionInfo(s, id);
      const job = info.projects.find((p) => p.key === key);
      if (!built && !job && info.used >= info.slots) continue;
      const check = !job && !built && canBuild(s, id, key);
      const rank = (built ? 10000 : job ? 1000 : check.ok ? 100 - check.days : 10) + Number(id === s.home);
      sites.set(id, { id, built, days: job?.days ?? 0, rank });
    }
    const best = (a, b) => b.rank - a.rank || a.id - b.id;
    let plan;
    let current = 0;
    if (key === 'rail') {
      // A three-station line has a center with two different land neighbors.
      // Rank complete, buildable lines first, then the best partial route.
      let score = -1;
      plan = [];
      for (const site of sites.values()) {
        const ends = nations[site.id].neighbors
          .filter((id) => sites.has(id) && !waterLink(site.id, id))
          .map((id) => sites.get(id))
          .sort(best)
          .slice(0, 2);
        const line = [ends[0], site, ends[1]].filter(Boolean);
        if (site.built) current = Math.max(current, 1 + ends.filter((e) => e.built).length);
        const weight = line.reduce((sum, e) => sum + e.rank, 0) + (line.length === 3 ? 100000 : 0);
        if (score < weight) {
          plan = line;
          score = weight;
        }
      }
    } else {
      plan = [...sites.values()].sort(best).slice(0, 2);
      current = plan.filter((e) => e.built).length;
    }
    const done = s.medals.includes(project.name);
    return {
      ...project,
      key,
      plan,
      done,
      connected: current === project.target,
      current: done ? project.target : current,
      active: s.ambition === key,
      unlocked: Boolean(empire(s).reserves),
    };
  }
  function greatProjects(s) {
    return Object.keys(AMBITIONS).map((key) => greatProject(s, key));
  }
  function awardProject(s) {
    if (!s.ambition) return false;
    const project = greatProject(s, s.ambition);
    if (!project.connected || project.done) return false;
    medal(s, project.name);
    delete s.ambition;
    story(
      s,
      project.name + ' complete! ' + project.prize + ' unlocked. ' + project.bonus + '.',
      project.plan[1].id,
    );
    return true;
  }
  function chooseProject(s, key) {
    if (!Object.hasOwn(AMBITIONS, key)) return fail('Choose a Great Project.');
    const project = greatProject(s, key);
    if (!project.unlocked) return fail('Grow to 5 countries to choose a Great Project.');
    if (project.done) return fail('This medal is already yours.');
    s.ambition = key;
    return { ...ok(), earned: awardProject(s) };
  }

  // Medals persist if a border shifts or an agreement ends. No action can
  // repeatedly claim a reward by crossing the same threshold twice.
  function goals(s) {
    const count = total(s);
    const projects = s.countries.reduce((sum, c, i) => sum + (s.owners[i] === 0 ? c.built.length : 0), 0);
    function goal(name, description, current, target, points, influence) {
      const done = s.medals.includes(name);
      return {
        name,
        description,
        current: done ? target : Math.min(target, current),
        target,
        points,
        influence,
        done,
      };
    }
    return [
      goal('New borders', 'Hold 3 countries', count, 3, 20, 10),
      goal('Building boom', 'Own 3 completed projects', projects, 3, 30, 12),
      goal('New recruits', 'Train 2 groups', s.trained ?? 0, 2, 18, 12),
      goal(
        'Partners',
        'Maintain 2 agreements or unite the world',
        count === nations.length ? 2 : Object.keys(s.pacts).length,
        2,
        24,
        10,
      ),
      goal('Regional power', 'Hold 10 countries', count, 10, 50, 20),
      goal('Flourishing cities', 'Own 5 city expansions', countBuilt(s, 'city'), 5, 60, 30),
      goal('Grand federation', 'Hold 25 countries', count, 25, 100, 40),
      goal('Commonwealth', 'Hold 50 countries', count, 50, 150, 60),
      goal('Century', 'Hold 100 countries', count, 100, 250, 100),
      goal('One world', 'Hold every country', count, nations.length, 400, 120),
    ];
  }
  function rewardGoals(s, id) {
    normalize(s);
    for (const goal of goals(s)) {
      if (goal.done || goal.current < goal.target) continue;
      medal(s, goal.name);
      s.points += goal.points;
      const bonus = addInfluence(s, goal.influence);
      story(
        s,
        goal.name +
          ' achieved! +' +
          goal.points +
          ' points' +
          (bonus ? ' and +' + bonus + ' influence' : '') +
          '.',
        id,
      );
    }
  }
  function canTrain(s, id, type) {
    if (!isId(id) || s.owners[id] !== 0) return fail('Choose one of your countries.');
    if (typeof type !== 'string' || !Object.hasOwn(TROOPS, type)) return fail('Choose a group.');
    const { requires } = TROOPS[type];
    const cost = citizens.price(s, id, TROOPS[type].cost);
    if (requires && !s.countries[id].built.includes(requires))
      return fail('Requires ' + BUILDINGS[requires].name + ' here.');
    if (s.points < cost) return fail('Need ' + (cost - s.points) + ' more points.');
    return ok();
  }
  // Bound a single click even in a very old campaign with a huge treasury.
  const TRAIN_LIMIT = 500;
  function trainingName(s, id) {
    const taken = new Set((s.squads || []).map((g) => squadKey(g.name)));
    const location = Array.from(name(s, id)).slice(0, 20).join('').trim() || 'Group';
    let n = 1;
    while (taken.has(squadKey(location + ' ' + n))) n++;
    return clean(location + ' ' + n);
  }
  function previewTraining(s, id, quantities, squadId = null) {
    if (!isId(id) || s.owners[id] !== 0) return fail('Choose one of your countries.');
    if (!quantities || typeof quantities !== 'object' || Array.isArray(quantities))
      return fail('Choose how many to train.');
    let count = 0,
      cost = 0;
    const items = [];
    for (const [type, amount] of Object.entries(quantities)) {
      if (!Object.hasOwn(TROOPS, type) || !natural(amount)) return fail('Enter whole numbers from zero up.');
      if (!amount) continue;
      count += amount;
      if (count > TRAIN_LIMIT) return fail('Train up to ' + TRAIN_LIMIT + ' units at a time.');
      const check = canTrain(s, id, type);
      if (!check.ok) return check;
      cost += amount * TROOPS[type].cost;
      items.push({ type, amount });
    }
    if (!count) return fail('Choose how many to train.');
    cost = citizens.price(s, id, cost);
    if (cost > s.points) return fail('Need ' + (cost - s.points) + ' more points.');
    if (!natural(s.nextUnit + count) || !natural((s.trained ?? 0) + count))
      return fail('This roster is full.');
    let squadName = '';
    if (squadId === 'new') {
      if (!natural((s.nextSquad ?? 1) + 1)) return fail('This roster is full.');
      squadName = trainingName(s, id);
    } else if (squadId !== null) {
      const squad = s.squads?.find((g) => g.id === squadId);
      if (!squad) return fail('Choose an existing group.');
      squadName = squad.name;
    }
    return { ...ok(), items, count, cost, squadName };
  }
  function trainBatch(s, id, quantities, squadId = null) {
    // Quote the entire order up front. A milestone earned by this batch
    // cannot pay for part of it, and an invalid row never buys another.
    const plan = previewTraining(s, id, quantities, squadId);
    if (!plan.ok) return plan;
    upgrade(s);
    const units = [];
    for (const { type, amount } of plan.items) {
      for (let i = 0; i < amount; i++) units.push(group(s, 0, id, type).id);
    }
    s.points -= plan.cost;
    s.trained += plan.count;
    if (squadId === 'new') {
      squadId = s.nextSquad++;
      s.squads.push({ id: squadId, name: plan.squadName, ids: units.slice() });
    } else if (squadId !== null) {
      s.squads.find((g) => g.id === squadId).ids.push(...units);
    }
    const label = plan.count === 1 ? TROOPS[plan.items[0].type].name : plan.count + ' units';
    story(s, label + ' ready in ' + name(s, id) + (plan.squadName ? ' for ' + plan.squadName : '') + '.', id);
    rewardGoals(s, id);
    return { ...plan, units, squadId };
  }
  function train(s, id, type) {
    if (typeof type !== 'string') return fail('Choose a group.');
    const result = trainBatch(s, id, { [type]: 1 });
    return result.ok ? { ...ok(), unit: result.units[0] } : result;
  }
  // The first active project stays in queue for v1 campaigns. The rest
  // share its clock, in the order they were started.
  function projects(c) {
    if (!c?.queue) return [];
    const first = c.queue;
    return [
      first.duration === undefined ? { ...first, duration: BUILDINGS[first.key].days } : first,
      ...(c.parallel || []),
    ];
  }
  function setProjects(c, active) {
    c.queue = active[0] ?? null;
    if (active.length > 1) c.parallel = active.slice(1);
    else delete c.parallel;
  }
  function constructionInfo(s, id) {
    if (!isId(id)) return null;
    const c = s.countries[id];
    const active = projects(c);
    return {
      ...limits[id],
      recovery: limits[id].recovery * citizens.rate(c),
      available: c.materials ?? limits[id].capacity,
      used: c.built.length + active.length,
      projects: active,
    };
  }
  function canBuild(s, id, key) {
    if (!isId(id) || s.owners[id] !== 0) return fail('Choose one of your countries.');
    if (typeof key !== 'string' || !Object.hasOwn(BUILDINGS, key)) return fail('Choose a project.');
    const c = s.countries[id],
      item = BUILDINGS[key];
    if (c.built.includes(key)) return fail('Already built.');
    const info = constructionInfo(s, id);
    if (info.projects.some((project) => project.key === key)) return fail('Already under construction.');
    if (key === 'harbor' && !harborRoutes(id).length) return fail('Needs a coast with access to the sea.');
    if (info.used >= info.slots) return fail('All building sites here are in use.');
    if (item.cost > s.points) return fail('Need ' + (item.cost - s.points) + ' more points.');
    if (item.materials > info.available)
      return fail('Need ' + (item.materials - info.available) + ' more materials here.');
    const speed = (c.built.includes('industry') ? 0.5 : 1) * (s.policy === 'industry' ? 0.75 : 1);
    return { ...ok(), days: Math.ceil(item.days * speed) };
  }
  function build(s, id, key) {
    const check = canBuild(s, id, key);
    if (!check.ok) return check;
    const c = s.countries[id];
    setProjects(c, [...projects(c), { key, days: check.days, duration: check.days }]);
    c.materials = (c.materials ?? limits[id].capacity) - BUILDINGS[key].materials;
    s.points -= BUILDINGS[key].cost;
    return ok();
  }
  function cancelBuild(s, id, key) {
    if (!isId(id) || s.owners[id] !== 0 || !s.countries[id].queue) return fail('No project to cancel.');
    const c = s.countries[id];
    const active = projects(c);
    const index = key === undefined ? 0 : active.findIndex((project) => project.key === key);
    if (index < 0) return fail('No project to cancel.');
    const [canceled] = active.splice(index, 1);
    const item = BUILDINGS[canceled.key];
    s.points += item.cost;
    const { capacity } = limits[id];
    c.materials = Math.min(capacity, (c.materials ?? capacity) + item.materials);
    setProjects(c, active);
    return ok();
  }
  function construction(s) {
    s.countries.forEach((c, i) => {
      const { capacity, recovery } = limits[i];
      if (c.materials < capacity) citizens.recover(c, recovery, capacity);
      if (!c.queue) return;
      const pending = [];
      for (const project of projects(c)) {
        if (--project.days > 0) {
          pending.push(project);
          continue;
        }
        const key = project.key;
        c.built.push(key);
        const unit = { industry: 'tank', airport: 'jet', harbor: 'ship' }[key];
        if (unit) group(s, 0, i, unit);
        medal(s, 'Builder');
        if (c.built.length === Object.keys(BUILDINGS).length) medal(s, 'Metropolis');
        story(s, BUILDINGS[key].name + ' complete in ' + name(s, i) + '.', i);
        rewardGoals(s, i);
      }
      setProjects(c, pending);
    });
  }
  function links(s, id) {
    const n = nations[id];
    if (!s.countries[id].built.includes('harbor')) return n.neighbors;
    const extra = n.seaNeighbors.flatMap((i) => nations[i].seaNeighbors);
    return [...new Set([...n.neighbors, ...harborExtras(id), ...extra])].filter((i) => i !== id);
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
  function arrive(s, reports, observe) {
    // Resolve home captures first. The order of clicks must not decide
    // whether a second group fights a faction that surrenders today.
    const due = s.attacks.filter((a) => a.due <= s.day);
    due.sort((a, b) => Number(rivalHome(s, b.to)) - Number(rivalHome(s, a.to)));
    for (const a of due) {
      const index = s.attacks.indexOf(a);
      if (index < 0) continue; // Already converted to friendly travel.
      s.attacks.splice(index, 1);
      const bonus = countBuilt(s, 'university') * 5 * (1 + surrender(s, a.to));
      const rival = s.owners[a.to];
      const traveling = new Set(a.ids);
      const participants = playerUnits(s).filter((u) => traveling.has(u.id));
      // A spectator can record the actual lineups without changing the
      // battle report format, rolling again or retaining mutable units.
      const opposition = observe && rival > 0 ? forces(s, rival, a.to, false) : [];
      const start = reports.length;
      const record = (won) =>
        observe?.({
          kind: 'attack',
          country: a.to,
          owner: rival,
          day: s.day,
          participants,
          opposition,
          water: participants.some((u) => waterLink(u.country, a.to)),
          won,
          report: reports[start],
          legacyLoss: a.losses || 0,
        });
      if (rival > 0) {
        // An earlier version promised a fixed outcome for orders already
        // on the road. Honor those orders and roll only for new battles.
        if (a.battle) {
          if (resolveBattle(s, participants, rival, a.to, false, reports)) {
            // Everyone was on the last leg. Survivors stay on friendly ground.
            for (const u of participants) {
              u.move = null;
              u.route = [];
            }
            record(false);
            story(s, 'Turned back at ' + name(s, a.to) + '. The rival kept the country.', a.to);
            continue;
          }
        } else if (a.losses) removeLosses(s, a.to, participants, 1, a.quoteCounter);
      }
      record(true);
      changeOwner(s, a.to, 0);
      finishExpansion(s, [a.to], a, bonus);
    }
    for (const u of s.units) {
      if (!u.move || u.move.end > s.day) continue;
      u.country = u.move.to;
      u.move = null;
      if (u.route?.length) {
        const next = u.route.shift();
        const attack = u.owner === 0 && s.attacks.find((a) => a.to === next);
        depart(u, u.country, next, s.day, attack ? attack.due - s.day : travelDays(s, u, u.country, next));
      }
    }
    s.units = s.units.filter((u) => !u.transit || u.move);
  }
  function travelDays(s, u, from, to) {
    return u.type === 'jet' ? 1 : daysBetween(s, from, to);
  }
  function friendlyLinks(s, from) {
    // Once opened, a harbor route between holdings works in both directions.
    const connections = new Set(links(s, from));
    for (const to of harborExtras(from)) {
      if (s.countries[to].built.includes('harbor')) connections.add(to);
    }
    for (const via of nations[from].seaNeighbors) {
      for (const to of nations[via].seaNeighbors) {
        if (s.countries[to].built.includes('harbor')) connections.add(to);
      }
    }
    return connections;
  }
  function pathsFrom(s, u) {
    const paths = new Map();
    if (!u || u.owner || u.move || u.transit) return paths;
    if (u.type === 'jet') {
      s.owners.forEach((owner, i) => {
        if (owner === 0 && i !== u.country) paths.set(i, [i]);
      });
      return paths;
    }
    // Visit by arrival day. A longer rail route can beat a shorter route
    // without rail. All legs cost one or two days, so use buckets by day.
    const arrivals = [[[u.country, []]]];
    for (let day = 0; day < arrivals.length; day++) {
      for (const [from, path] of arrivals[day] || []) {
        if (paths.has(from)) continue;
        paths.set(from, path);
        for (const to of friendlyLinks(s, from)) {
          if (s.owners[to] !== 0 || paths.has(to)) continue;
          if (u.type === 'ship' && !waterLink(from, to)) continue;
          const due = day + travelDays(s, u, from, to);
          (arrivals[due] ??= []).push([to, [...path, to]]);
        }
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
    depart(u, u.country, next, s.day, travelDays(s, u, u.country, next));
    return ok();
  }

  const playerUnits = (s) => s.units.filter((u) => u.owner === 0 && !u.transit);
  // Only groups that take part face losses. An attack meets the groups in
  // the destination. For a challenge the neighboring rival groups take part,
  // or a single traveling group if the border is currently empty.
  function forces(s, owner, target, defense) {
    const all = s.units.filter((u) => u.owner === owner && !u.transit);
    const local = all.filter((u) => {
      const site = u.move?.to ?? u.country;
      return defense ? nations[target].neighbors.includes(site) : site === target;
    });
    return defense && !local.length ? all.slice(0, 1) : local;
  }
  // An even contest costs both sides. Relative strength bends the loss
  // curve toward zero for the larger side. The ranges include rounding.
  function battleEstimate(ours, theirs, matches = 0, limit = ours, defense = false) {
    const strength = ours + Math.min(ours, matches) * 0.35;
    function band(count, own, other, ceiling) {
      const rate = !other || own >= other * 10 ? 0 : other ** 2 / (own ** 2 + other ** 2);
      const low = Math.min(ceiling, count * rate * 0.7);
      const high = Math.min(ceiling, count * rate * 1.14);
      return { min: Math.floor(low), max: Math.ceil(high), low, high };
    }
    // Influence settles close contests. An overwhelming defending force
    // can turn an incoming order back. A guard still holds a challenge.
    const repel =
      defense || !ours || theirs <= 2 * strength
        ? 0
        : theirs >= 10 * strength
          ? 100
          : Math.min(99, Math.max(1, Math.round(125 * (1 - (2 * strength) / theirs))));
    return {
      ours,
      theirs,
      repel,
      us: band(ours, strength, theirs, Math.min(ours, limit)),
      them: band(theirs, theirs, strength, theirs),
    };
  }
  function estimate(s, participants, rivals, counter, defense = false) {
    const pending = s.attacks.reduce((sum, a) => sum + (a.losses ?? 0), 0);
    const limit = Math.max(0, playerUnits(s).length - pending - 1);
    return battleEstimate(
      participants.length,
      rivals.length,
      participants.filter((u) => u.type === counter).length,
      limit,
      defense,
    );
  }
  function guardsAt(s, target) {
    return playerUnits(s).filter((u) => !u.move && u.country === target);
  }
  function defenseEstimate(s, target, reinforcements = []) {
    const challenge = s.warnings.find((w) => w.target === target);
    if (!challenge || peaceful(s, challenge.owner) || !canReach(s, challenge.owner, target)) return null;
    return estimate(
      s,
      guardsAt(s, target).concat(reinforcements),
      forces(s, challenge.owner, target, true),
      COUNTERS[focusOf(s, challenge.owner).focus],
      true,
    );
  }
  function guardRisk(s, target) {
    return defenseEstimate(s, target)?.us.max ?? 0;
  }
  function removeLosses(s, country, participants, count, counter) {
    if (!count) return;
    // Prefer to keep matching groups, then choose among peers with the
    // campaign's saved random sequence. Roster order never breaks ties.
    const ranked = participants.map((unit) => ({ unit, rank: random(s) + Number(unit.type === counter) }));
    ranked.sort((a, b) => a.rank - b.rank);
    const missing = new Set(ranked.slice(0, count).map((r) => r.unit.id));
    s.units = s.units.filter((u) => !missing.has(u.id));
    if (!counter) return;
    for (const g of s.squads) g.ids = g.ids.filter((id) => !missing.has(id));
    s.squads = s.squads.filter((g) => g.ids.length);
    const first = ranked[0].unit;
    const summary =
      count === 1 ? TROOPS[first.type].name + ' ' + first.id + ' was lost' : count + ' groups were lost';
    story(s, summary + ' in ' + name(s, country) + '.', country);
  }
  function resolveBattle(s, participants, owner, country, defense, reports) {
    const rivals = forces(s, owner, country, defense);
    if (!participants.length || !rivals.length) return;
    const counter = COUNTERS[focusOf(s, owner).focus];
    const { us, them, repel } = estimate(s, participants, rivals, counter, defense);
    // A fractional loss is a probability, even in a one-on-one encounter.
    const roll = ({ low, high }) => (high ? Math.floor(low + (high - low) * random(s) + random(s)) : 0);
    const lost = roll(us),
      enemyLost = roll(them);
    const repelled = repel > 0 && random(s) * 100 < repel;
    reports.push({
      country,
      owner,
      lost,
      enemyLost,
      ours: participants.length,
      theirs: rivals.length,
      ...(repelled ? { repelled: true, from: participants[0].country } : {}),
    });
    removeLosses(s, country, participants, lost, counter);
    removeLosses(s, country, rivals, enemyLost, null);
    story(
      s,
      'Battle in ' +
        name(s, country) +
        ' · You lost ' +
        lost +
        ' of ' +
        participants.length +
        ' · ' +
        s.factions[owner].name +
        ' lost ' +
        enemyLost +
        ' of ' +
        rivals.length +
        '.',
      country,
    );
    return repelled;
  }
  const readyUnits = (s) =>
    playerUnits(s)
      .filter((u) => !u.move)
      .map((u) => u.id);
  function exposedBorder(s, ids) {
    if (!s.warnings.length) return null;
    const departing = new Set(ids);
    const ready = playerUnits(s).filter((u) => !u.move);
    for (const { target } of s.warnings) {
      const guards = ready.filter((u) => u.country === target);
      if (guards.length && guards.every((u) => departing.has(u.id))) return target;
    }
    return null;
  }
  const squadKey = (name) => clean(name).toLowerCase();
  const citizens = makeCitizens({
    nations,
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
  });
  const guard = makeGuard({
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
  });
  function members(ids, roster) {
    return (
      Array.isArray(ids) &&
      ids.length > 0 &&
      new Set(ids).size === ids.length &&
      Array.from(ids).every((id) => roster.has(id))
    );
  }
  function saveSquad(s, title, ids, id = null) {
    if (!textOK(title) || !clean(title)) return fail('Give your group a name of up to 60 characters.');
    if (!members(ids, new Set(playerUnits(s).map((u) => u.id))))
      return fail('Choose troops from your empire.');
    const squads = s.squads || [];
    const current = squads.find((g) => g.id === id);
    if (id !== null && !current) return fail('Choose an existing group to edit.');
    if (current?.guard) {
      const conflict = guard.conflict(s, id, ids);
      if (conflict) return fail(conflict);
    }
    if (squads.some((g) => g !== current && squadKey(g.name) === squadKey(title)))
      return fail('That group name is already in use.');
    normalize(s);
    const record = current || { id: s.nextSquad++ };
    record.name = clean(title);
    record.ids = ids.slice();
    if (!current) s.squads.push(record);
    return { ...ok(), id: record.id };
  }
  function removeSquad(s, id) {
    const i = s.squads?.findIndex((g) => g.id === id);
    if (!(i >= 0)) return fail('Choose an existing group.');
    s.squads.splice(i, 1);
    return ok();
  }

  // Search the player's connected holdings once per origin and movement type.
  // A journey may end on the frontier but cannot pass through a foreign country.
  function orderPaths(s, ids, target) {
    const roster = new Map(
      playerUnits(s)
        .filter((u) => !u.move)
        .map((u) => [u.id, u]),
    );
    if (!members(ids, roster)) return null;
    const cache = new Map(),
      paths = new Map();
    for (const id of ids) {
      const u = roster.get(id),
        key = u.country + ':' + u.type;
      if (!cache.has(key)) {
        const own = pathsFrom(s, u),
          options = new Map();
        own.set(u.country, []);
        for (const [from, path] of own) {
          let days = 0;
          for (let j = 0; j < path.length; j++)
            days += travelDays(s, u, j ? path[j - 1] : u.country, path[j]);
          if (path.length && (target === undefined || from === target)) options.set(from, { path, days });
          for (const to of links(s, from)) {
            if (target !== undefined && to !== target) continue;
            if (s.owners[to] === 0 || relation(s, to) || s.attacks?.some((a) => a.to === to)) continue;
            if (u.type === 'ship' && !waterLink(from, to)) continue;
            const duration = days + travelDays(s, u, from, to);
            if (!options.has(to) || options.get(to).days > duration)
              options.set(to, { path: [...path, to], days: duration });
          }
        }
        cache.set(key, options);
      }
      paths.set(id, { unit: u, options: cache.get(key) });
    }
    return paths;
  }
  function orderTargets(s, ids) {
    const paths = orderPaths(s, ids);
    if (!paths) return [];
    const targets = new Set();
    for (const { options } of paths.values()) for (const to of options.keys()) targets.add(to);
    return [...targets];
  }
  // The troop dialog pauses the world. It can reuse the route table it
  // built for the destination, even while the slider is moving. order()
  // always computes fresh routes from the current state before dispatch.
  function previewOrder(s, ids, to, prepared = null) {
    const attack = isId(to) && s.owners[to] !== 0;
    const additional = surrender(s, to);
    const bad = (reason) => ({
      ...fail(reason),
      attack,
      surrender: additional,
      cost: 0,
      discount: 0,
      enclosureDiscount: 0,
      losses: 0,
      days: 0,
      affordable: false,
      shortfall: 0,
      units: [],
      skipped: [],
      paths: [],
    });
    if (!isId(to)) return bad('Choose a country on the map.');
    if (relation(s, to)) return bad('End the agreement with ' + name(s, to) + ' first.');
    if (s.attacks?.some((a) => a.to === to)) return bad('Troops are already heading there.');
    const choices = prepared ? (members(ids, prepared) ? prepared : null) : orderPaths(s, ids, to);
    if (!choices) return bad('Choose one or more ready troops.');
    const units = [],
      skipped = [],
      paths = [],
      routes = [];
    let days = 0;
    const legs = new Set(),
      drawn = new Set();
    for (const id of ids) {
      const { unit, options } = choices.get(id);
      const route = options.get(to);
      if (!route) {
        skipped.push(id);
        continue;
      }
      days = Math.max(days, route.days);
      routes.push({ id, path: route.path });
      units.push(id);
      // One path object is shared by all troops of one type at an origin.
      if (drawn.has(route.path)) continue;
      drawn.add(route.path);
      let from = unit.country;
      for (const step of route.path) {
        const key = from + ':' + step;
        if (!legs.has(key)) {
          paths.push([from, step]);
          legs.add(key);
        }
        from = step;
      }
    }
    if (!units.length) {
      if (!attack && ids.every((id) => choices.get(id).unit.country === to))
        return bad('These troops are already here.');
      if (attack && !frontier(s).includes(to)) return bad('Choose a country connected to your empire.');
      return bad('These troops cannot reach this country. Try another selection.');
    }
    const quote = attack ? matchup(s, to, units) : { cost: 0, discount: 0, enclosureDiscount: 0 };
    const rebels = s.countries[to].rebels;
    const garrison = rebels
      ? citizens.fightInfo(
          s,
          to,
          units.map((id) => choices.get(id).unit),
        )
      : null;
    const deadline = !attack && s.warnings.find((w) => w.target === to)?.due;
    const battle = garrison
      ? null
      : deadline
        ? defenseEstimate(
            s,
            to,
            units
              .filter((id) => s.day + choices.get(id).options.get(to).days <= deadline)
              .map((id) => choices.get(id).unit),
          )
        : attack && s.owners[to] > 0
          ? estimate(
              s,
              units.map((id) => choices.get(id).unit),
              forces(s, s.owners[to], to, false),
              quote.counter,
            )
          : null;
    const shortfall = Math.max(0, quote.cost - (s.influence ?? START_INFLUENCE));
    return {
      ...ok(),
      ...quote,
      ...(garrison
        ? {
            rebels,
            enough: garrison.troops.length >= rebels,
            needed: Math.max(0, rebels - garrison.troops.length),
            risk: garrison.us.max,
          }
        : {}),
      attack,
      surrender: additional,
      battle,
      losses: battle?.us.max ?? 0,
      days,
      shortfall,
      affordable: shortfall === 0,
      units,
      skipped,
      paths,
      routes,
    };
  }
  function order(s, ids, to, id) {
    const plan = reserveOrder(s, previewOrder(s, ids, to), id);
    if (!plan.ok) return plan;
    const due = s.day + plan.days;
    if (plan.rebels) s.countries[to].retakeDay = Math.max(due, s.countries[to].retakeDay);
    if (plan.attack) {
      delete s.enclosures[to];
      s.attacks.push({
        id: String(id),
        to,
        ids: plan.units.slice(),
        due,
        cost: plan.cost,
        discount: plan.discount,
        enclosureDiscount: plan.enclosureDiscount,
        ...(plan.battle ? { battle: { counter: plan.counter, pressure: plan.pressure } } : {}),
      });
    }
    const roster = new Map(s.units.map((u) => [u.id, u]));
    for (const route of plan.routes) {
      const u = roster.get(route.id);
      const [first, ...rest] = route.path;
      u.route = rest;
      const days = plan.attack && first === to ? plan.days : travelDays(s, u, u.country, first);
      depart(u, u.country, first, s.day, days);
    }
    story(
      s,
      (plan.rebels ? 'Reconquest of ' : plan.attack ? 'Expansion into ' : 'Movement to ') +
        name(s, to) +
        ' underway. Arrival by day ' +
        due +
        '.',
      to,
    );
    return plan;
  }
  function interruptAttacks(s, lost) {
    // If a future stop falls, stop the order and return the influence.
    // Pieces on unaffected paths remain at their last friendly country.
    const roster = new Map(s.units.map((u) => [u.id, u]));
    s.attacks = s.attacks.filter((a) => {
      const participants = a.ids.map((id) => roster.get(id));
      if (!participants.some((u) => u.country === lost || u.move?.to === lost || u.route?.includes(lost)))
        return true;
      for (const u of participants) {
        u.route = [];
        u.move = null;
      }
      addInfluence(s, a.cost);
      story(s, 'The route to ' + name(s, a.to) + ' closed. Troops stopped and influence was returned.', a.to);
      return false;
    });
  }

  // The plan forms a connected tree, so a route can branch while remaining
  // anchored to the player's territory. It may not jump to a second frontier.
  function frontier(s, route = []) {
    if (route.length >= 3) return [];
    const sources = route.length ? route : nations.filter((n) => s.owners[n.id] === 0).map((n) => n.id);
    return [...new Set(sources.filter(isId).flatMap((id) => links(s, id)))].filter(
      (id) =>
        s.owners[id] !== 0 && !route.includes(id) && !relation(s, id) && !s.attacks?.some((a) => a.to === id),
    );
  }
  function focusOf(s, owner) {
    const count = Object.fromEntries(types.map((t) => [t, 0]));
    for (const u of s.units) if (u.owner === owner && !u.transit) count[u.type]++;
    const first = specialty(owner, s.factions[owner].home);
    const focus = types.reduce((best, t) => (count[t] > count[best] ? t : best), first);
    return { focus, pressure: Math.max(1, Math.min(4, count[focus])) };
  }
  function matchup(s, id, ids) {
    if (!isId(id)) return null;
    const owner = s.owners[id];
    const { focus, pressure } =
      owner < 0 ? { focus: types[id % types.length], pressure: 1 } : focusOf(s, owner);
    const counter = COUNTERS[focus];
    // The map can show potential savings across the empire. A committed
    // order earns a discount only from the groups actually making the trip.
    const selected = ids && new Set(ids);
    const available = s.units.filter(
      (u) =>
        u.owner === 0 && !u.transit && !u.move && u.type === counter && (!selected || selected.has(u.id)),
    ).length;
    const support = Math.min(available, pressure);
    const discount = support * 4;
    const base = owner < 0 ? 15 : 16 + 4 * pressure + (s.factions[owner].home === id ? 7 : 0);
    const enclosureDiscount = enclosure(s, id)?.discount ? Math.floor((base - discount) / 2) : 0;
    return {
      focus,
      counter,
      pressure,
      support,
      matched: support > 0,
      base,
      discount,
      enclosureDiscount,
      cost: base - discount - enclosureDiscount,
    };
  }
  function preview(s, route) {
    const error = (message) => ({
      ...fail(message),
      from: null,
      paths: [],
      units: [],
      legs: [],
      affordable: false,
      cost: 0,
      discount: 0,
      shortfall: 0,
    });
    if (!Array.isArray(route) || !route.length || route.length > 3)
      return error('Pick one to three connected countries.');
    const paths = [],
      units = [],
      sources = [];
    for (const to of route) {
      if (!isId(to) || s.owners[to] === 0 || sources.includes(to)) return error('Choose a new country.');
      if (relation(s, to)) return error('End the agreement with ' + name(s, to) + ' first.');
      if (s.attacks?.some((a) => a.to === to)) return error('Troops are already heading there.');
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
    const defeated = new Set(route.filter((id) => rivalHome(s, id)).map((id) => s.owners[id]));
    const legs = paths.map(([from, to]) => {
      const leg = { from, to, ...matchup(s, to) };
      if (defeated.has(s.owners[to]) && !rivalHome(s, to)) {
        leg.cost = leg.discount = leg.enclosureDiscount = 0;
      }
      return leg;
    });
    const cost = legs.reduce((sum, a) => sum + a.cost, 0);
    const discount = legs.reduce((sum, a) => sum + a.discount, 0);
    const enclosureDiscount = legs.reduce((sum, a) => sum + a.enclosureDiscount, 0);
    const shortfall = Math.max(0, cost - (s.influence ?? START_INFLUENCE));
    return {
      ...ok(),
      from: paths[0][0],
      paths,
      units,
      legs,
      cost,
      discount,
      enclosureDiscount,
      shortfall,
      affordable: shortfall === 0,
    };
  }
  function checkGoal(s, owner, id) {
    const count = total(s, owner);
    if (count >= GOAL && s.winner === null) {
      s.winner = owner;
      story(s, s.factions[owner].name + ' reached ' + GOAL + ' countries first! The world keeps moving.', id);
      if (!owner) medal(s, 'First to 25');
    }
    if (owner) return;
    awardReserves(s, count);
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
    const fallen = owner === 0 && rivalHome(s, id);
    const acquired = [id];
    if (fallen) {
      s.owners.forEach((side, i) => {
        if (side === previous && i !== id) acquired.push(i);
      });
    }
    if (previous === 0) interruptAttacks(s, id);
    if (previous === -1) delete s.pacts[id];
    for (const i of acquired) {
      for (const project of projects(s.countries[i])) cancelBuild(s, i, project.key);
      s.owners[i] = owner;
      Object.assign(s.countries[i], citizens.fresh(s.countries[i].venue));
      delete s.enclosures[i];
      s.countries[i].protectedUntil = s.day + 15;
    }
    if (previous === 0) s.influence = Math.min(s.influence, influenceCap(s));
    if (fallen) {
      // The paths and arrival dates remain intact, now entirely friendly.
      // Release the extra attack costs and booked losses after the enlarged
      // empire's influence cap takes effect.
      let refund = 0;
      s.attacks = s.attacks.filter((a) => {
        if (!acquired.includes(a.to)) return true;
        refund += a.cost;
        return false;
      });
      const restored = addInfluence(s, refund);
      const extra = acquired.length - 1;
      story(
        s,
        s.factions[previous].name +
          ' surrendered.' +
          (extra
            ? ' ' + extra + ' more ' + (extra === 1 ? 'country' : 'countries') + ' joined your empire.'
            : '') +
          (refund ? ' Other troops continue as reinforcements. Refunded ' + restored + ' influence.' : ''),
        id,
      );
    }
    // A lost province can interrupt a journey. Return the group to the
    // remaining faction rather than leaving it stranded or duplicating it.
    const refuge = s.owners.indexOf(previous);
    if (previous > 0 && refuge < 0) delete s.pacts[s.factions[previous].home];
    if (previous > 0)
      s.warnings = s.warnings.filter((w) => w.owner !== previous || canReach(s, previous, w.target));
    const withdrawal =
      previous > 0 && refuge >= 0
        ? rivalSites(
            s,
            s.factions[previous],
            s.units.filter((u) => u.owner === previous),
          )
        : null;
    s.units = s.units.filter((u) => {
      if (u.owner !== previous) return true;
      if (refuge < 0) return false;
      if (!(u.country === id || u.move?.to === id || u.route?.includes(id))) return true;
      if (u.transit) return false;
      if (previous === 0) u.country = s.home;
      else {
        // A changing frontier should spread survivors into gaps rather
        // than send every displaced group to the same country forever.
        const base = TROOPS[u.type].requires;
        const site = chooseSite(
          [...withdrawal.values()].filter((place) => canStation(s, place.id, u.type)),
          (i) => s.countries[i].built.includes(base),
        );
        u.country = site?.id ?? refuge;
        if (site) site.count++;
        stationRival(s, u, u.country);
      }
      u.route = [];
      u.move = null;
      return true;
    });
    // A displaced rival may now guard a country that was about to join.
    clearInterruptedEnclosures(s);
    checkGoal(s, owner, id);
  }
  function reserveOrder(s, plan, roundId) {
    if (
      (!natural(roundId) && !(typeof roundId === 'string' && roundId.length > 0 && roundId.length < 128)) ||
      s.rounds.includes(String(roundId))
    )
      return fail('This order is invalid or already complete.');
    if (!plan.ok) return plan;
    if (!plan.affordable) return fail('Need ' + plan.shortfall + ' more influence.');
    upgrade(s);
    s.influence -= plan.cost;
    s.rounds.push(String(roundId));
    s.operations++;
    return plan;
  }
  function launch(s, route, roundId) {
    const plan = reserveOrder(s, preview(s, route), roundId);
    if (!plan.ok) return plan;
    const bonus = countBuilt(s, 'university') * 5;
    const before = total(s);
    for (const id of route) if (rivalHome(s, id)) changeOwner(s, id, 0);
    const times = new Map([[plan.from, s.day]]);
    for (const [from, to] of plan.paths) {
      if (s.owners[to] !== 0) changeOwner(s, to, 0);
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
    finishExpansion(s, route, plan, bonus * (total(s) - before));
    guard.advance(s);
    return plan;
  }
  function finishExpansion(s, route, plan, bonus) {
    s.points += bonus;
    medal(s, 'First expansion');
    if (total(s) >= 3) medal(s, 'Three flags');
    story(
      s,
      route.map((id) => name(s, id)).join(' · ') +
        (plan.peaceful
          ? ' joined peacefully after ' + ENCLOSURE_DAYS + ' days surrounded.'
          : ' joined your empire for ' + plan.cost + ' influence.') +
        (plan.discount ? ' Group bonus saved ' + plan.discount + '.' : '') +
        (plan.enclosureDiscount ? ' Surrounding it saved ' + plan.enclosureDiscount + '.' : '') +
        (bonus ? ' University bonus +' + bonus + '.' : ''),
      route.at(-1),
    );
    rewardGoals(s, route.at(-1));
  }

  function canReach(s, owner, id) {
    return nations[id].neighbors.some((i) => s.owners[i] === owner);
  }
  function settle(s, reports, observe) {
    const outstanding = [];
    for (const w of s.warnings) {
      const { owner, target, due } = w;
      if (s.owners[target] !== 0 || peaceful(s, owner) || !canReach(s, owner, target)) continue;
      if (s.day < due) {
        outstanding.push(w);
        continue;
      }
      const guards = guardsAt(s, target);
      const opposition = observe ? forces(s, owner, target, true) : [];
      const start = reports.length;
      if (guards.length) {
        const counter = COUNTERS[focusOf(s, owner).focus];
        const reward = guards.some((u) => u.type === counter) ? addInfluence(s, 10) : 0;
        s.countries[target].protectedUntil = s.day + 15;
        story(
          s,
          'Your group kept ' +
            name(s, target) +
            ' safe.' +
            (reward ? ' Match bonus +' + reward + ' influence.' : ''),
          target,
        );
        resolveBattle(s, guards, owner, target, true, reports);
        if (reports.length > start) citizens.defended(s, target);
        medal(s, 'Peacekeeper');
      } else {
        changeOwner(s, target, owner);
        story(s, s.factions[owner].name + ' took over ' + name(s, target) + '. You can reclaim it.', target);
      }
      observe?.({
        kind: 'defense',
        country: target,
        owner,
        day: s.day,
        participants: guards,
        opposition,
        won: guards.length > 0,
        report: reports[start],
      });
    }
    s.warnings = outstanding;
  }
  function specialty(owner, home) {
    const type = types[owner % types.length];
    return type === 'ship' && !harborRoutes(home).length ? 'jet' : type;
  }
  function canStation(s, id, type) {
    const key = TROOPS[type].requires;
    if (!key) return true;
    if (type === 'ship' && !harborRoutes(id).length) return false;
    const c = s.countries[id];
    return c.built.includes(key) || (!c.queue && c.built.length < limits[id].slots);
  }
  // Rival bases are real, permanent structures. Commission them with the
  // group so a win (including a surrender) keeps the facility even if the
  // group is defeated. Never displace existing buildings or paid projects.
  function stationRival(s, u, id) {
    if (!canStation(s, id, u.type)) u.type = 'infantry';
    const key = TROOPS[u.type].requires;
    const c = s.countries[id];
    if (key && !c.built.includes(key)) c.built.push(key);
  }
  function canTransfer(s, u, id) {
    return (
      !u.move &&
      nations[u.country].neighbors.includes(id) &&
      (u.type !== 'ship' || waterLink(u.country, id)) &&
      canStation(s, id, u.type)
    );
  }
  function transferRival(s, u, id) {
    stationRival(s, u, id);
    depart(u, u.country, id, s.day, travelDays(s, u, u.country, id));
  }
  function rivalSites(s, f, roster) {
    const sites = new Map();
    const atPeace = peaceful(s, f.id);
    s.owners.forEach((owner, id) => {
      if (owner !== f.id || s.attacks.some((a) => a.to === id) || enclosure(s, id)?.eligible) return;
      const border = !atPeace && nations[id].neighbors.some((n) => s.owners[n] === 0);
      sites.set(id, { id, count: 0, weight: border || id === f.home ? 3 : 1 });
    });
    for (const u of roster) {
      const site = sites.get(u.move?.to ?? u.country);
      if (site) site.count++;
    }
    return sites;
  }
  // Empty sites come first, then borders and capitals, then a useful base.
  function chooseSite(choices, preferred) {
    const score = (site) => site.count * 5 - site.weight - Number(preferred(site.id));
    return choices.reduce((best, next) => (!best || score(next) < score(best) ? next : best), null);
  }
  function reinforceRival(s, f, roster, size, level) {
    // Stagger recruitment by faction. A large, established empire can catch
    // up gradually. A smaller one still gets a reserve at home. Never dismiss
    // existing groups when the player lowers the difficulty.
    const capacity = 1 + Math.floor(size * level.groupsPerCountry);
    const recruits = Math.min(Math.ceil(size / 10), capacity - roster.length);
    const sites = rivalSites(s, f, roster);
    if (!sites.size) return;
    // Even a full roster can fill a new gap by moving a spare group from a
    // neighboring holding. Count arrivals once so a gap never gets two orders.
    const choices = [...sites.values()].sort((a, b) => b.weight - a.weight);
    for (const site of choices) {
      if (site.count) continue;
      const spare = roster.find((u) => sites.get(u.country)?.count > 1 && canTransfer(s, u, site.id));
      if (!spare) continue;
      sites.get(spare.country).count--;
      transferRival(s, spare, site.id);
      site.count++;
    }
    if (recruits <= 0) return;
    const focus = specialty(f.id, f.home);
    const counts = Object.fromEntries(types.map((t) => [t, 0]));
    for (const u of roster) counts[u.type]++;
    for (let j = 0; j < recruits; j++) {
      const fleet = counts.ship * 5 < roster.length + j;
      const site = chooseSite(choices, (id) => fleet && canStation(s, id, 'ship'));
      // Double the weight of the signature group, rotating through the
      // other types as the roster grows. Replenish whichever falls behind.
      const weight = (t) => (counts[t] + 1) / (t === focus ? 2 : 1);
      const options = types.filter((t) => canStation(s, site.id, t));
      const type =
        fleet && options.includes('ship')
          ? 'ship'
          : options.reduce((best, t) =>
              weight(t) < weight(best) || (weight(t) === weight(best) && t === focus) ? t : best,
            );
      stationRival(s, group(s, f.id, site.id, type), site.id);
      counts[type]++;
      site.count++;
    }
  }
  function rivalTurn(s, f) {
    const i = f.id;
    const size = total(s, i);
    if (!size) return;
    const level = DIFFICULTIES[s.difficulty];
    const pace = Math.round((intervals[f.personality] - Math.min(3, Math.floor(size / 6))) * level.interval);
    const turn = (s.day + i) % pace === 0;
    const recruit = (s.day + i) % level.recruitDays === 0;
    if (!turn && !recruit) return;
    // Rebuild gradually between turns. A player can weaken a rival group
    // without making the surviving countries inert forever.
    const roster = s.units.filter((u) => u.owner === i);
    if (recruit) reinforceRival(s, f, roster, size, level);
    if (!turn || !roster.length) return;
    const adjacent = new Map();
    s.owners.forEach((owner, from) => {
      if (owner !== i || enclosure(s, from)?.eligible) return;
      for (const id of nations[from].neighbors) {
        if (s.owners[id] === i || s.countries[id].protectedUntil > s.day) continue;
        if (s.attacks.some((a) => a.to === id)) continue;
        if (s.owners[id] === -1 && relation(s, id) && relation(s, id) !== 'trade') continue;
        if (s.owners[id] > 0 && (s.factions[s.owners[id]].home === id || peaceful(s, s.owners[id]))) continue;
        adjacent.set(id, from);
      }
    });
    const candidates = [...adjacent.keys()];
    const neutral = candidates.filter((id) => s.owners[id] === -1);
    const rival = candidates.filter((id) => s.owners[id] > 0);
    const player = candidates.filter(
      (id) => s.owners[id] === 0 && id !== s.home && !s.warnings.some((w) => w.target === id),
    );
    if (
      player.length &&
      s.day > 15 &&
      s.warnings.length < empire(s).warningLimit &&
      s.day >= s.lastChallenge + level.challengeGap &&
      !peaceful(s, i) &&
      (f.personality === 'Ambitious' || !neutral.length)
    ) {
      const undefended = player.filter((id) => !s.units.some((u) => !u.owner && u.country === id && !u.move));
      const target = randomItem(s, undefended.length ? undefended : player);
      s.lastChallenge = s.day;
      s.warnings.push({ owner: i, target, due: s.day + CHALLENGE_DAYS });
      story(
        s,
        f.name +
          ' challenges ' +
          name(s, target) +
          '! Send a group or sign a peace agreement within ' +
          CHALLENGE_DAYS +
          ' days. ' +
          TROOPS[COUNTERS[focusOf(s, i).focus]].name +
          ' earns up to 10 influence for a match.',
        target,
      );
      return;
    }
    // Ambitious rivals sometimes contest a neighbor even while open land is
    // available. Cooperative empires prefer unclaimed borders. Isolationists
    // never take holdings from other AI factions.
    const contest = f.personality === 'Ambitious' && rival.length && size % 4 === 0;
    const choices = contest
      ? rival
      : neutral.length
        ? neutral
        : f.personality !== 'Isolationist'
          ? rival
          : [];
    if (!choices.length) return;
    const id = randomItem(s, choices),
      from = adjacent.get(id);
    changeOwner(s, id, i);
    const free = roster.filter((u) => !u.move && u.country === from);
    if (free.length > 1 && !s.attacks.some((a) => a.to === from)) {
      const spare = free.find((u) => canTransfer(s, u, id));
      if (spare) transferRival(s, spare, id);
    }
    story(s, f.name + ' expanded into ' + name(s, id) + '.', id);
  }
  function tick(s, days = 1, observe) {
    if (!natural(days) || days > 10000) return fail('Choose a valid number of days.');
    upgrade(s);
    const battles = [],
      defections = [];
    for (let i = 0; i < days; i++) {
      const held = enclosedAtDawn(s);
      s.day++;
      s.points += income(s, true);
      addInfluence(s, influenceIncome(s, true));
      construction(s);
      for (const id of citizens.advance(s)) defections.push(id);
      arrive(s, battles, observe);
      citizens.arrive(s, battles, observe);
      settle(s, battles, observe);
      for (const faction of s.factions.slice(1)) rivalTurn(s, faction);
      growEnclosures(s, held);
      guard.advance(s);
      citizens.streak(s);
      awardProject(s);
    }
    return { ...ok(), battles, defections };
  }

  // Validate portable saves before passing their values to the map or clock.
  function validOrders(s) {
    const roster = new Map(playerUnits(s).map((u) => [u.id, u]));
    if (!natural(s.nextSquad) || !s.nextSquad || !Array.isArray(s.squads) || !Array.isArray(s.attacks))
      return false;
    const names = new Set(),
      groups = new Set(),
      assigned = new Set();
    for (const g of s.squads) {
      if (
        !g ||
        !natural(g.id) ||
        !g.id ||
        g.id >= s.nextSquad ||
        groups.has(g.id) ||
        !textOK(g.name) ||
        !g.name ||
        g.name !== clean(g.name) ||
        names.has(squadKey(g.name)) ||
        !members(g.ids, roster)
      )
        return false;
      names.add(squadKey(g.name));
      groups.add(g.id);
      if (Object.hasOwn(g, 'guard')) {
        if (!guard.validScope(s, g.guard)) return false;
        for (const id of g.ids) {
          if (assigned.has(id)) return false;
          assigned.add(id);
        }
      }
    }
    const targets = new Set(),
      orders = new Set(),
      attacking = new Map();
    let reservedLosses = 0;
    for (const a of s.attacks) {
      if (
        !a ||
        !isId(a.to) ||
        s.owners[a.to] === 0 ||
        targets.has(a.to) ||
        relation(s, a.to) ||
        !s.rounds.includes(a.id) ||
        !a.id ||
        a.id.length >= 128 ||
        orders.has(a.id) ||
        !members(a.ids, roster) ||
        !natural(a.due) ||
        a.due <= s.day ||
        a.due > s.day + 2 * nations.length ||
        !natural(a.cost) ||
        !natural(a.discount) ||
        a.discount % 4
      )
        return false;
      // Rival strength and surrounding borders can change after departure.
      // Validate the original quote, never recalculate the price mid-trip.
      const enclosureDiscount = Object.hasOwn(a, 'enclosureDiscount') ? a.enclosureDiscount : 0;
      if (
        !natural(enclosureDiscount) ||
        (enclosureDiscount &&
          (!hasLandBorder[a.to] || enclosureDiscount !== Math.floor((a.cost + enclosureDiscount) / 2)))
      )
        return false;
      const current = matchup(s, a.to),
        base = a.cost + a.discount + enclosureDiscount;
      const pressure = current.pressure - (current.base - base) / 4;
      if (
        Object.hasOwn(a, 'battle') &&
        (!a.battle ||
          Object.hasOwn(a, 'losses') ||
          s.owners[a.to] <= 0 ||
          !types.includes(a.battle.counter) ||
          a.battle.pressure !== pressure)
      )
        return false;
      const matches = a.ids.filter(
        (id) => roster.get(id).type === (a.battle?.counter ?? a.quoteCounter ?? current.counter),
      ).length;
      if (
        Object.hasOwn(a, 'quoteCounter') &&
        (a.battle || !types.includes(a.quoteCounter) || s.owners[a.to] <= 0)
      )
        return false;
      if (Object.hasOwn(a, 'losses')) {
        if (a.losses !== 0 && a.losses !== 1) return false;
        if (a.losses && (s.owners[a.to] <= 0 || a.ids.length + matches >= pressure)) return false;
        reservedLosses += a.losses;
        if (reservedLosses >= roster.size) return false;
      }
      if (
        !natural(pressure) ||
        pressure < 1 ||
        pressure > (s.owners[a.to] > 0 ? 4 : 1) ||
        a.discount !== 4 * Math.min(matches, pressure)
      )
        return false;
      targets.add(a.to);
      orders.add(a.id);
      for (const id of a.ids) {
        if (attacking.has(id)) return false;
        attacking.set(id, a);
      }
    }
    // Only an active order can cross a foreign border, on its final leg.
    for (const u of s.units) {
      const a = attacking.get(u.id);
      if (!a) {
        if ((u.move && s.owners[u.move.to] !== u.owner) || u.route?.some((to) => s.owners[to] !== u.owner))
          return false;
        continue;
      }
      if (!u.move || u.move.start > s.day) return false;
      const path = [u.move.to, ...(u.route || [])];
      if (
        path.at(-1) !== a.to ||
        new Set([u.country, ...path]).size !== path.length + 1 ||
        u.move.end + path.length - 1 > a.due ||
        (path.length === 1 && u.move.end !== a.due)
      )
        return false;
      let from = u.country,
        arrival = u.move.end;
      for (const to of path) {
        if (u.type === 'ship' && !waterLink(from, to)) return false;
        if (
          to === a.to
            ? !links(s, from).includes(to)
            : s.owners[to] !== 0 || (u.type !== 'jet' && !friendlyLinks(s, from).has(to))
        )
          return false;
        const duration = travelDays(s, u, from, to);
        if (from !== u.country) arrival += duration;
        else if (u.move.end - u.move.start < duration) return false;
        from = to;
      }
      if (arrival > a.due) return false;
    }
    return true;
  }
  function valid(s) {
    if (s && s.version === 1) s = normalize({ ...s });
    const array = Array.isArray;
    const side = (i) => natural(i) && i < colors.length;
    const unique = (arr) => new Set(arr).size === arr.length;
    const building = (key) => typeof key === 'string' && Object.hasOwn(BUILDINGS, key);
    function validConstruction(c, i) {
      if (!array(c.built) || !c.built.every(building) || !unique(c.built)) return false;
      const { slots, capacity } = limits[i];
      if (Object.hasOwn(c, 'materials') && (!natural(c.materials) || c.materials > capacity)) return false;
      const more = Object.hasOwn(c, 'parallel') ? c.parallel : [];
      if (!array(more)) return false;
      if (c.queue === null) return more.length === 0;
      // A legacy country may already have built over the limit, plus one
      // active project. Parallel starts always have to fit in the new limit.
      if (s.owners[i] !== 0 || (more.length && 1 + more.length + c.built.length > slots)) return false;
      const seen = new Set(c.built);
      return [c.queue, ...more].every((p, index) => {
        if (!p || !building(p.key) || seen.has(p.key)) return false;
        seen.add(p.key);
        if (p.key === 'harbor' && !harborRoutes(i).length) return false;
        const maximum = BUILDINGS[p.key].days;
        if (!natural(p.days) || p.days < 1 || p.days > maximum) return false;
        if (!index && !Object.hasOwn(p, 'duration')) return true;
        return natural(p.duration) && p.duration >= p.days && p.duration <= maximum;
      });
    }
    if (
      !s ||
      s.version !== 1 ||
      !validDifficulty(s.difficulty) ||
      !isId(s.home) ||
      !natural(s.day) ||
      s.day < 1 ||
      !natural(s.seed) ||
      !natural(s.points) ||
      !natural(s.influence) ||
      !natural(s.trained) ||
      !natural(s.reserves) ||
      s.reserves > reserveCount(nations.length) ||
      !natural(s.lastChallenge) ||
      s.lastChallenge > s.day ||
      !s.enclosures ||
      typeof s.enclosures !== 'object' ||
      array(s.enclosures) ||
      typeof s.policy !== 'string' ||
      !Object.hasOwn(POLICIES, s.policy) ||
      !natural(s.policyUntil) ||
      s.policyUntil < 1 ||
      s.policyUntil > s.day + POLICY_DAYS ||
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
          validConstruction(c, i),
      )
    )
      return false;
    if (
      s.influence > influenceCap(s) ||
      !array(s.units) ||
      !s.units.every(
        (u) =>
          u &&
          natural(u.id) &&
          u.id < s.nextUnit &&
          side(u.owner) &&
          types.includes(u.type) &&
          isId(u.country) &&
          s.owners[u.country] === u.owner &&
          (u.transit == null || typeof u.transit === 'boolean') &&
          (u.route == null || (array(u.route) && u.route.every(isId))) &&
          (u.move === null ||
            (u.move &&
              u.move.from === u.country &&
              isId(u.move.to) &&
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
      s.warnings.length <= 3 &&
      s.warnings.every(
        (w) =>
          w &&
          side(w.owner) &&
          w.owner > 0 &&
          isId(w.target) &&
          w.target !== s.home &&
          s.owners[w.target] === 0 &&
          natural(w.due) &&
          w.due > s.day &&
          w.due <= s.day + CHALLENGE_DAYS,
      ) &&
      unique(s.warnings.map((w) => w.target)) &&
      array(s.news) &&
      s.news.every(
        (n) => n && natural(n.day) && typeof n.text === 'string' && n.text.length < 500 && isId(n.country),
      ) &&
      array(s.medals) &&
      s.medals.every(textOK) &&
      (s.ambition === undefined ||
        (typeof s.ambition === 'string' &&
          Object.hasOwn(AMBITIONS, s.ambition) &&
          !s.medals.includes(AMBITIONS[s.ambition].name) &&
          Boolean(empire(s).reserves))) &&
      array(s.rounds) &&
      s.rounds.every((id) => typeof id === 'string') &&
      unique(s.rounds) &&
      s.operations === s.rounds.length &&
      (s.winner === null || side(s.winner)) &&
      typeof s.victory === 'boolean' &&
      citizens.valid(s) &&
      validOrders(s) &&
      Object.entries(s.enclosures).every(
        ([k, days]) =>
          isId(+k) &&
          k === String(+k) &&
          natural(days) &&
          days > 0 &&
          days < ENCLOSURE_DAYS &&
          days < s.day &&
          enclosure(s, +k)?.eligible,
      )
    );
  }
  return Object.freeze({
    forBoard: (b, c) => forBoard(b, c, profiles, makeGuard, makeCitizens),
    citizens,
    guardPlan: guard.plan,
    setGuard: guard.assign,
    guardDuty: guard.duty,
    borders: guard.borders,
    upgrade,
    GOAL,
    BUILDINGS,
    PACTS,
    TROOPS,
    POLICIES,
    POLICY_DAYS,
    ENCLOSURE_DAYS,
    CHALLENGE_DAYS,
    DIFFICULTIES,
    setDifficulty,
    empire,
    enclosure,
    surrender,
    goals,
    greatProjects,
    chooseProject,
    setPolicy,
    influenceIncome,
    influenceCap,
    matchup,
    train,
    canTrain,
    TRAIN_LIMIT,
    trainingName,
    previewTraining,
    trainBatch,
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
    readyUnits,
    exposedBorder,
    saveSquad,
    removeSquad,
    orderPaths,
    travelDays,
    battleEstimate,
    defenseEstimate,
    forces,
    waterLink,
    guardRisk,
    orderTargets,
    previewOrder,
    order,
    projects,
    constructionInfo,
    canBuild,
    harborRoutes,
    harborExtras,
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
});
