const test = require('node:test');
const assert = require('node:assert/strict');
const { NATIONS, WIDTH, HEIGHT } = require('../web/campaign-data.js');
require('../web/atlas-ui/regions.js');
require('../web/atlas-ui/knoxville.js');

test('Cities and state outlines use the campaign coordinate system and playable nations', () => {
  const { regions, cities } = globalThis.AtlasRegions;
  const codes = new Set(NATIONS.map((n) => n.code));
  assert.deepEqual(new Set(cities.map((c) => c.code)), codes);
  for (const p of [...regions, ...cities]) {
    assert.ok(codes.has(p.code) && p.name);
    assert.ok(p.x >= 0 && p.y >= 0 && p.x <= WIDTH && p.y <= HEIGHT, p.name);
  }
  for (const r of regions) assert.match(r.path, /^M[0-9.]+,[0-9.]+/);
  const us = regions.filter((p) => p.code === 'USA');
  assert.equal(us.length, 51);
  const knox = cities.find((p) => p.name === 'Knoxville' && p.code === 'USA');
  assert.equal(knox.region, 'Tennessee');
  assert.ok(us.some((r) => r.name === knox.region));
});

test('Knoxville includes street geometry, water, building footprints and the featured landmarks', () => {
  const { bounds, poi, buildings, land, roads } = globalThis.KnoxvilleMap;
  const [l, t, r, b] = bounds;
  for (const name of [
    'Market Square',
    'Sunsphere',
    'Neyland Stadium',
    'Old City',
    'University of Tennessee, Knoxville',
    'Ijams Nature Center',
  ]) {
    const [x, y] = poi[name];
    assert.ok(x >= l && x <= r && y >= t && y <= b, name);
  }
  assert.ok(roads.some(([rank, name]) => rank >= 0 && name === 'South Gay Street'));
  assert.ok(roads.some(([, name]) => name === 'Tennessee River'));
  assert.ok(land.some(([kind]) => kind === 'water'));
  assert.ok(buildings.length > 6000);
  for (const [height, ...rings] of buildings) {
    assert.ok(height >= 0 && rings.length);
    for (const line of rings)
      assert.ok(line.length >= 6 && line.length % 2 === 0 && line.every(Number.isFinite));
  }
});
