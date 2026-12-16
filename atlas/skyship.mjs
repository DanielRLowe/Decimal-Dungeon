import { makePool } from './portions.mjs';

// Aurora has its own small passport in the campaign envelope. A campaign
// saved before the airship existed starts with a single flight available.
export const refuelDays = 12;
export const upgrades = [
  [3, 'Extra tank', 'Store 3 flights instead of 2.'],
  [6, 'Roomy cabin', 'Airlift up to 2 spare infantry at once.'],
  [10, 'Master builders', 'Deliver 30 materials and save up to 4 days on each project.'],
  [15, 'Grand carnival', 'Each festival brings up to 30 happiness.'],
  [25, 'Aurora Express', 'Refuel every 6 days.'],
];
export const capacity = (ship) => (ship.ports.length >= 3 ? 3 : 2);
export const interval = (ship) => (ship.ports.length >= 25 ? 6 : refuelDays);
export function readySky(s, source) {
  if (!s) return null;
  const valid = (x, max) => Number.isSafeInteger(x) && x >= 0 && x <= max;
  const site = (id) => valid(id, s.owners.length - 1);
  const fresh = {
    fuel: 1,
    next: s.day + refuelDays,
    ports: [],
    station: s.home,
    trips: 0,
    mail: 0,
    level: 1,
  };
  const f = source;
  if (
    !f ||
    !Array.isArray(f.ports) ||
    f.ports.length > s.owners.length ||
    !f.ports.every(site) ||
    new Set(f.ports).size !== f.ports.length ||
    !site(f.station) ||
    !valid(f.trips, 1e8) ||
    f.trips < f.ports.length ||
    !valid(f.mail, 1e8) ||
    !valid(f.level, 2) ||
    !valid(f.fuel, capacity(f)) ||
    !valid(f.next, s.day + refuelDays) ||
    f.next < 1
  )
    return fresh;
  return {
    fuel: f.fuel,
    next: f.next,
    ports: f.ports.slice(),
    station: f.station,
    trips: f.trips,
    mail: f.mail,
    level: f.level,
  };
}
export function refuel(s, ship) {
  if (s.owners[ship.station] !== 0) ship.station = s.home;
  if (s.day < ship.next) return false;
  const step = interval(ship),
    earned = 1 + Math.floor((s.day - ship.next) / step);
  const fuel = ship.fuel;
  ship.fuel = Math.min(capacity(ship), fuel + earned);
  ship.next += step * earned;
  return fuel < ship.fuel;
}
export function cargo(s, ship, id, S) {
  if (!Number.isInteger(id) || s.owners[id] !== 0) return [];
  const c = s.countries[id],
    size = ship.ports.length;
  const here = S.constructionInfo(s, id);
  const happy = Math.min(100 - c.happiness, size >= 15 ? 30 : 20);
  const materials = Math.min(here.capacity - here.available, size >= 10 ? 30 : 20);
  const work = size >= 10 ? 4 : 2;
  const days = here.projects.map((p) => Math.min(work, p.days - 1));
  const savings = Math.max(0, ...days);
  const emergency = s.warnings.some((w) => w.target === id);
  const pool = makePool(s.units, S.borders(s), S.guardDuty(s), null, null);
  // Volunteers are actual units. Keep the last guard, named patrols and
  // challenged countries safe even when there is no regular route.
  const passengers = pool
    .scope(null, true)
    .filter(
      (u) =>
        u.type === 'infantry' &&
        u.country !== id &&
        s.owners[u.country] === 0 &&
        !s.countries[u.country].unrest &&
        !s.countries[u.country].rebels,
    )
    .sort((a, b) => Number(b.country === s.home) - Number(a.country === s.home) || a.id - b.id)
    .slice(0, size >= 6 ? 2 : 1);
  const lift = passengers.length;
  const from = [...new Set(passengers.map((u) => S.name(s, u.country)))].join(' and ');
  return [
    {
      key: 'festival',
      label: 'Festival',
      art: 'villa',
      value: happy ? '+' + happy + ' happiness' : 'Already happy',
      best: !!(c.unrest || c.rebels),
      ok: !!happy,
      amount: happy,
      detail: happy
        ? 'Happiness rises from ' +
          c.happiness +
          '% to ' +
          (c.happiness + happy) +
          '%.' +
          (c.rebels || c.unrest
            ? c.happiness + happy >= 40
              ? ' This ends the trouble peacefully.'
              : ' Get back to 40% for peace.'
            : c.happiness < 80 && c.happiness + happy >= 80
              ? ' Start a Golden Age!'
              : ' Aim for 80% to start a Golden Age.')
        : 'Happiness is already at 100% here.',
    },
    {
      key: 'builders',
      label: 'Builders',
      art: 'parcel',
      value: materials
        ? '+' + materials + ' materials'
        : savings
          ? 'Save ' + savings + (savings === 1 ? ' day' : ' days')
          : 'Stock full',
      best: !!savings,
      ok: !!(savings || materials),
      days,
      materials,
      detail:
        (materials ? 'Restock ' + materials + ' materials. ' : '') +
        (savings
          ? 'Save up to ' +
            savings +
            (savings === 1 ? ' day' : ' days') +
            ' on every active build. The earliest finish is tomorrow.'
          : materials
            ? 'Start a project before flying to speed it up too.'
            : 'Start a build here first to make room for supplies.'),
    },
    {
      key: 'airlift',
      label: 'Airlift',
      art: 'infantry',
      value: lift ? 'Move ' + lift + ' now' : 'No spares',
      best: emergency,
      ok: !!lift,
      passengers,
      detail: lift
        ? 'Bring ' +
          lift +
          ' spare infantry from ' +
          from +
          ' right away. No road needed.' +
          (emergency ? ' They can help defend this border.' : '')
        : 'You need spare infantry in another country. Aurora leaves guards in place.',
    },
  ];
}

