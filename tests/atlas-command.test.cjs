const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../web/strategy.js');
const { NATIONS } = require('../web/campaign-data.js');
const { create: makeClock } = require('../atlas/playtime.cjs');
const [mex, usa, can, gtm, cub] = ['MEX', 'USA', 'CAN', 'GTM', 'CUB'].map(
  (c) => NATIONS.find((n) => n.code === c).id,
);
const clone = (o) => JSON.parse(JSON.stringify(o));
const unit = (id, country = mex, type = 'infantry') => ({ id, country, type, owner: 0, move: null });

test('one slider handles four types across 1,003 units without losing individual IDs', async () => {
  const { portionSize, mixOrder, makePool } = await import('../atlas/portions.mjs');
  const units = Array.from({ length: 1003 }, (_, i) =>
    unit(i + 1, i % 2 ? usa : mex, i < 702 ? 'infantry' : i < 853 ? 'tank' : i < 953 ? 'jet' : 'ship'),
  );
  const trip = {
    options: new Map(units.slice(0, 953).map((u) => [u.id, { days: u.country === usa ? 2 : 1 }])),
  };
  const before = clone(units);
  const pool = makePool(units, [], new Set(), trip, 'jet');
  const eligible = pool.scope(null, true);
  assert.equal(eligible.length, 953);
  const sequence = mixOrder(eligible);
  assert.equal(new Set(sequence).size, 953);
  assert.ok(sequence.every((i) => i <= 953));
  assert.deepEqual(
    [0, 25, 50, 75, 100].map((n) => portionSize(953, n)),
    [0, 238, 477, 715, 953],
  );
  assert.deepEqual(
    [0, 25, 50, 75, 100].map((n) => portionSize(1, n)),
    [0, 1, 1, 1, 1],
  );
  const half = sequence.slice(0, portionSize(eligible.length, 50));
  for (const type of ['infantry', 'tank', 'jet', 'ship']) {
    const typeIds = eligible.filter((u) => u.type === type).map((u) => u.id);
    assert.deepEqual(
      half.filter((id) => typeIds.includes(id)),
      typeIds.slice(0, Math.round(typeIds.length / 2)),
    );
  }
  assert.ok(pool.scope(usa, true).every((u) => u.country === usa));
  assert.deepEqual(pool.scope(gtm, true), []);
  assert.deepEqual(units, before);
});

test('only reachable spares are offered by default, including at a threatened border', async () => {
  const { makePool, suggestion } = await import('../atlas/portions.mjs');
  const troops = [
    unit(1),
    unit(2),
    unit(3, usa),
    unit(4, usa),
    unit(5, gtm),
    unit(6, gtm),
    unit(7, mex, 'jet'),
    { ...unit(8), owner: 1 },
    { ...unit(9), move: {} },
    { ...unit(10), transit: true },
  ];
  const pool = makePool(
    troops,
    [{ id: usa, due: 4 }, { id: mex }, { id: gtm }],
    new Set([2]),
    { options: new Map(troops.slice(0, 7).map((u) => [u.id, { days: u.type === 'jet' ? 1 : 2 }])) },
    'jet',
  );
  assert.deepEqual(
    pool.scope(null, true).map((u) => u.id),
    [7, 1, 5],
  );
  assert.deepEqual(
    pool.scope(mex, false).map((u) => u.id),
    [7, 1, 2],
  );
  assert.deepEqual(pool.scope(usa, true), []);
  const state = { day: 2, warnings: [{ target: usa, due: 3 }] };
  const strategy = { previewOrder: () => ({ ok: true, battle: { theirs: 5 } }) };
  assert.deepEqual(suggestion(state, usa, pool, strategy), [7]);
  assert.deepEqual(suggestion(state, usa, pool, strategy, gtm), []);
  assert.deepEqual(suggestion(state, can, pool, strategy, gtm), [5]);
});

