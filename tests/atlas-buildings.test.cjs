const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../web/strategy.js');
const { NATIONS } = require('../web/campaign-data.js');
const home = NATIONS.find((n) => n.code === 'MEX').id;
const usa = NATIONS.find((n) => n.code === 'USA').id;
const keys = Object.keys(S.BUILDINGS);
const original = globalThis.Image;
let markers;
test.before(async () => {
  globalThis.Image = class {
    complete = true;
    naturalWidth = 96;
  };
  markers = await import('../atlas/facility-markers.js');
});
test.after(() => {
  if (original) globalThis.Image = original;
  else delete globalThis.Image;
});

// Keep the marker fixtures limited to the buildings under test. New games
// have additional rival bases around the world.
function emptyMap(id) {
  const s = S.create(id);
  for (const u of s.units) {
    if (!u.owner) continue;
    u.type = 'infantry';
    s.countries[u.country].built = [];
  }
  return s;
}
function campaign() {
  const s = emptyMap(home);
  s.countries[home].built = keys.filter((key) => key !== 'university');
  assert.ok(S.build(s, home, 'university').ok);
  return { s, selected: home, layer: 'Buildings', buildingFilter: '' };
}

test('facility filters include ongoing projects and apply only to the Buildings layer', () => {
  const data = campaign();
  const other = data.s.factions[1].home;
  data.s.countries[other].built = ['city'];
  assert.deepEqual(
    markers.facilityRows(data).map((r) => r.id),
    [home, other],
  );
  for (const key of keys) {
    const rows = markers.facilityRows({ ...data, buildingFilter: key });
    assert.equal(rows[0].id, home);
    assert.deepEqual(rows[0].keys, [key]);
    assert.deepEqual(rows[0].existing, [key]);
    assert.deepEqual(
      rows[0].projects.map((p) => p.key),
      key === 'university' ? [key] : [],
    );
    assert.equal(rows.length, key === 'city' ? 2 : 1);
  }
  assert.deepEqual(markers.facilityRows({ ...data, layer: 'Regions' }), []);
  assert.deepEqual(
    markers.facilityRows({ ...data, layer: 'Political', buildingFilter: 'airport' })[0].keys,
    keys,
  );
});

test('a marker follows the named owner and changes from construction to completed on the exact day', () => {
  const data = campaign(),
    { s } = data;
  assert.ok(S.setFlag(s, 'Amber Republic', '#dda311').ok);
  const hint = () =>
    markers.facilityHint({ data, name: (id) => S.name(s, id) }, { id: home, key: 'university' });
  const { days } = S.projects(s.countries[home])[0];
  assert.match(hint().name, /University.*Mexico/);
  assert.match(hint().label, /Amber Republic/);
  assert.ok(hint().label.includes(days + ' days left'));
  assert.ok(S.tick(s, days - 1).ok);
  assert.match(hint().label, /1 day left/);
  assert.ok(S.tick(s).ok);
  assert.match(hint().label, /Complete/);
  assert.deepEqual(markers.facilityRows(data)[0], { id: home, keys, existing: keys, projects: [] });
});

// Record the actual icon centers produced by the shared flat/globe painter.
// The renderer only needs a canvas surface, so these checks run without WebGL.
function paint(data, radius, depth = 1, clear = true) {
  const icons = [];
  const progress = [];
  let gray = 0;
  const noop = () => {};
  const ctx = {
    save: noop,
    restore: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    stroke: noop,
    fill: noop,
    arc: noop,
    roundRect: noop,
    fillText: noop,
    fillRect: (x, y, w, h) => {
      if (ctx.fillStyle === '#ffce69') progress.push(w);
    },
    set globalCompositeOperation(mode) {
      if (mode === 'saturation') gray++;
    },
    measureText: (text) => ({ width: text.length * 7 }),
    drawImage: (image, x, y, w, h) => icons.push({ src: image.src, x: x + w / 2, y: y + h / 2 }),
  };
  const map = {
    v: { w: 1300, h: 735, scale: 11 },
    handlers: { offset: () => 160 },
    ctx,
    data,
    cap: (id) => S.capital(data.s, id),
    name: (id) => S.name(data.s, id),
    facilities: markers.facilityRows(data),
    facilityPins: [],
    markers: [],
  };
  markers.drawFacilities(
    map,
    () => (radius ? [810, 368, depth] : [810, 368]),
    [],
    () => clear,
    [],
    radius,
  );
  return { icons, pins: map.facilityPins, gray, progress };
}

