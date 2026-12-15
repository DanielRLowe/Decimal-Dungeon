// Small city dioramas in metres. The floor is the top of the plinth, +Y up.
// Bake each site into one draw call, including its trim and tiny details.
import * as T from 'three';

const concrete = '#c7c2b5',
  stone = '#ece0c8',
  chalk = '#fbf4df',
  slate = '#385161',
  metal = '#859a9d',
  roof = '#617687',
  glass = '#37849a',
  darkGlass = '#21516b',
  brick = '#ae5940',
  copper = '#459d8b',
  amber = '#f5b632';
const unitBox = new T.BoxGeometry();
const crown = new T.IcosahedronGeometry();
const cylinder = new T.CylinderGeometry(1, 1, 1, 16);
const up = new T.Vector3(0, 1, 0);
const slab = new T.Color(concrete);

// Wing roots have a wider chord than the tips. Keep the original winding
// by moving the vertices of both sides without mirroring their normals.
const wings = [-1, 1].map((side) => {
  const wing = unitBox.clone();
  const pos = wing.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) * side + 0.5;
    pos.setXYZ(i, side * 19 * u, pos.getY(i) * 1.6 + u, 11 * u + pos.getZ(i) * (9 - 6.5 * u));
  }
  return wing;
});

function site(progress, accent, height) {
  const xyz = [],
    indices = [],
    colors = [];
  const point = new T.Vector3(),
    tint = new T.Color();
  const finished = progress === 1;
  // Raise the construction plane in stages. Box and drum roofs close at
  // that plane so scaffolding never shows through a hollow building.
  let ceiling = Infinity;
  function add(shape, x, y, z, sx, sy, sz, paint, rotation, taper = 1) {
    const offset = xyz.length / 3,
      positions = shape.attributes.position;
    tint.set(paint);
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i);
      const scale = 1 + (point.y + 0.5) * (taper - 1);
      point.set(point.x * sx * scale, point.y * sy, point.z * sz * scale);
      if (rotation) point.applyQuaternion(rotation);
      xyz.push(x + point.x, y + point.y, z + point.z);
      // The exposed upper surface of a working floor is bare concrete.
      // This keeps overlapping sections of the same floor a uniform color.
      const color = point.y + y >= ceiling - 0.001 && shape.attributes.normal.getY(i) > 0.99 ? slab : tint;
      colors.push(color.r, color.g, color.b);
    }
    if (shape.index) for (const index of shape.index.array) indices.push(index + offset);
    else for (let i = 0; i < positions.count; i++) indices.push(offset + i);
  }
  // x,z are plan coordinates. y is the elevation of the bottom face.
  function box(x, z, w, d, y, h, paint) {
    h = Math.min(h, ceiling - y);
    if (h > 0.02) add(unitBox, x, y + h / 2, z, w, h, d, paint);
  }
  function drum(x, z, r, y, h, paint, taper = 1) {
    const rise = Math.min(h, ceiling - y);
    if (rise > 0.02) add(cylinder, x, y + rise / 2, z, r, rise, r, paint, null, 1 + ((taper - 1) * rise) / h);
  }
  function beam(a, b, width, paint, depth = width) {
    if (Math.max(a[1], b[1]) > ceiling) return;
    const dir = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const size = dir.length();
    const rotation = new T.Quaternion().setFromUnitVectors(up, dir.normalize());
    add(unitBox, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, width, size, depth, paint, rotation);
  }
  function trees(points) {
    if (!finished) return;
    for (const [x, z] of points) {
      box(x, z, 1.6, 1.6, 0, 6, '#755340');
      add(crown, x, 7, z, 4, 5.5, 4, (x + z) % 3 === 0 ? '#327758' : '#548e51');
    }
  }
  function flag(x, z, y) {
    if (!finished) return;
    drum(x, z, 0.55, y, 14, slate);
    box(x + 5, z, 10, 0.9, y + 7, 6, accent);
    box(x + 5, z, 10, 0.95, y + 7, 1.2, chalk);
  }
  function base(paving) {
    box(0, 0, 128, 128, -1.6, 1.25, slate);
    box(0, 0, 125, 125, -0.35, 0.35, finished ? paving : '#bc996f');
    for (const side of [-1, 1]) {
      box(0, 61.5 * side, 125, 2, 0, 0.6, accent);
      box(61.5 * side, 0, 2, 120, 0, 0.6, accent);
    }
    if (!finished) {
      for (let i = -50; i <= 50; i += 10) {
        box(i, 0, 0.5, 112, 0, 0.15, '#9e7b58');
        box(0, i, 112, 0.5, 0, 0.14, '#9e7b58');
      }
      ceiling = Math.max(1.5, height * progress);
    }
  }
  function finish(key) {
    if (!finished) {
      const mast = Math.max(26, Math.min(74, ceiling + 13));
      ceiling = Infinity;
      crane({ box, beam }, mast, accent);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    const model = new T.Group();
    model.name = key;
    model.userData.progress = progress;
    model.userData.height = geometry.boundingBox.max.y;
    model.add(new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true })));
    return model;
  }
  return { add, box, drum, beam, trees, flag, base, finish, finished, accent };
}