async function resolve(s, days) {
  const { safeHistory, entry } = await import('../atlas/chronicle.mjs');
  const baseline = clone(s);
  const records = [];
  const report = S.tick(s, days, (e) => records.push(entry(e)));
  assert.deepEqual(S.tick(baseline, days), report);
  assert.deepEqual(baseline, s);
  assert.ok(S.valid(s));
  assert.deepEqual(safeHistory(clone(records), s), records);
  assert.equal(records.length, 1);
  return records[0];
}
test('replays record the actual units at the flag and never change combat rolls', async () => {
  const { cast, MAX_SCENES, safeHistory } = await import('../atlas/chronicle.mjs');
  const s = S.create(mex);
  const owner = s.owners[can];
  s.owners[usa] = owner;
  s.units.push({ ...unit(s.nextUnit++, usa, 'jet'), owner });
  const plan = S.order(s, S.readyUnits(s), usa, 'match');
  assert.ok(plan.ok, plan.reason);
  const record = await resolve(s, plan.days);
  assert.equal(record.kind, 'attack');
  assert.equal(record.owner, owner);
  assert.deepEqual(record.us, [2, 1, 0, 0]);
  assert.deepEqual(record.them, [0, 0, 1, 0]);
  assert.equal(record.won, s.owners[usa] === 0);
  assert.equal(record.country, usa);
  assert.deepEqual(
    safeHistory(
      [
        null,
        { ...record, country: -2 },
        { ...record, us: [] },
        { ...record, owner: 0 },
        { ...record, day: 100000 },
        { ...record, lost: 4 },
        { ...record, them: [0, '1', 2, 3] },
      ],
      s,
    ),
    [],
  );
  assert.equal(safeHistory(Array(45).fill(record), s).length, MAX_SCENES);
  assert.deepEqual(cast([4000, 10, 1, 1]), [7, 1, 1, 1]);
  assert.deepEqual(cast([1, 0, 1, 0]), [1, 0, 1, 0]);
  assert.deepEqual(cast([0, 0, 0, 0]), [0, 0, 0, 0]);
});

test('peaceful arrivals have no invented opponent and sea crossings retain the correct scene', async () => {
  for (const destination of [gtm, cub]) {
    const s = S.create(mex);
    const plan = S.order(s, [1, 2], destination, 'arrival');
    assert.ok(plan.ok, plan.reason);
    const record = await resolve(s, plan.days);
    assert.equal(record.owner, -1);
    assert.deepEqual(record.them, [0, 0, 0, 0]);
    assert.equal(record.water, destination === cub);
    assert.equal(record.won, true);
  }
});

test('a challenged border gets a replay for both holding it and losing it', async () => {
  for (const held of [false, true]) {
    const s = S.create(mex);
    const owner = s.owners[can];
    s.owners[usa] = 0;
    if (held) s.units.find((u) => u.id === 1).country = usa;
    s.warnings = [{ owner, target: usa, due: s.day + 1 }];
    const r = await resolve(s, 1);
    assert.equal(r.kind, 'defense');
    assert.equal(r.won, held);
    assert.equal(r.country, usa);
    assert.equal(r.us[0], Number(held));
    assert.ok(r.them.some((n) => n > 0));
    assert.equal(s.owners[usa] === 0, held);
  }
});

