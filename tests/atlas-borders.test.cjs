const test = require('node:test');
const assert = require('node:assert/strict');
const base = require('../web/campaign-data.js');
const capitals = require('../web/capitals.js');
const B = require('../web/atlas-borders.js');
const S = require('../web/strategy.js');
const us = base.CAPITAL_ID;
const region = (name, code = 'USA') =>
  AtlasRegions.regions.findIndex((p) => p.name === name && p.code === code);
const tennessee = {
  source: 'USA',
  regions: [region('Tennessee')],
  name: 'Tennessee',
  capital: 'Knoxville',
  color: '#fc8414',
};
const territory = (name) => ({
  name,
  capital: 'Island City',
  color: '#6699ff',
  territory: B.territories.findIndex((t) => t.name === name),
});

function checkGraph({ board, capitals }) {
  const seen = new Set([us]);
  for (const id of seen) {
    const n = board.NATIONS[id];
    const cap = capitals.get(id);
    assert.ok(capitals.containsPoint(id, cap.x, cap.y), n.name);
    for (const i of n.neighbors) {
      assert.notEqual(i, id);
      assert.ok(board.NATIONS[i].neighbors.includes(id), n.name);
      assert.equal(n.seaNeighbors.includes(i), board.NATIONS[i].seaNeighbors.includes(id));
      seen.add(i);
    }
  }
  assert.equal(seen.size, board.NATIONS.length);
}
test('A split moves the land, capital, cities and region, while the original game stays playable', () => {
  const b = B.compile([tennessee]),
    n = b.board.NATIONS.at(-1);
  assert.equal(n.parent, us);
  assert.equal(n.name, 'Tennessee');
  assert.equal(n.id, base.NATIONS.length);
  assert.match(n.flag, /^data:image\/svg\+xml/);
  const knox = b.places.cities.find((c) => c.name === 'Knoxville');
  assert.equal(knox.code, n.code);
  assert.equal(knox.originalCode, 'USA');
  assert.equal(b.places.regions[tennessee.regions[0]].code, n.code);
  assert.equal(b.capitals.get(n.id).x, knox.x);
  assert.ok(b.capitals.containsPoint(n.id, knox.x, knox.y));
  assert.ok(!b.capitals.containsPoint(us, knox.x, knox.y));
  assert.ok(capitals.containsPoint(us, knox.x, knox.y));
  assert.deepEqual(n.neighbors, [us]);
  assert.equal(base.NATIONS.length, 195);
  assert.equal(B.compile().board, base);
  checkGraph(b);
  const game = S.forBoard(b.board, b.capitals),
    s = game.create(n.id);
  assert.ok(game.valid(s));
  assert.equal(s.factions[0].color, tennessee.color);
  assert.ok(game.frontier(s).includes(us));
  game.tick(s, 90);
  assert.ok(game.valid(s));
  assert.ok(!S.valid(s));
});
test('Custom polygons are clipped at land boundaries, relocate affected capitals and can be restored', () => {
  const { x, y } = capitals.get(us);
  const design = [
    {
      ...tennessee,
      regions: undefined,
      points: [
        [x - 0.65, y - 0.4],
        [x + 8, y - 0.4],
        [x + 8, y + 0.6],
        [x - 0.65, y + 0.6],
      ],
    },
  ];
  const b = B.compile(design),
    n = b.board.NATIONS.at(-1);
  assert.ok(b.capitals.containsPoint(n.id, x, y));
  assert.ok(!b.capitals.containsPoint(us, x, y));
  assert.ok(!b.capitals.containsPoint(n.id, x + 7.9, y));
  checkGraph(b);
  assert.equal(b.worldKey, B.compile(JSON.parse(JSON.stringify(b.design))).worldKey);
  assert.notEqual(b.worldKey, B.worldKey);
  assert.equal(B.compile([]).worldKey, 'atlas-command.world.v1');
  assert.deepEqual(B.compile([]).capitals.get(us), capitals.get(us));
});
test('Multiple regions, optional territories and water crossings create a connected map', () => {
  const b = B.compile([
    { ...tennessee, regions: [region('Tennessee'), region('Kentucky')] },
    territory('Taiwan'),
    territory('Kosovo'),
  ]);
  checkGraph(b);
  assert.ok(b.board.NATIONS.at(-2).seaNeighbors.length > 0);
  assert.ok(b.board.NATIONS.at(-1).neighbors.some((i) => b.board.NATIONS[i].code === 'SRB'));
  assert.ok(b.board.landPath.length < base.landPath.length);
  assert.ok(B.matches([]));
  assert.ok(B.matches(undefined));
  assert.ok(!B.matches(b.design));
  const c = B.compile([{ ...tennessee, regions: [region('Texas')] }]);
  assert.ok(c.board.NATIONS.at(-1).neighbors.some((i) => c.board.NATIONS[i].code === 'MEX'));
});
test('Every remaining Natural Earth outline can become a selectable country', () => {
  assert.equal(B.territories.map((t) => t.path).join(''), base.landPath);
  for (const { name } of B.territories) {
    const b = B.compile([territory(name)]),
      country = b.board.NATIONS.at(-1);
    assert.ok(country.neighbors.length, name);
    assert.ok(b.capitals.containsPoint(country.id, country.x, country.y), name);
  }
});
test('Reject imported bad geography before changing a running campaign', () => {
  for (const arg of [
    null,
    {},
    [null],
    [{ ...tennessee, source: 'XXX' }],
    [{ ...tennessee, color: '<svg>' }],
    [{ ...tennessee, name: '<b>' }],
    [{ ...tennessee, name: 'Mexico' }],
    [tennessee, { ...tennessee, name: 'Other' }],
    [{ ...tennessee, regions: [region('Québec', 'CAN')] }],
    [{ ...tennessee, regions: [], points: [] }],
    [
      {
        ...tennessee,
        regions: null,
        points: [
          [2, 3],
          [1, 2],
          [Infinity, 4],
        ],
      },
    ],
    [
      {
        ...tennessee,
        regions: null,
        points: [
          [2, 3],
          [1, 2],
          [3, 1],
        ],
      },
    ],
    [
      {
        ...tennessee,
        regions: null,
        points: [
          [0, 0],
          [1000, 0],
          [1000, 540],
          [0, 540],
        ],
      },
    ],
    [territory('Unknown')],
  ])
    assert.throws(() => B.compile(arg));
  assert.equal(B.compile().worldKey, B.worldKey);
});