function crane({ box, beam }, h, accent) {
  // Tower crane with a counterweight, triangulated jib and suspended load.
  const x = 45,
    z = 45;
  box(x, z, 13, 13, 0, 3, concrete);
  for (const dx of [-3, 3]) for (const dz of [-3, 3]) box(x + dx, z + dz, 1.4, 1.4, 3, h - 3, amber);
  for (let bottom = 3, i = 0; bottom < h; bottom += 6, i++) {
    const top = Math.min(h, bottom + 6),
      side = i % 2 ? 3 : -3;
    for (const edge of [-3, 3]) {
      beam([x - side, bottom, z + edge], [x + side, top, z + edge], 1, amber);
      beam([x + edge, bottom, z - side], [x + edge, top, z + side], 1, amber);
    }
  }
  box(0, z, 120, 4, h, 2, amber);
  box(0, z, 120, 1, h + 5, 1, amber);
  for (let a = -60; a < 60; a += 10) {
    beam([a, h + 2, z], [a + 5, h + 5, z], 1, amber);
    beam([a + 5, h + 5, z], [a + 10, h + 2, z], 1, amber);
  }
  box(x, z, 2, 2, h + 5, 10, amber);
  beam([x, h + 15, z], [-42, h + 5, z], 0.75, slate);
  beam([x, h + 15, z], [57, h + 5, z], 0.75, slate);
  box(55, z, 9, 7, h - 6, 6, slate);
  box(39, z, 6, 7, h - 5, 5, darkGlass);
  box(39, z, 6.5, 7.5, h - 5, 1.6, amber);
  for (const d of [-3, 3]) box(d - 20, z, 0.55, 0.55, h - 15, 15, slate);
  box(-20, z, 16, 6, h - 19, 4, accent);
  for (const d of [-3, 3]) box(d - 20, z, 1, 6.2, h - 19, 4, slate);
  // Site fencing with a wide gap for deliveries.
  for (const side of [-1, 1]) {
    box(59 * side, 0, 1.1, 118, 0.1, 3, slate);
    box(37 * side, 59, 44, 1.1, 0.1, 3, slate);
    for (let i = 0; i < 5; i++) box((17 + i * 9) * side, 59, 4, 1.2, 0.1, 3, amber);
  }
}

