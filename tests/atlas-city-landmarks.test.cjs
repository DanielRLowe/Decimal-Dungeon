const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('three');
const { makeLandmark } = require('../atlas/city-landmarks.js');

test('Featured city models have grounded, finite geometry and fit in a single draw call', () => {
  const heights = { FRA: 330, GBR: 96, USA: 169, DEU: 26, ITA: 48, JPN: 333, RUS: 65 };
  for (const [country, expected] of Object.entries(heights)) {
    const { model, height, radius } = makeLandmark(country);
    assert.ok(model.isGroup && radius > 0);
    const bounds = new T.Box3().setFromObject(model);
    assert.equal(bounds.min.y, 0, country);
    assert.ok(Math.abs(height - expected) < 1, country);
    assert.equal(bounds.max.y, height);
    assert.ok(bounds.min.x < 0 && bounds.max.x > 0 && bounds.min.z < 0 && bounds.max.z > 0);
    const meshes = [];
    model.traverse((child) => {
      if (child.isMesh) meshes.push(child);
    });
    assert.equal(meshes.length, 1, country);
    const { geometry, material } = meshes[0];
    assert.ok(material.vertexColors && !material.map);
    const positions = geometry.getAttribute('position');
    assert.ok(positions.count > 0 && positions.count <= 30000, country);
    for (const attribute of ['position', 'normal', 'color']) {
      const attr = geometry.getAttribute(attribute);
      assert.equal(attr.count, positions.count);
      assert.ok(attr.array.every(Number.isFinite), country);
    }
    geometry.dispose();
    material.dispose();
  }
  assert.equal(makeLandmark('AUS'), null);
  assert.equal(makeLandmark('constructor'), null);
});

test('Reopening Paris builds a fresh, independent tower with an open arch below the first deck', () => {
  const first = makeLandmark('FRA'),
    second = makeLandmark('FRA');
  first.model.position.set(50, 0, 50);
  assert.notEqual(first.model.children[0].geometry, second.model.children[0].geometry);
  assert.notEqual(first.model.children[0].material, second.model.children[0].material);
  second.model.updateMatrixWorld();
  const front = new T.Vector3(0, 0, 1).applyEuler(second.model.children[0].rotation);
  const through = (y) =>
    new T.Raycaster(front.clone().multiplyScalar(140).setY(y), front.clone().negate()).intersectObject(
      second.model,
    );
  assert.equal(through(24).length, 0);
  assert.ok(through(57).length > 0);
});