test('Activating a map persists its recipe separately from both world saves, and survives a browser reload', () => {
  const { readFileSync } = require('node:fs');
  const { runInNewContext } = require('node:vm');
  const code = readFileSync(require.resolve('../web/atlas-borders.js'), 'utf8');
  const entries = new Map([[B.worldKey, 'original game']]);
  function boot() {
    const ctx = {
      DungeonCampaign: base,
      DungeonCapitals: capitals,
      AtlasRegions: globalThis.AtlasRegions,
      polygonClipping: require('../web/atlas-clip.js'),
      localStorage: { getItem: (k) => entries.get(k), setItem: (k, v) => entries.set(k, v) },
    };
    runInNewContext(code, ctx);
    return ctx;
  }
  const custom = { ...territory('Taiwan'), capital: 'Taipei' };
  const initial = boot().AtlasBorders;
  const switched = initial.activate([custom]);
  const resumed = boot();
  assert.equal(switched.worldKey, resumed.AtlasBorders.worldKey);
  assert.equal(resumed.DungeonCampaign.NATIONS.length, 196);
  const city = resumed.AtlasRegions.cities.find((c) => c.name === 'Taipei');
  assert.equal(city.code, resumed.DungeonCampaign.NATIONS.at(-1).code);
  assert.equal(resumed.DungeonCapitals.get(195).x, city.x);
  entries.set(switched.worldKey, 'custom game');
  resumed.AtlasBorders.activate([]);
  assert.equal(boot().DungeonCampaign, base);
  assert.equal(entries.get(boot().AtlasBorders.worldKey), 'original game');
  boot().AtlasBorders.activate([custom]);
  assert.equal(entries.get(boot().AtlasBorders.worldKey), 'custom game');
});

test('a land exchange changes cities, regions and usable borders without adding phantom countries', () => {
  const transfer = { source: 'USA', into: 'MEX', regions: [region('Texas')] };
  const b = B.compile([transfer, tennessee, territory('Taiwan')]);
  assert.equal(b.board.NATIONS.length, base.NATIONS.length + 2);
  assert.equal(b.board.NATIONS.at(-2).name, 'Tennessee');
  assert.equal(b.board.NATIONS.at(-1).code, 'X02');
  assert.equal(b.places.cities.find((p) => p.name === 'Taipei').code, 'X02');
  assert.equal(b.places.regions[region('Texas')].code, 'MEX');
  const dallas = b.places.cities.find((c) => c.name === 'Dallas' && c.originalCode === 'USA');
  assert.equal(dallas.code, 'MEX');
  const mexico = b.board.NATIONS.find((n) => n.code === 'MEX');
  assert.ok(b.capitals.containsPoint(mexico.id, dallas.x, dallas.y));
  assert.ok(!b.capitals.containsPoint(us, dallas.x, dallas.y));
  assert.equal(AtlasRegions.regions[region('Texas')].code, 'USA');
  assert.equal(B.compile(b.design).worldKey, b.worldKey);
  checkGraph(b);
  const rules = S.forBoard(b.board, b.capitals);
  const s = rules.create(mexico.id);
  rules.tick(s, 80);
  assert.ok(rules.valid(s));
  const maine = B.compile([{ source: 'USA', into: 'CAN', regions: [region('Maine')] }]);
  checkGraph(maine);
  for (const into of ['USA', 'BHS', 'AUS', 'X01', null, {}, false])
    assert.throws(() => B.compile([{ ...transfer, into }]));
  assert.throws(() => B.compile([{ ...transfer, territory: 1 }]));
});