function industry({ base, box, drum, beam, trees, flag, finished, accent }) {
  base('#a19d91');
  // Sawtooth roofs, high clerestory windows, loading doors and air ducts.
  box(-20, 0, 67, 78, 0, 2, concrete);
  box(-20, 0, 64, 74, 2, 18, brick);
  box(-20, 0, 65, 75, 13, 4, darkGlass);
  for (let k = 0; k < 3; k++) {
    const x = -52 + k * 21.4;
    box(x + 10, 0, 20, 74, 20, 2, glass);
    box(x + 19, 0, 2, 74, 21, 5, glass);
    beam([x - 1, 21, 0], [x + 20, 27, 0], 2, roof, 76);
    beam([x - 1, 21.5, 0], [x + 20, 27.5, 0], 1.4, stone, 76.3);
    box(x + 10, 37.6, 11, 1.4, 2, 9, slate);
    box(x + 10, 39, 13, 4, 10.5, 1.6, accent);
    for (let n = 0; n < 3; n++) box(x + 10, 38.4, 10, 0.4, 3 + n * 2, 1, metal);
    for (const side of [-1, 1]) box(x + 2, 37 * side, 2, 1.8, 2, 18, stone);
    if (finished) {
      for (const a of [-5, 5]) box(x + 10 + a, 48, 0.75, 14, 0, 0.18, chalk);
      for (const z of [-27, -15, -3]) beam([x + 3, 23.5, z], [x + 16, 27.2, z], 0.65, darkGlass, 10);
      for (const z of [11, 20]) {
        box(x + 8, z, 6, 6, 23, 4, metal);
        drum(x + 8, z, 2.3, 27, 0.6, slate);
      }
    }
  }
  // Two banded stacks behind the mill and a pair of ribbed storage silos.
  for (const [x, h] of [
    [-41, 64],
    [-17, 53],
  ]) {
    drum(x, -49, 8, 0, 8, slate);
    for (let i = 0; i < 6; i++) {
      const r = 5.4 - i * 0.28;
      drum(x, -49, r, 8 + (i * h) / 6, h / 6, i % 2 ? '#be4633' : chalk, (r - 0.28) / r);
    }
    drum(x, -49, 4, 8 + h, 1.3, slate);
    drum(x, -49, 3, 9.3 + h, 0.2, '#152936');
  }
  for (const [z, h] of [
    [-31, 35],
    [1, 27],
  ]) {
    drum(36, z, 14, 0, 2, slate);
    drum(36, z, 12, 2, h, stone);
    for (let y = 4; y < h; y += 8) drum(36, z, 12.4, y, 1.3, metal);
    drum(36, z, 12.6, h - 4, 4, accent);
    drum(36, z, 12.5, h + 2, 6, roof, 0.28);
    drum(36, z, 3, h + 8, 2, slate);
    box(18, z, 13, 3, 16, 3, metal);
  }
  for (const x of [24, 34, 44]) {
    box(x, 25, 8, 16, 0, 5.3, x === 34 ? accent : glass);
    box(x, 25, 7, 15, 5.3, 0.4, x === 34 ? amber : darkGlass);
  }
  flag(-43, 33, 24);
  trees([
    [53, 40],
    [53, 52],
    [-54, 51],
  ]);
}

function city({ base, box, trees, flag, finished, accent }) {
  base('#83a26d');
  for (const z of [-4, 8]) box(0, z, 119, 7, 0, 0.5, stone);
  box(-4, 0, 11, 118, 0, 0.6, stone);
  for (const [x, z, w, d, h, facade] of [
    [-30, -29, 34, 34, 75, darkGlass],
    [24, -30, 38, 30, 47, glass],
    [-32, 32, 35, 25, 29, brick],
  ]) {
    box(x, z, w + 7, d + 7, 0, 1.2, concrete);
    box(x, z, w, d, 1.2, h - 1.2, facade);
    for (let floor = 4; floor < h; floor += 5) box(x, z, w + 1, d + 1, floor, 1.1, stone);
    for (const side of [-1, 1]) {
      box(x + side * (w / 2 - 3), z, 2.6, d + 2, 1, h, concrete);
      box(x, z + (side * d) / 2, 5, 2, 1, h, accent);
    }
    box(x, z, w + 2, d + 2, h, 1.5, chalk);
    box(x, z, w * 0.6, d * 0.6, h + 1.5, 5, roof);
    box(x, z, w * 0.45, d * 0.5, h + 6.5, 1.5, concrete);
  }
  if (finished) {
    box(26, 32, 30, 20, 0, 0.7, stone);
    box(26, 32, 26, 16, 0.7, 0.3, '#52aeb8');
    trees([
      [7, 18],
      [7, 43],
      [18, 50],
      [31, 50],
      [54, 19],
      [53, 33],
      [54, 48],
      [-55, 35],
      [-54, -12],
      [-54, -24],
      [8, -52],
      [31, -52],
    ]);
  }
  flag(38, -18, 48);
}