export function deliver(s, ship, id, key, S) {
  const options = cargo(s, ship, id, S);
  const load = options.find((o) => o.key === key);
  if (!load?.ok || !ship.fuel) return null;
  let receipt;
  const country = s.countries[id];
  const name = S.name(s, id);
  if (key === 'festival') {
    S.citizens.skyFestival(s, id, load.amount);
    receipt = name + ' gained ' + load.amount + ' happiness. Now at ' + country.happiness + '%.';
  } else if (key === 'builders') {
    const active = S.projects(country);
    country.materials = S.constructionInfo(s, id).available + load.materials;
    for (let i = 0; i < active.length; i++) active[i].days -= load.days[i];
    const total = load.days.reduce((a, b) => a + b, 0);
    receipt =
      name +
      ' received ' +
      [
        load.materials ? load.materials + ' materials' : '',
        total ? total + ' building day' + (total === 1 ? '' : 's') + ' of work' : '',
      ]
        .filter(Boolean)
        .join(' and ') +
      '.';
  } else {
    for (const u of load.passengers) u.country = id;
    receipt = load.passengers.length + ' infantry arrived in ' + name + '.';
  }
  ship.fuel--;
  ship.trips++;
  ship.station = id;
  if (!ship.ports.includes(id)) {
    ship.ports.push(id);
    receipt += ' New stamp!';
    const perk = upgrades.find(([n]) => n === ship.ports.length);
    if (perk) {
      receipt += ' ' + perk[1] + ' unlocked.';
      ship.next = Math.min(ship.next, s.day + interval(ship));
    }
  }
  if (key !== 'festival') {
    s.news.unshift({ day: s.day, text: 'Aurora · ' + receipt, country: id });
    s.news.length = Math.min(s.news.length, 100);
  }
  return receipt;
}