test('Aurora is a bounded, optional part of the save and refuels only on campaign days', async () => {
  const { readySky, refuel, deliver } = await import('../atlas/skyship.mjs');
  const s = S.create(mex);
  const ship = readySky(s);
  assert.equal(ship.fuel, 1);
  assert.deepEqual(readySky(s, { ...ship, ports: [mex, mex] }), ship);
  const before = clone(s);
  assert.equal(deliver(s, ship, gtm, 'festival', S), null);
  assert.equal(deliver(s, ship, mex, 'builders', S), null);
  assert.equal(deliver(s, ship, mex, 'airlift', S), null);
  assert.deepEqual(s, before);
  assert.equal(ship.trips, 0);
  assert.ok(deliver(s, ship, mex, 'festival', S));
  assert.equal(s.countries[mex].happiness, before.countries[mex].happiness + 20);
  assert.equal(ship.fuel, 0);
  assert.equal(deliver(s, ship, mex, 'festival', S), null);
  assert.deepEqual(readySky(s, clone(ship)), ship);
  assert.equal(refuel(s, ship), false);
  S.tick(s, 12);
  assert.equal(refuel(s, ship), true);
  assert.equal(refuel(s, ship), false);
  assert.equal(ship.fuel, 1);
  assert.ok(S.valid(s));
  ship.station = gtm;
  refuel(s, ship);
  assert.equal(ship.station, mex);
  assert.equal(refuel({ ...s, day: s.day + 120 }, ship), true);
  assert.equal(ship.fuel, 2);
});
test('builder cargo saves days without finishing immediately, and airlift moves existing groups', async () => {
  const { deliver, readySky, capacity } = await import('../atlas/skyship.mjs');
  const s = S.create(mex);
  s.owners[gtm] = 0;
  s.owners[usa] = 0;
  const ship = readySky(s);
  assert.ok(S.build(s, mex, 'city').ok);
  const q = s.countries[mex].queue;
  const before = q.days;
  assert.ok(deliver(s, ship, mex, 'builders', S));
  assert.equal(q.days, before - 2);
  ship.fuel = 2;
  const ids = S.readyUnits(s);
  assert.ok(deliver(s, ship, gtm, 'airlift', S));
  assert.deepEqual(S.readyUnits(s), ids);
  assert.equal(s.units.filter((u) => u.owner === 0 && u.country === gtm).length, 1);
  assert.ok(deliver(s, ship, usa, 'festival', S));
  assert.equal(capacity(ship), 3);
  assert.deepEqual(ship.ports, [mex, gtm, usa]);
  assert.ok(S.valid(s));
  assert.deepEqual(readySky(s, clone(ship)), ship);
});

test('every Sky Mail flight has three cities, distinct choices, a retry and a single fuel award', async () => {
  const { readySky, skyQuestion, earnStamp } = await import('../atlas/skyship.mjs');
  const s = S.create(mex);
  for (let level = 0; level < 3; level++) {
    const ship = { ...readySky(s), level };
    for (let flight = 0; flight < 60; flight++) {
      let route;
      for (let stop = 0; stop < 3; stop++) {
        const q = skyQuestion(ship, mex, NATIONS.length);
        if (!stop) route = q.route;
        assert.deepEqual(q.route, route);
        assert.equal(new Set([...q.route, mex]).size, 4);
        assert.equal(q.leg, stop);
        assert.equal(new Set(q.values.map(q.format)).size, 3);
        assert.ok(q.values.includes(q.answer));
        const old = clone(ship);
        assert.equal(earnStamp(ship, q, -1), null);
        assert.deepEqual(ship, old);
        assert.deepEqual(earnStamp(ship, q, q.answer), {
          finished: stop === 2,
          reward: stop === 2 && !flight,
        });
        assert.equal(earnStamp(ship, q, q.answer), null);
      }
      assert.equal(ship.fuel, 2);
    }
  }
});
test('turning math off leaves a due break untouched for when the parent turns it back on', () => {
  const saved = { id: '154', version: 1, cycle: 3, solved: 0, used: 900000 };
  const clock = makeClock(
    {},
    () => {
      throw Error('Unexpected credit');
    },
    clone(saved),
    false,
  );
  assert.equal(clock.locked, false);
  assert.equal(clock.credit(clock.id), false);
  assert.equal(clock.advance(1000, true), false);
  assert.deepEqual(clock.snapshot(), saved);
  assert.equal(makeClock({}, () => '', clock.snapshot()).locked, true);
});