function university({ base, box, drum, trees, flag, accent }) {
  base('#739967');
  box(0, 27, 24, 61, 0, 0.4, stone);
  box(0, 31, 99, 9, 0, 0.45, stone);
  for (const side of [-1, 1]) {
    const x = side * 40;
    box(x, -9, 22, 74, 0, 20, brick);
    for (const y of [4, 12]) box(x, -9, 22.3, 74.5, y, 5, darkGlass);
    for (let z = -41; z <= 24; z += 8) box(x, z, 22.8, 2, 1, 19, stone);
    box(x, -9, 24, 76, 20, 3, roof);
    box(x, -9, 17, 73, 23, 2, copper);
    for (const z of [36, 51, -53])
      trees([
        [x, z],
        [x + side * 13, z],
      ]);
  }
  box(0, -26, 59, 37, 0, 26, brick);
  for (const y of [6, 16]) box(0, -26, 59.3, 37.8, y, 5, darkGlass);
  box(0, -26, 62, 40, 26, 3, slate);
  for (let i = 0; i < 5; i++) box(0, -2, 51 - i * 1.8, 26 - i * 3, i * 0.9, 0.9, stone);
  for (let i = -3; i <= 3; i++) drum(i * 6, -1, 1.65, 4.5, 20, chalk);
  box(0, -4, 46, 14, 24.5, 3.5, stone);
  for (let i = 0; i < 5; i++) box(0, -4, 46 - i * 9, 14, 28 + i * 1.7, 1.7, copper);
  drum(0, -24, 16, 29, 9, stone);
  drum(0, -24, 16.5, 37, 2, accent);
  for (let i = 0; i < 5; i++) {
    const r = 16 * Math.cos(i * 0.28);
    drum(0, -24, r, 39 + i * 2.7, 2.7, copper, (16 * Math.cos((i + 1) * 0.28)) / r);
  }
  drum(0, -24, 3.5, 52.5, 4, stone);
  drum(0, -24, 3.7, 56.5, 5, copper, 0.1);
  flag(0, -24, 61);
  for (let i = -1; i <= 1; i++)
    trees([
      [i * 11 - 36, 41],
      [i * 11 + 36, 41],
    ]);
}

