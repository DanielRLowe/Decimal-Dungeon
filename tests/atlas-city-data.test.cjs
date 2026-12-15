const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { NATIONS } = require('../web/campaign-data.js');
const capitals = require('../web/capitals.js');
const featured = require('../scripts/featured-capitals.json');
const centers = require('../scripts/capital-centers.json');

const web = path.join(__dirname, '../web');
const cities = path.join(web, 'atlas-ui/cities');

// Read the payload of one classic script at a time. Do not cache hundreds
// of city objects in the test runner or execute geographical data as code.
function city(code) {
  const script = readFileSync(path.join(cities, code + '.js'), 'utf8').trim();
  const prefix = script.match(/^\/\*[^]*?\*\/\s*globalThis\.AtlasCityData\s*=\s*/);
  assert.ok(prefix && script.endsWith(';'), code + ' must publish a single local city payload');
  return JSON.parse(script.slice(prefix[0].length, -1));
}

test('Offline map files cover the original roster and stay out of the startup page', () => {
  const html = readFileSync(path.join(web, 'atlas.html'), 'utf8');
  assert.doesNotMatch(html, /atlas-ui\/(?:cities\/|knoxville\.js)/i);
  assert.equal(NATIONS.length, 195);
  assert.deepEqual(
    readdirSync(cities)
      .filter((f) => f.endsWith('.js'))
      .sort(),
    NATIONS.map((n) => n.code + '.js').sort(),
  );
  assert.ok(
    readFileSync(path.join(web, 'atlas-ui/knoxville.js'), 'utf8').includes('globalThis.KnoxvilleMap='),
  );
});

function validLine(line, min) {
  return Array.isArray(line) && line.length >= min && line.length % 2 === 0 && line.every(Number.isFinite);
}
const validPolygon = (shape) => shape.length > 1 && shape.slice(1).every((ring) => validLine(ring, 6));
test('Capital maps match their country, center, usable street geometry and building footprints', () => {
  for (const { code, id } of NATIONS) {
    const d = city(code);
    const capital = capitals.get(id);
    assert.equal(d.code, code);
    assert.equal(d.name, capital.name, code);
    assert.equal(d.featured, Object.hasOwn(featured, code), code);
    const origin = featured[code]?.center ||
      centers[code] || [capital.x * 0.36 - 180, 85 - (capital.y * 152) / 540];
    assert.ok(
      d.center.length === 2 && d.center.every((v, i) => Math.abs(v - origin[i]) < 1e-6),
      code + ' center',
    );
    const [l, t, r, b] = d.bounds;
    assert.ok(l < 0 && t < 0 && r > 0 && b > 0, code + ' bounds');
    assert.ok(
      d.roads.length > 0 &&
        d.roads.every(
          ([rank, name, points]) =>
            Number.isInteger(rank) && typeof name === 'string' && validLine(points, 4),
        ),
      code + ' roads',
    );
    assert.ok(
      d.buildings.length > 0 && d.buildings.every((p) => p[0] >= 0 && p[0] <= 650 && validPolygon(p)),
      code + ' buildings',
    );
    assert.ok(
      d.land.every((p) => ['campus', 'green', 'water'].includes(p[0]) && validPolygon(p)),
      code + ' land',
    );
    for (const [name, [x, y]] of [...Object.entries(d.poi), ...Object.entries(d.neighborhoods)]) {
      assert.ok(name && x >= l && x <= r && y >= t && y <= b, code + ' sight ' + name);
    }
  }
});

test('All seven larger maps position the featured landmarks in local city meters', () => {
  const roster = {
    USA: 'Washington Monument',
    GBR: 'Big Ben (Elizabeth Tower)',
    FRA: 'Eiffel Tower',
    DEU: 'Brandenburg Gate',
    ITA: 'Colosseum',
    JPN: 'Tokyo Tower',
    RUS: 'Saint Basil’s Cathedral',
  };
  assert.deepEqual(Object.keys(featured).sort(), Object.keys(roster).sort());
  for (const [code, landmark] of Object.entries(roster)) {
    const {
      poi,
      center: [lon, lat],
      bounds,
    } = city(code);
    assert.ok(Object.hasOwn(poi, landmark), code + ' landmark');
    assert.ok(bounds[2] - bounds[0] >= 8000 && bounds[3] - bounds[1] >= 8000);
    // Short-distance approximation, independent of the tile projection.
    for (const [name, [lng, latitude]] of Object.entries(featured[code].poi)) {
      const [x, y] = poi[name];
      const east = (lng - lon) * 111319.49 * Math.cos((lat * Math.PI) / 180);
      const south = (lat - latitude) * 111319.49;
      assert.ok(Math.hypot(x - east, y - south) < 5, code + ' position of ' + name);
    }
  }
});