test('each illustrated badge has its own click target in either projection, with order selection taking priority', () => {
  const data = campaign();
  for (const radius of [0, 320, 800]) {
    const { icons, pins } = paint(data, radius);
    assert.equal(new Set(icons.map((icon) => icon.src)).size, keys.length);
    assert.equal(pins.length, keys.length);
    for (const [i, { x, y, src }] of icons.entries()) {
      assert.match(src, /^data:image\/svg\+xml,/);
      const hits = pins.filter((p) => x >= p.left && x <= p.right && y >= p.top && y <= p.bottom);
      assert.deepEqual(
        hits.map((p) => [p.id, p.key]),
        [[home, keys[i]]],
      );
    }
    assert.deepEqual(
      paint({ ...data, buildingFilter: 'airport' }, radius).pins.map((p) => p.key),
      ['airport'],
    );
    assert.deepEqual(paint({ ...data, moving: [1] }, radius).pins, []);
    assert.deepEqual(paint({ ...data, placing: true }, radius).pins, []);
    assert.deepEqual(paint(data, radius, 1, false).pins, []);
  }
  assert.deepEqual(paint(data, 320, -1).pins, [], 'the far side of the globe has no active targets');
});

test('gray shortcuts show the selected holding on regular maps, and all holdings in Buildings', () => {
  const s = emptyMap(home);
  s.owners[usa] = 0;
  const rival = s.factions.find((f, i) => i !== 0 && f.home !== usa).home;
  s.countries[rival].built.push('rail');
  const data = { s, selected: home, layer: 'Political' };
  const rows = (options) => markers.facilityRows({ ...data, ...options }).map((row) => [row.id, row.keys]);
  assert.deepEqual(rows({}), [
    [home, keys],
    [rival, ['rail']],
  ]);
  assert.deepEqual(rows({ selected: rival }), [[rival, ['rail']]]);
  assert.deepEqual(rows({ layer: 'Buildings' }), [
    [home, keys],
    [rival, ['rail']],
    [usa, keys],
  ]);
  assert.deepEqual(rows({ layer: 'Buildings', buildingFilter: 'airport' }), []);
  assert.deepEqual(rows({ layer: 'Buildings', buildingFilter: 'rail' }), [[rival, ['rail']]]);
  for (const radius of [0, 320, 800]) {
    const { pins, gray } = paint(data, radius);
    assert.equal(gray, keys.length);
    assert.deepEqual(
      pins.filter((p) => p.missing).map((p) => [p.id, p.key]),
      keys.map((key) => [home, key]),
    );
  }
  const map = { data, name: (id) => S.name(s, id) };
  const hint = () => markers.facilityHint(map, { id: home, key: 'airport' });
  assert.match(hint().name, /Airport.*Mexico/);
  assert.match(hint().label, /Build.*55 points.*45 materials.*9 days/);
  s.points = 0;
  assert.ok(hint().label.includes(S.canBuild(s, home, 'airport').reason));
});

test('parallel projects get their own clocks, filters, and completion status', () => {
  const s = emptyMap(usa);
  const data = { s, selected: usa, layer: 'Buildings' };
  assert.ok(S.build(s, usa, 'industry').ok);
  assert.ok(S.build(s, usa, 'city').ok);
  const hint = (key) => markers.facilityHint({ data, name: (id) => S.name(s, id) }, { id: usa, key }).label;
  assert.match(hint('industry'), /8 days left/);
  assert.match(hint('city'), /5 days left/);
  assert.ok(S.tick(s, 2).ok);
  for (const radius of [0, 800]) {
    const { progress, pins, gray } = paint(data, radius);
    assert.equal(gray, keys.length - 2);
    assert.deepEqual(
      pins.filter((p) => !p.missing).map((p) => p.key),
      ['city', 'industry'],
    );
    assert.deepEqual(progress, [35 * (1 - 3 / 5), 35 * (1 - 6 / 8)]);
    for (const key of ['city', 'industry']) {
      const filtered = paint({ ...data, buildingFilter: key }, radius);
      assert.equal(filtered.progress.length, 1);
      assert.deepEqual(
        filtered.pins.map((p) => p.key),
        [key],
      );
    }
  }
  assert.ok(S.tick(s, 3).ok);
  assert.match(hint('industry'), /3 days left/);
  assert.match(hint('city'), /Complete/);
  assert.equal(paint(data, 0).progress.length, 1);
});