function rail({ base, box, beam, trees, flag, finished, accent }) {
  base(concrete);
  // Two through-tracks, platform shelters and a passenger train.
  for (const z of [18, 44]) {
    box(0, z, 120, 12, 0, 0.45, slate);
    for (let x = -57; x <= 57; x += 5) box(x, z, 2, 10, 0.45, 0.5, '#947968');
    for (const dz of [-2.6, 2.6]) box(0, z + dz, 120, 0.85, 0.95, 0.6, metal);
  }
  for (const z of [4, 31]) {
    box(0, z, 111, 12, 0, 2, stone);
    for (const dz of [-5, 5]) box(0, z + dz, 110, 0.8, 2, 0.2, amber);
    for (const x of [-40, -20, 0, 20, 40]) box(x, z, 2, 2, 2, 10, slate);
    box(0, z, 99, 10, 12, 1.5, copper);
    box(0, z, 99, 1.5, 13.5, 0.7, chalk);
  }
  box(0, -26, 86, 45, 0, 16, brick);
  box(0, -26, 86.5, 45.7, 6, 7, darkGlass);
  for (let x = -40; x <= 40; x += 10) box(x, -26, 2, 47, 0, 17, stone);
  box(0, -26, 89, 48, 16, 2, roof);
  for (let i = 0; i < 3; i++) {
    const x = -29 + i * 29;
    for (const side of [-1, 1]) beam([x + side * 14, 18, -26], [x, 26, -26], 2, glass, 46);
    box(x, -26, 2, 47, 26, 1, metal);
    for (const side of [-1, 1]) box(x + side * 14, -26, 2, 47, 18, 1.2, metal);
  }
  // Clock on the central entrance.
  box(0, -9, 15, 14, 0, 31, stone);
  box(0, -9, 17, 16, 31, 3, copper);
  box(0, -1, 9, 2, 20, 9, slate);
  box(0, 0.3, 7, 0.7, 21, 7, chalk);
  box(0, 0.8, 0.9, 0.6, 24, 3, slate);
  box(1, 0.8, 2, 0.6, 24, 0.9, slate);
  flag(0, -9, 34);
  if (finished) {
    for (const x of [-37, -12, 13, 38]) {
      box(x, 44, 23, 9, 1.6, 8, chalk);
      box(x, 44, 23.3, 9.4, 3, 2, accent);
      box(x, 44, 23.2, 9.6, 6, 2.4, darkGlass);
      for (const dx of [-7, -2, 3, 8]) box(x + dx, 44, 0.7, 9.8, 6, 2.5, stone);
      box(x, 44, 22, 8, 9.6, 0.9, metal);
    }
  }
  trees([
    [-52, -40],
    [-52, -25],
    [-52, -10],
    [52, -40],
    [52, -25],
    [52, -10],
  ]);
}

function harbor({ base, box, beam, flag, finished, accent }) {
  base('#387e95');
  for (let i = 0; i < 15; i++) box(i * 7 - 49, -53 + (i % 3) * 3, 4 + (i % 4), 1, 0, 0.16, '#65afbc');
  box(0, 31, 120, 59, 0, 3, concrete);
  box(0, 1, 120, 4, 0, 4, amber);
  // Quayside gantry supported by A-frames with cables over the water.
  for (const x of [-32, 26]) {
    for (const dx of [-8, 8]) {
      beam([x + dx, 3, 5], [x + dx, 33, 13], 3.3, brick);
      beam([x + dx, 3, 23], [x + dx, 33, 13], 3.3, brick);
      box(x + dx, 13, 3, 3, 33, 20, brick);
      box(x + dx, -6, 2.5, 74, 31, 3, brick);
      beam([x + dx, 52, 13], [x + dx, 34, -42], 1.1, slate);
      beam([x + dx, 52, 13], [x + dx, 34, 30], 1.1, slate);
    }
    box(x, 13, 20, 4, 52, 2, accent);
    box(x, -42, 20, 3, 31, 3, accent);
    box(x, 30, 20, 3, 31, 3, brick);
    box(x, 13, 18, 12, 26, 5, accent);
    box(x, -21, 17, 6, 30, 4, amber);
    for (const dx of [-6, 6]) {
      box(x + dx, -21, 0.8, 0.8, 17, 13, slate);
      box(x + dx, 13, 4, 20, 3, 2, slate);
    }
    box(x, -21, 16, 5, 16, 1.5, amber);
  }
  // Container ship and the landside stacks.
  const crates = [accent, '#39869b', '#b74a34', '#416380', stone];
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 3; j++) {
      const x = i * 17 - 43,
        z = 33 + j * 8;
      box(x, z, 15, 6, 3, 5 + ((i + j) % 2) * 5, crates[(i + 3 * j) % crates.length]);
    }
  if (finished) {
    box(-5, -24, 91, 24, 0, 6, slate);
    box(-5, -24, 92, 25, 5, 2, brick);
    for (let i = 0; i < 4; i++) box(43 + i * 4, -24, 4, 21 - i * 5, 0, 7, slate);
    box(-39, -24, 14, 19, 7, 10, chalk);
    box(-39, -24, 14.6, 19.6, 13, 2, darkGlass);
    box(-39, -24, 8, 11, 17, 5, brick);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++)
        box(-22 + i * 17, -31 + j * 7, 16, 6, 7, 8, crates[(i + 2 * j) % crates.length]);
  }
  flag(-32, 13, 54);
}