test('a freehand border moves an existing capital, leaves the source playable and accepts only safe flag designs', () => {
  const { x, y } = capitals.get(us);
  const target = B.compile([
    {
      source: 'USA',
      into: 'CAN',
      points: [
        [x - 1, y - 1],
        [x + 1, y - 1],
        [x + 1, y + 1],
        [x - 1, y + 1],
      ],
    },
  ]);
  assert.equal(target.board.NATIONS.length, 195);
  assert.ok(!target.capitals.containsPoint(us, x, y));
  assert.ok(target.capitals.containsPoint(target.board.NATIONS.find((n) => n.code === 'CAN').id, x, y));
  checkGraph(target);
  const legacy = B.compile([tennessee]);
  assert.equal(legacy.worldKey, 'atlas-command.world.v1.z105q2-4p1wcs');
  assert.equal(B.compile([{ ...tennessee, pattern: 0 }]).worldKey, legacy.worldKey);
  const star = B.compile([{ ...tennessee, pattern: 4 }]);
  assert.notEqual(star.board.NATIONS.at(-1).flag, legacy.board.NATIONS.at(-1).flag);
  assert.equal(B.compile(star.design).worldKey, star.worldKey);
  for (const pattern of ['<svg>', -1, 5, 0.5, 'constructor'])
    assert.throws(() => B.compile([{ ...tennessee, pattern }]));
});

test('a campaign copy preserves a traveling team, money, older snapshots and the untouched original', async () => {
  const { campaignCopy } = await import('../atlas/map-copy.mjs');
  const { recordMap, recoverMaps } = await import('../atlas/history.mjs');
  const id = (code) => base.NATIONS.find((n) => n.code === code).id;
  const s = S.create(id('MEX'));
  assert.ok(S.saveSquad(s, 'Sky Team', [1, 2]).ok);
  assert.ok(S.order(s, [1, 2], id('GTM'), 'trip').ok);
  const world = { campaign: '1', s, selected: s.home, mapLog: [], historyLog: [], ship: { fuel: 1 } };
  recordMap(world.mapLog, s);
  const original = structuredClone(world);
  const target = B.compile([tennessee]);
  const copy = campaignCopy(world, target, [], S, 195, '2');
  assert.deepEqual(world, original);
  assert.equal(copy.campaign, '2');
  assert.equal(copy.selected, 195);
  assert.equal(copy.s.owners[195], -1);
  assert.equal(copy.s.influence, s.influence);
  assert.deepEqual(copy.s.attacks, s.attacks);
  assert.deepEqual(copy.s.squads, s.squads);
  assert.equal(copy.mapLog[0].map, world.mapLog[0].map + '0');
  assert.deepEqual(recoverMaps(copy.s, copy.mapLog), copy.mapLog);
  const rules = S.forBoard(target.board, target.capitals);
  assert.ok(rules.valid(copy.s));
  rules.tick(copy.s, 2);
  assert.equal(copy.s.owners[id('GTM')], 0);
  assert.ok(rules.valid(copy.s));
  assert.deepEqual(world, original);
  assert.equal(campaignCopy(copy, B.compile(), target.design, rules, 0, '3'), null);
  assert.equal(campaignCopy(copy, B.compile([territory('Taiwan')]), target.design, rules, 0, '3'), null);
});

test('new copies never replace another map save and a failed switch rolls back the partial copy', (t) => {
  const existing = global.localStorage;
  t.after(() => {
    if (existing === undefined) delete global.localStorage;
    else global.localStorage = existing;
  });
  const entries = new Map([[B.worldKey, 'original']]);
  const key = 'atlas-command.borders.v1';
  let full = true;
  global.localStorage = {
    getItem: (k) => entries.get(k) ?? null,
    setItem(k, v) {
      if (full && k === key) throw new Error('out of space');
      entries.set(k, v);
    },
    removeItem: (k) => entries.delete(k),
  };
  const design = [territory('Taiwan')];
  assert.throws(() => B.activate(design, { copy: 1 }), /out of space/);
  assert.equal(entries.size, 1);
  full = false;
  const a = B.activate(design, { copy: 1 });
  assert.throws(() => B.activate(design, { copy: 2 }), /already has a save/);
  const b = B.activate([territory('Greenland')]);
  B.activate([]);
  const maps = JSON.parse(entries.get(key));
  assert.equal(B.compile(maps.previous).worldKey, b.worldKey);
  assert.equal(B.compile(maps.library[0]).worldKey, a.worldKey);
  assert.equal(entries.get(B.worldKey), 'original');
  assert.deepEqual(JSON.parse(entries.get(a.worldKey)), { copy: 1 });
});