// Three short, optional mail legs earn fuel. They have no effect on the
// lesson journal, required math breaks, simulation RNG or play timer.
export function earnStamp(ship, question, choice) {
  if (question.step !== ship.mail || question.level !== ship.level || choice !== question.answer) return null;
  ship.mail++;
  const finished = ship.mail % 3 === 0;
  const reward = finished && ship.fuel < capacity(ship);
  if (reward) ship.fuel++;
  return { finished, reward };
}
const money = (n) => '$' + (n / 100).toFixed(2);
export function skyQuestion(ship, home, sites) {
  const step = ship.mail,
    level = ship.level;
  let seed = (Math.imul(step + 1, 22109) + home * 8773 + level * 9527 + 591) >>> 0;
  const integer = (min, max) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return min + Math.floor((seed / 4294967296) * (max - min + 1));
  };
  const leg = step % 3;
  // Use the same itinerary for the whole flight, including after reload.
  let city = (home + 31 * (Math.floor(step / 3) + 1)) % sites;
  const route = [];
  for (let i = 0; i < 3; i++) {
    while (sites >= 4 && (city === home || route.includes(city))) city = (city + 1) % sites;
    route.push(city);
    city = (city + Math.max(1, Math.floor(sites * 0.287))) % sites;
  }
  const set = Math.floor(step / 3) % 2;
  let text,
    hint,
    answer,
    format = String,
    difference = 1;
  if (leg === 0) {
    const a = integer(3 + level, 6 + level * 3),
      b = integer(2 + level, 5 + level * 3),
      c = level === 2 ? integer(2, 9) : 0;
    if (set) {
      answer = b + c;
      text = 'Sort ' + a * answer + ' letters equally into ' + a + ' bags. How many letters go in each bag?';
      hint = 'Try each number times ' + a + '. Which total is ' + a * answer + '?';
    } else {
      answer = a * b + c;
      difference = a;
      text =
        'Pack ' +
        a +
        ' crates with ' +
        b +
        ' parcels in each.' +
        (c ? ' Add ' + c + ' more parcels.' : '') +
        ' How many parcels are on board?';
      hint = 'Count ' + a + ' groups of ' + b + '.' + (c ? ' Then add ' + c + '.' : '');
    }
  } else if (leg === 1) {
    const denominator =
      level === 0 ? 2 : level === 1 ? [3, 4, 5][integer(0, 2)] : [4, 5, 8, 10][integer(0, 3)];
    const numerator = level === 0 ? 1 : integer(1, denominator - 1),
      batch = integer(3, 7 + level * 3);
    const count = batch * denominator;
    const named =
      level === 2 && denominator !== 8
        ? Math.round((numerator * 100) / denominator) + '%'
        : numerator + '/' + denominator;
    const rest = set && level > 0;
    answer = batch * (rest ? denominator - numerator : numerator);
    text =
      'Aurora carries ' +
      count +
      ' packages. We deliver ' +
      named +
      ' of them. How many ' +
      (rest ? 'are left?' : 'did we deliver?');
    hint =
      'Divide ' +
      count +
      ' into ' +
      denominator +
      ' equal piles. Count ' +
      (rest ? denominator - numerator : numerator) +
      ' of the piles.';
    difference = batch;
  } else if (level === 0) {
    const a = integer(26, 60),
      b = integer(7, 22);
    answer = a - b;
    text = 'The airship has ' + a + ' liters of fuel. We use ' + b + '. How many liters are left?';
    hint = 'Start at ' + a + ' and count back ' + b + '.';
  } else {
    const cost = integer(3, 15) * 25,
      quantity = level === 1 ? 1 : integer(2, 5);
    const paid = 500 * Math.ceil((cost * quantity + 50) / 500);
    answer = paid - cost * quantity;
    format = money;
    difference = 25;
    text =
      'Buy ' +
      quantity +
      (quantity === 1 ? ' map for ' : ' maps at ') +
      money(cost) +
      (quantity === 1 ? '.' : ' each.') +
      ' Pay ' +
      money(paid) +
      '. How much change do you get?';
    hint =
      (quantity > 1 ? 'Multiply ' + money(cost) + ' by ' + quantity + '. ' : '') +
      'Take the cost away from ' +
      money(paid) +
      '.';
  }
  const choices = new Set([answer]);
  while (choices.size < 3) {
    const wrong = answer + integer(-3, 3) * difference;
    if (wrong >= 0) choices.add(wrong);
  }
  const values = [...choices];
  for (let i = 2; i > 0; i--) {
    const j = integer(0, i);
    [values[i], values[j]] = [values[j], values[i]];
  }
  return { text, hint, answer, format, values, step, level, route, leg };
}
