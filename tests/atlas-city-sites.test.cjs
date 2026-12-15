const { test } = require('node:test');
const assert = require('node:assert/strict');
const { BUILDINGS } = require('../web/strategy.js');

function contains([, ...rings], x, y) {
  let inside = false;
  for (const line of rings) {
    let a = line.at(-2),
      b = line.at(-1);
    for (let i = 0; i < line.length; i += 2) {
      const c = line[i],
        d = line[i + 1];
      if (b > y !== d > y && x < a + ((c - a) * (y - b)) / (d - b)) inside = !inside;
      a = c;
      b = d;
    }
  }
  return inside;
}

test('All six district sites fit downtown on dry, separate plots, including island capitals', async () => {
  const { projectSites } = await import('../atlas/city-sites.js');
  for (const code of [
    'FRA',
    'USA',
    'GBR',
    'DEU',
    'ITA',
    'RUS',
    'JPN',
    'KIR',
    'MHL',
    'TUV',
    'MDV',
    'FSM',
    'VAT',
    'GNQ',
  ]) {
    require('../web/atlas-ui/cities/' + code + '.js');
    const db = globalThis.AtlasCityData;
    const sites = projectSites(db),
      landmarks = Object.values(db.poi);
    assert.deepEqual(projectSites(db), sites);
    assert.deepEqual(Object.keys(sites).sort(), Object.keys(BUILDINGS).sort());
    const plots = Object.values(sites);
    for (const [i, [x, y]] of plots.entries()) {
      assert.ok(
        db.bounds[0] + 64 <= x && x <= db.bounds[2] - 64 && db.bounds[1] + 64 <= y && y <= db.bounds[3] - 64,
        code,
      );
      assert.ok(
        plots.slice(i + 1).every(([a, b]) => Math.hypot(a - x, b - y) >= 150),
        code,
      );
      assert.ok(
        landmarks.every(([a, b]) => Math.hypot(a - x, b - y) >= 130),
        code,
      );
      assert.ok(
        db.land.every((p) => p[0] !== 'water' || !contains(p, x, y)),
        code,
      );
    }
    if (db.featured) {
      const [[ax, ay]] = landmarks;
      const [x, y] = sites.industry;
      const distance = Math.hypot(x - ax, y - ay);
      assert.ok(distance >= 250 && distance <= 400, code);
    }
  }
});
