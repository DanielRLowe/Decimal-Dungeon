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