test('two fingers pan, pinch is incremental and anchored, and a twist has a dead zone', async () => {
  const { bindNavigation, extent } = await import('../atlas/navigation.mjs');
  const surface = new EventTarget(),
    events = [];
  surface.getBoundingClientRect = () => ({ left: 10, top: 20, height: 360, width: 500 });
  let mode = 'trackpad';
  bindNavigation(surface, {
    mode: () => mode,
    pan: (...p) => events.push(['pan', ...p]),
    turn: (...p) => events.push(['turn', ...p]),
    zoom: (...p) => events.push(['zoom', ...p]),
  });
  const send = (type, props) =>
    surface.dispatchEvent(
      Object.assign(
        new Event(type, { cancelable: true }),
        { deltaX: 0, deltaY: 0, clientX: 100, clientY: 60 },
        props,
      ),
    );
  send('wheel', { deltaX: 8, deltaY: -13 });
  send('gesturestart', { scale: 1, rotation: 0 });
  send('gesturechange', { scale: 2, rotation: 5 });
  send('wheel', { ctrlKey: true, deltaY: 30 });
  send('gesturechange', { scale: 1.5, rotation: 16 });
  send('gestureend', {});
  assert.deepEqual(events, [
    ['pan', 8, -13],
    ['zoom', 2, 90, 40],
    ['zoom', 0.75, 90, 40],
    ['turn', (10 * Math.PI) / 180, 0, 90, 40],
  ]);
  send('wheel', { ctrlKey: true, deltaY: -50 });
  assert.ok(events.at(-1)[1] > 1);
  mode = 'mouse';
  send('wheel', { deltaY: 100 });
  assert.ok(events.at(-1)[1] < 1);
  assert.deepEqual(
    extent([
      [3, 50],
      [993, 120],
      [995, 60],
    ]),
    { x: 998, y: 85, w: 10, h: 70 },
  );
});

test('choosing a share before a destination rebalances only the original eligible units', async () => {
  const { mapPortion } = await import('../atlas/portions.mjs');
  const s = S.create(mex);
  for (let i = 0; i < 9; i++) s.units.push(unit(s.nextUnit++, mex, i < 5 ? 'ship' : 'jet'));
  const allowed = s.units.filter((u) => u.owner === 0 && u.id !== 1).map((u) => u.id);
  const full = mapPortion(s, allowed, null, 50, S);
  assert.equal(full.total, 11);
  assert.equal(full.ids.length, 6);
  const land = mapPortion(s, allowed, gtm, 50, S);
  assert.equal(land.total, 6);
  assert.equal(land.ids.length, 3);
  assert.ok(land.ids.every((id) => id !== 1 && s.units.find((u) => u.id === id).type !== 'ship'));
  const coast = mapPortion(s, allowed, cub, 50, S);
  assert.equal(coast.ids.length, 6);
  assert.ok(!coast.ids.includes(1));
  assert.equal(mapPortion(s, allowed, can, 50, S).total, 0);
});

test('empire lettering joins contiguous land without crossing a sea link or a revolt', async () => {
  const { domains } = await import('../atlas/dominions.mjs');
  const lands = Array.from({ length: 4 }, (_, id) => ({
    id,
    x: 35 + 30 * id,
    y: 30,
    neighbors: [id - 1, id + 1].filter((n) => n >= 0 && n < 4),
    seaNeighbors: [[], [], [3], [2]][id],
  }));
  const s = { countries: lands.map(() => ({ rebels: 0 })), owners: [0, 0, 0, 0] };
  const shapes = lands.map(() => ({ size: 22 }));
  const at = (x, y) => (y > 10 && y < 50 && x >= 20 && x < 140 ? Math.floor((x - 20) / 30) : -1);
  const names = domains(lands, s, shapes, at);
  assert.equal(names.size, 3);
  assert.equal(names.get(0), names.get(2));
  assert.ok(!names.has(3));
  assert.ok(
    names
      .get(0)
      .guide.slice(0, 2)
      .every((p) => [0, 1, 2].includes(at(...p))),
  );
  s.countries[1].rebels = 2;
  assert.equal(domains(lands, s, shapes, at).size, 0);
  s.countries[1].rebels = 0;
  s.owners[1] = 1;
  assert.equal(domains(lands, s, shapes, at).size, 0);
});