function airport({ add, base, box, drum, beam, flag, finished, accent }) {
  base('#80878a');
  // A glazed terminal with folded roof and two boarding bridges.
  box(-10, -32, 92, 40, 0, 16, glass);
  for (let x = -53; x < 35; x += 8) box(x, -32, 1.7, 41, 0, 16.5, stone);
  box(-10, -32, 94, 42, 15, 2, slate);
  for (let i = 0; i < 6; i++) {
    const x = -58 + i * 16;
    beam([x, 17, -32], [x + 8, 22, -32], 2, chalk, 44);
    beam([x + 8, 22, -32], [x + 16, 17, -32], 2, chalk, 44);
  }
  for (const x of [-32, 12]) {
    box(x, -4, 7, 18, 4, 5, stone);
    box(x, -4, 7.4, 18, 6, 1.5, glass);
    box(x, 4, 6, 6, 0, 4, metal);
    box(x + 7, 3, 14, 6, 4, 5, stone);
  }
  // Control tower.
  drum(48, -29, 9, 0, 5, slate);
  drum(48, -29, 6, 5, 29, stone, 0.75);
  drum(48, -29, 5, 34, 5, slate, 2);
  drum(48, -29, 10, 39, 6, darkGlass, 1.14);
  drum(48, -29, 11.6, 45, 1.8, accent);
  drum(48, -29, 8, 46.8, 2, concrete);
  drum(48, -29, 0.8, 48.8, 8, slate);
  flag(-48, -32, 22);
  if (!finished) return;
  for (const x of [-20, 24]) {
    box(x, 33, 0.9, 54, 0, 0.18, amber);
    for (const dx of [-15, 15]) for (let i = 0; i < 6; i++) box(x + dx, 8 + i * 9, 1, 4, 0, 0.17, chalk);
    // Small civilian aircraft parked nose-in at the gate.
    box(x, 24, 5, 36, 3, 5, chalk);
    box(x, 7, 5.2, 3, 6, 2.4, darkGlass);
    box(x, 4, 4, 4, 3, 2.8, chalk);
    box(x, 23, 5.4, 32, 4, 1.2, accent);
    for (const wing of wings) {
      add(wing, x, 5.5, 17, 1, 1, 1, chalk);
      add(wing, x, 8, 36, 0.45, 0.8, 0.45, chalk);
    }
    for (const side of [-1, 1]) {
      box(x + side * 8, 19, 3.8, 7, 1.2, 4, slate);
      box(x + side * 9, 23, 1.8, 2, 0, 5, slate);
    }
    beam([x, 8, 36], [x, 14, 41], 1.6, accent, 5);
    box(x, 12, 2, 2, 0, 3, slate);
  }
}

const projects = {
  industry: [industry, 74],
  city: [city, 83],
  university: [university, 62],
  airport: [airport, 53],
  rail: [rail, 36],
  harbor: [harbor, 54],
};
export function makeProject(key, progress = 1, color = '#f3bf65') {
  if (!Object.hasOwn(projects, key)) throw new RangeError('Unknown city project.');
  const [build, height] = projects[key];
  const model = site(Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0, color, height);
  build(model);
  return model.finish(key);
}
