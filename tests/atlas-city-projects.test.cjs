const { test } = require('node:test');
const assert = require('node:assert/strict');
const { BUILDINGS } = require('../web/strategy.js');
let makeProject;
test.before(async () => {
  ({ makeProject } = await import('../atlas/city-projects.js'));
});

test('All strategy projects fit the local city plot at each build stage in a single draw', () => {
  for (const [key, { days }] of Object.entries(BUILDINGS)) {
    for (let day = 0; day <= days; day++) {
      const root = makeProject(key, day / days);
      assert.equal(root.isGroup, true);
      assert.equal(root.children.length, 1);
      const [{ geometry, material }] = root.children;
      assert.equal(material.vertexColors, true);
      const { position, color, normal } = geometry.attributes;
      assert.ok(geometry.index.count / 3 < 5000);
      assert.ok(geometry.index.array.every((i) => i < position.count));
      for (const attribute of [position, color, normal]) {
        assert.equal(attribute.count, position.count);
        assert.ok(attribute.array.every(Number.isFinite));
      }
      const { min, max } = geometry.boundingBox;
      assert.ok(Math.min(min.x, min.z) >= -65 && Math.max(max.x, max.z) <= 65, key);
      assert.ok(max.y > 20 && max.y <= 90, key);
      assert.equal(root.userData.height, max.y);
      assert.equal(root.userData.progress, day / days);
      geometry.dispose();
      material.dispose();
    }
  }
});

test('Industry changes between working days and retains the player color in the finished district', () => {
  const build = (progress, tint) => makeProject('industry', progress, tint).children[0].geometry.attributes;
  const foundation = build(0),
    partial = build(0.5),
    factory = build(1);
  assert.notDeepEqual(foundation.position.array, partial.position.array);
  assert.notDeepEqual(partial.position.array, factory.position.array);
  const blue = build(1, '#0012ab');
  assert.deepEqual(factory.position.array, blue.position.array);
  assert.notDeepEqual(factory.color.array, blue.color.array);
  assert.deepEqual(build(1).color.array, factory.color.array);
  assert.throws(() => makeProject('toString'), RangeError);
});