test('journeys collect multiple routes per destination and retain the actual scheduled arrival', async () => {
  const { journeys, remainingPaths } = await import('../atlas/journeys.mjs');
  const s = S.create(mex);
  s.owners[usa] = 0;
  s.units.push(unit(s.nextUnit++, usa, 'jet'));
  const result = S.order(s, S.readyUnits(s), gtm, 'travel');
  assert.ok(result.ok);
  const trips = journeys(s, S);
  const grouped = trips.get(gtm);
  assert.equal(trips.size, 1);
  assert.equal(grouped.arrival, s.day + result.days);
  assert.equal(grouped.total, 4);
  assert.deepEqual(grouped.counts, { infantry: 2, tank: 1, jet: 1 });
  assert.equal(grouped.attack, true);
  assert.ok(remainingPaths(grouped).some((pair) => pair[1] === gtm));
  S.tick(s, result.days);
  assert.equal(journeys(s, S).size, 0);
  assert.equal(s.owners[gtm], 0);
  const friend = S.order(s, S.readyUnits(s), usa, 'return');
  assert.ok(friend.ok);
  const homeward = journeys(s, S).get(usa);
  assert.equal(homeward.attack, false);
  assert.equal(homeward.arrival, s.day + friend.days);
  assert.ok(homeward.next.size);
  S.tick(s, friend.days);
  assert.equal(journeys(s, S).size, 0);
});

test('imported replays cannot introduce arbitrary practice options or cause a victory', async () => {
  const { safeHistory } = await import('../atlas/chronicle.mjs');
  const s = S.create(mex);
  const item = {
    country: usa,
    day: 1,
    owner: -1,
    water: false,
    kind: 'attack',
    won: false,
    us: [2, 0, 0, 0],
    them: [0, 0, 0, 0],
    lost: 1,
    enemyLost: 0,
  };
  const [out] = safeHistory([{ ...item, drill: true, preview: true, matches: [['unrelated markup']] }], s);
  assert.deepEqual(out, item);
});

