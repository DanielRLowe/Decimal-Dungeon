const { test } = require('node:test');
const assert = require('node:assert/strict');
let P;
test.before(async () => {
  P = await import('../atlas/projections.mjs');
});

test('Repeated atlas tiles cover the seam and crossings take the short route', () => {
  assert.deepEqual(P.copies(-21, 81), [-1000, 0]);
  assert.deepEqual(P.copies(880, 1050), [0, 1000]);
  assert.deepEqual(P.copies(-1200, 1000), [-2000, -1000, 0]);
  assert.deepEqual(P.copies(0, 1000), [0]);
  for (let i = -5000; i <= 5000; i += 0.5) {
    assert.ok(P.wrapX(i) >= 0 && P.wrapX(i) < 1000);
    assert.ok(Math.abs(P.shortestX(i)) <= 500);
    assert.equal(P.wrapX(P.shortestX(i)), P.wrapX(i));
  }
  assert.equal(P.shortestX(3 - 998), 5);
  assert.equal(P.shortestX(998 - 3), -5);
});

test('Globe camera and pick coordinates agree for visible capitals from either side of the date line', () => {
  const caps = require('../web/capitals.js');
  const { NATIONS } = require('../web/campaign-data.js');
  const v = { w: 1300, h: 780 };
  const seen = new Set();
  for (const x of [1, 240, 510, 765, 999])
    for (const y of [0, 120, 290, 450])
      for (const zoom of [0.7, 1.6, 3.5]) {
        const view = P.globeView(v, { x, y, zoom }, 160);
        assert.equal(P.globeWorld(view, view.cx + view.r + 2, view.cy), null);
        for (const n of NATIONS) {
          const loc = caps.get(n.id);
          const [sx, sy, z] = P.globeScreen(view, loc.x, loc.y);
          if (z < 0.001) continue;
          const [px, py] = P.globeWorld(view, sx, sy);
          assert.ok(Math.abs(P.shortestX(px - loc.x)) < 1e-6 && Math.abs(py - loc.y) < 1e-6, n.name);
          seen.add(n.id);
        }
      }
  assert.equal(seen.size, NATIONS.length);
});

test('Turning the globe wraps longitude and clamps latitude at either pole', () => {
  const orbit = { x: 999, y: 250, zoom: 1 };
  const pan = (dx, dy) => P.globePan(orbit, P.globeView({ w: 1200, h: 800 }, orbit, 0), dx, dy);
  pan(20, 0);
  assert.ok(orbit.x < 20);
  pan(-20, 0);
  assert.ok(orbit.x > 998);
  pan(0, 50000);
  assert.equal(orbit.y, (175 * 540) / 152);
  pan(0, -50000);
  assert.equal(orbit.y, (-5 * 540) / 152);
});

test('A cropped atlas coordinate projects to the same point as the textured Three sphere', () => {
  const T = require('three');
  const geo = new T.SphereGeometry(1, 32, 16, -Math.PI / 2);
  const uv = geo.attributes.uv;
  const orbit = { x: 130, y: 125, zoom: 1 };
  const view = P.globeView({ w: 1300, h: 735 }, orbit, 160, true);
  assert.ok(view.cy - view.r >= 70 && view.cy + view.r <= 735 - 70);
  const rotation = new T.Euler(view.lat, -view.lon, 0, 'XYZ');
  for (let i = 0; i < uv.count; i++) {
    const lat = (uv.getY(i) - 0.5) * 180;
    if (lat > 85 || lat < -67) continue;
    const [sx, sy, z] = P.globeScreen(view, uv.getX(i) * 1000, ((85 - lat) * 540) / 152);
    const p = new T.Vector3().fromBufferAttribute(geo.attributes.position, i).applyEuler(rotation);
    assert.ok(Math.abs(sx - view.cx - p.x * view.r) < 0.0001);
    assert.ok(Math.abs(sy - view.cy + p.y * view.r) < 0.0001);
    assert.ok(Math.abs(z - p.z) < 0.0001);
  }
  geo.dispose();
});

test('Markers resolve to the nearest visible group and stacks have separate click targets', () => {
  assert.equal(P.nearestMarker([], 1, 1), undefined);
  assert.equal(
    P.nearestMarker(
      [
        [7, 0, 0, 14],
        [14, 12, 10, 14],
      ],
      10,
      8,
    )[0],
    14,
  );
  assert.equal(P.nearestMarker([[7, 0, 0, 14]], 15, 0), undefined);
  for (const n of [1, 2, 3, 4, 5, 6, 12, 21]) {
    const markers = Array.from({ length: n }, (_, i) => [i, ...P.unitSlot(i, n, 37), 18]);
    for (const [id, x, y] of markers) {
      assert.equal(P.nearestMarker(markers, x, y)[0], id);
      for (const [other, a, b] of markers) if (other !== id) assert.ok(Math.hypot(x - a, y - b) > 36);
    }
  }
});

test('Moving groups share one trail without collapsing into a stationary or different group', () => {
  const fleet = [
    { id: 1, owner: 0, country: 12, move: { from: 12, to: 31, start: 10, end: 12 } },
    { id: 2, owner: 0, country: 12, move: null },
    { id: 3, owner: 0, country: 12, move: { from: 12, to: 31, start: 10, end: 12 } },
    { id: 4, owner: 0, country: 12, move: { from: 12, to: 33, start: 10, end: 12 } },
    { id: 5, owner: 0, country: 12, move: { from: 12, to: 31, start: 10, end: 11 } },
    { id: 6, owner: 1, country: 31, move: null },
  ];
  assert.deepEqual(
    [...P.groupUnits(fleet)].map((group) => group.map((u) => u.id)),
    [[1, 3], [2], [4], [5], [6]],
  );
});