function centralAmerica() {
  const s = S.create(mex, 432);
  for (const code of ['GTM', 'USA', 'HND', 'BLZ', 'SLV'])
    s.owners[NATIONS.find((n) => n.code === code).id] = 0;
  s.points = 450;
  S.upgrade(s);
  return s;
}
test('a rail goal requires three completed land neighbors and pays exactly once', () => {
  const s = S.create(mex);
  assert.equal(S.chooseProject(s, 'rail').ok, false);
  for (const code of ['GTM', 'CUB', 'HTI', 'JAM']) s.owners[NATIONS.find((n) => n.code === code).id] = 0;
  for (const i of [mex, gtm, cub]) s.countries[i].built.push('rail');
  assert.ok(S.chooseProject(s, 'rail').ok);
  assert.equal(S.greatProjects(s)[0].current, 2);
  assert.equal(s.ambition, 'rail');
  s.owners[usa] = 0;
  assert.ok(S.build(s, usa, 'rail').ok);
  S.tick(s, 5);
  assert.ok(S.valid(s));
  assert.equal(S.greatProjects(s)[0].current, 2);
  const prior = clone(s);
  delete prior.ambition;
  S.tick(prior);
  S.tick(s);
  assert.equal(s.ambition, undefined);
  assert.equal(S.influenceIncome(s), S.influenceIncome(prior) + 1);
  assert.equal(S.greatProjects(s)[0].done, true);
  const after = clone(s);
  assert.equal(S.chooseProject(s, 'rail').ok, false);
  assert.equal(S.chooseProject(s, 'toString').ok, false);
  assert.deepEqual(s, after);
  s.owners[usa] = -1;
  assert.equal(S.greatProjects(s)[0].connected, false);
  assert.equal(S.influenceIncome(s), S.influenceIncome({ ...s, medals: prior.medals }) + 1);
});
test('Great Projects count old buildings and switching priorities keeps all sites and queues', () => {
  const s = centralAmerica();
  const [rail, college] = S.greatProjects(s);
  assert.equal(rail.plan.length, 3);
  assert.equal(college.plan.length, 2);
  for (const [a, b] of [
    [0, 1],
    [1, 2],
  ])
    assert.ok(!S.waterLink(rail.plan[a].id, rail.plan[b].id));
  assert.ok(S.chooseProject(s, 'rail').ok);
  const first = rail.plan[0].id;
  assert.ok(S.build(s, first, 'rail').ok);
  const prior = clone(s.countries);
  assert.ok(S.chooseProject(s, 'university').ok);
  assert.deepEqual(s.countries, prior);
  for (const { id } of college.plan) s.countries[id].built.push('university');
  const before = S.income(s);
  const points = s.points;
  assert.ok(S.chooseProject(s, 'university').earned);
  assert.equal(points, s.points);
  assert.equal(S.income(s), before + 2);
  assert.ok(S.valid(s));
  assert.equal(S.valid({ ...s, ambition: 'university' }), false);
  assert.equal(S.valid({ ...s, ambition: ['rail'] }), false);
  assert.equal(S.valid({ ...s, ambition: '__proto__' }), false);
  assert.ok(S.chooseProject(s, 'rail').ok);
  assert.ok(S.valid(clone(s)));
  assert.equal(S.income(clone(s)), before + 2);
  assert.equal(S.projects(s.countries[first])[0].key, 'rail');
});
test('project comparison uses actual order paths, including the construction wait and border timer', async () => {
  const { compareRoutes } = await import('../atlas/routes.mjs');
  const s = centralAmerica();
  const honduras = NATIONS.find((n) => n.code === 'HND').id;
  s.warnings.push({ owner: 1, target: honduras, due: s.day + 9 });
  const initial = clone(s);
  for (const key of ['rail', 'airport', 'harbor']) {
    const chart = compareRoutes(S, s, mex, key);
    assert.ok(chart.rows.length);
    const built = clone(s);
    built.countries[mex].built.push(key);
    const u = unit(700, mex, key === 'airport' ? 'jet' : 'infantry');
    built.units.push(u);
    const after = S.orderPaths(built, [700]).get(700).options;
    for (const row of chart.rows) {
      assert.deepEqual(after.get(row.to), row.trip);
      assert.ok(!row.was || row.was.days > row.trip.days);
      assert.equal(row.arrival, s.day + chart.ready + row.trip.days);
    }
    if (key === 'harbor') assert.ok(chart.rows.some((row) => !row.was));
    else {
      assert.equal(chart.rows[0].to, honduras);
      assert.equal(chart.rows[0].inTime, key === 'rail');
      assert.equal(chart.rows[0].trip.days, key === 'rail' ? 3 : 1);
    }
    assert.equal(compareRoutes(S, built, mex, key), null);
  }
  assert.deepEqual(s, initial);
  assert.ok(S.build(s, mex, 'rail').ok);
  s.countries[mex].queue.days = 2;
  assert.equal(compareRoutes(S, s, mex, 'rail').ready, 2);
  s.points = 0;
  assert.equal(compareRoutes(S, s, gtm, 'rail').rows[0].arrival, null);
  assert.equal(compareRoutes(S, s, can, 'rail'), null);
  assert.equal(compareRoutes(S, s, mex, 'industry'), null);
});
test('the passenger line follows the short arc at the date line and survives a coincident station', async () => {
  const { railLine, ride } = await import('../atlas/railway.mjs');
  const line = railLine([
    { x: 997, y: 120 },
    { x: 3, y: 120 },
    { x: 3, y: 120 },
  ]);
  assert.equal(line.length, 6);
  assert.equal(line.point(3).x, 0);
  for (let i = 0; i < 500; i++) {
    const train = ride(line, i * 0.1, 15);
    for (const p of [train.engine, train.car]) {
      assert.ok(p.x > 990 || p.x < 10);
      assert.ok(Number.isFinite(p.angle));
    }
  }
  assert.equal(
    railLine([
      { x: 1, y: 2 },
      { x: 1, y: 2 },
    ]),
    null,
  );
});

test('the campaign reel preserves real changes, handles old backups and bounds long histories', async () => {
  const { MAX_MAPS, recordMap, recoverMaps, timeline } = await import('../atlas/history.mjs');
  const s = S.create(mex, 11);
  const log = recoverMaps(s);
  assert.equal(log.length, 1);
  const first = clone(log[0]);
  recordMap(log, s);
  assert.deepEqual(log, [first]);
  s.day = 5;
  s.owners[usa] = 0;
  recordMap(log, s);
  s.owners[can] = 0;
  recordMap(log, s);
  assert.equal(log.length, 2);
  s.day = 7;
  const before = clone(s);
  const frames = timeline(log, s);
  assert.deepEqual(
    frames.map((f) => f.day),
    [1, 5, 7],
  );
  assert.deepEqual(frames[1].yours.map((c) => c.id).sort(), [usa, can].sort());
  assert.deepEqual(frames.at(-1).changes, []);
  assert.deepEqual(frames.at(-1).owners, s.owners);
  assert.equal(frames.at(-1).totals[0], S.total(s));
  assert.deepEqual(clone(s), before);
  const blank = recoverMaps(s);
  assert.deepEqual(recoverMaps(s, log), log);
  for (const bad of [
    null,
    [],
    {},
    [first],
    [first, first],
    [{ ...first, map: 'x' }],
    [{ ...log[1], day: s.day + 1 }],
    Array(MAX_MAPS + 1).fill(first),
  ])
    assert.deepEqual(recoverMaps(s, bad), blank);
  for (let step = 0; step < MAX_MAPS * 4; step++) {
    s.day++;
    s.owners[usa] = step % 2 ? 0 : -1;
    recordMap(log, s);
    assert.ok(log.length <= MAX_MAPS);
  }
  assert.deepEqual(log[0], first);
  assert.deepEqual(recoverMaps(s, log), log);
  assert.equal(log.at(-1).day, s.day);
  assert.deepEqual(timeline(log, s).at(-1).owners, s.owners);
});

test('a map route preview matches a new order without moving anything, even for a mixed army', async () => {
  const { travelTable, mapPortion } = await import('../atlas/portions.mjs');
  const s = S.create(mex, 124);
  s.owners[usa] = 0;
  s.points = 100000;
  for (const origin of [mex, usa]) {
    s.countries[origin].built = Object.keys(S.BUILDINGS);
    assert.equal(S.trainBatch(s, origin, { infantry: 350, tank: 75, jet: 50, ship: 25 }).ok, true);
  }
  const before = JSON.stringify(s);
  const basis = S.readyUnits(s);
  const list = S.orderTargets(s, basis);
  const moving = basis.slice(0, 9);
  for (const percent of [25, 50, 75, 100]) {
    const table = travelTable(s, moving, { basis, percent }, S);
    assert.deepEqual(table.targets, list);
    assert.equal(table.preview(-1), null);
    for (const target of list) {
      const { ids } = mapPortion(s, basis, target, percent, S);
      assert.deepEqual(table.preview(target), S.previewOrder(s, ids, target));
    }
  }
  const simple = travelTable(s, moving, null, S);
  for (const to of simple.targets) assert.deepEqual(simple.preview(to), S.previewOrder(s, moving, to));
  assert.equal(JSON.stringify(s), before);
});

test('camera follows the short arc and zooms out for long journeys without changing the final framing', async () => {
  const { cameraTrip } = await import('../atlas/navigation.mjs');
  const start = { x: 992, y: 250, scale: 8, az: 6.18, tilt: 0.4 };
  const end = { x: 8, y: 270, scale: 11, az: 0, tilt: 0.3 };
  assert.equal(cameraTrip(start, start, 1, 0), null);
  const crossing = cameraTrip(start, end, 1, 100);
  assert.deepEqual(crossing.at(81), start);
  const middle = crossing.at((100 + crossing.until) / 2);
  assert.ok(middle.x < 1 || middle.x > 999);
  assert.ok(middle.az > 6);
  assert.deepEqual(crossing.at(crossing.until), end);
  const target = { x: 473, y: 250, scale: 8, az: 0, tilt: 0 };
  const world = cameraTrip(start, target, 2, 0);
  assert.ok(world.at(world.until / 2).scale < 4);
  assert.ok(world.at(world.until / 2).scale >= 2);
  assert.deepEqual(world.at(world.until + 500), target);
});
