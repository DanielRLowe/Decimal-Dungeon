import * as T from 'three';

// Stylized miniatures in local city meters. Bake all piers, trusses, arches,
// etc. into one mesh so detail on a landmark costs only one draw call.
const tau = 2 * Math.PI;
const cos = Math.cos,
  sin = Math.sin;
const limestone = 0xe2c99b,
  trim = 0xffe6b6,
  shadow = 0x383740,
  gold = 0xfbc552;
const slate = 0x324957,
  bronze = 0x45847c;
export function builders() {
  const positions = [],
    colors = [],
    swatches = new Map();
  function tri(a, b, c, paint) {
    if (!swatches.has(paint)) swatches.set(paint, new T.Color(paint).toArray());
    const col = swatches.get(paint);
    positions.push(...a, ...b, ...c);
    colors.push(...col, ...col, ...col);
  }
  function quad(a, b, c, d, paint) {
    tri(a, b, c, paint);
    tri(a, c, d, paint);
  }
  function walls(low, high, paint) {
    for (let i = 0; i < low.length; i++) {
      const j = (i + 1) % low.length;
      quad(low[i], high[i], high[j], low[j], typeof paint === 'function' ? paint(i) : paint);
    }
  }
  const square = (x, y, z, w, d) => [
    [x - w / 2, y, z - d / 2],
    [x + w / 2, y, z - d / 2],
    [x + w / 2, y, z + d / 2],
    [x - w / 2, y, z + d / 2],
  ];
  function prism(a, b, paint) {
    walls(a, b, paint);
    quad(...a, paint);
    quad(b[3], b[2], b[1], b[0], paint);
  }
  function block(paint, x, y, z, w, h, d, topW = w, topD = d) {
    prism(square(x, y, z, w, d), square(x, y + h, z, topW, topD), paint);
  }
  function beam(paint, a, b, width, endWidth = width) {
    const axis = new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize();
    const right = (
      Math.abs(axis.y) > 0.999 ? new T.Vector3(1, 0, 0) : new T.Vector3(axis.z, 0, -axis.x)
    ).normalize();
    const across = new T.Vector3().crossVectors(right, axis).normalize();
    const section = (p, w) =>
      square(0, 0, 0, w, w).map(([x, , z]) => [
        p[0] + x * right.x + z * across.x,
        p[1] + x * right.y + z * across.y,
        p[2] + x * right.z + z * across.z,
      ]);
    prism(section(a, width), section(b, endWidth), paint);
  }
  const ring = (x, y, z, r, n, twist = 0) =>
    Array.from({ length: n }, (_, i) => {
      const t = (tau * i) / n + twist;
      return [x + r * cos(t), y, z + r * sin(t)];
    });
  function round(paint, x, y, z, r, h, topR = r, n = 12) {
    const a = ring(x, y, z, r, n),
      b = ring(x, y + h, z, topR, n);
    walls(a, b, paint);
    for (let i = 1; i < n - 1; i++) tri(b[0], b[i + 1], b[i], paint);
  }
  function mesh() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  }
  return { square, ring, block, round, beam, tri, quad, walls, mesh };
}

// Four open lattice legs become a single tapered mast. Staggered cross
// braces and suspended arch ribs keep the silhouettes readable at city scale.
function lattice({ square, block, beam, round }, tokyo) {
  const iron = 0x895534,
    edge = 0x56382a,
    ochre = 0xc98a43;
  const red = 0xee4c22,
    white = 0xfff8e2;
  const metal = (y) => (tokyo ? (Math.floor(y / 32) % 2 ? white : red) : iron);
  const side = tokyo ? 41 : 55;
  const feet = square(0, 0, 0, side * 2, side * 2);
  for (const [x, , z] of feet) block(0xb29173, x, 0, z, 19, 6, 19, 15, 15);
  function cage(low, high, w, thickness) {
    const paint = metal(low[0][1]),
      rim = tokyo ? paint : edge;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      beam(rim, low[i], high[i], w);
      beam(paint, high[i], high[j], w * 0.78);
      beam(paint, low[i], high[j], thickness);
      beam(paint, low[j], high[i], thickness);
    }
  }
  const legs = tokyo
    ? [
        [5, 41, 14],
        [18, 37, 12],
        [32, 31, 11],
        [47, 26, 10],
        [63, 22, 9],
        [81, 18, 8],
        [96, 15, 7],
      ]
    : [
        [5, 55, 14],
        [21, 47, 13],
        [39, 38, 12],
        [56, 31, 11],
        [74, 26, 10],
        [94, 21, 9],
        [115, 17, 8],
      ];
  for (const [x, , z] of feet) {
    let last;
    for (const [h, d, w] of legs) {
      const next = square(Math.sign(x) * d, h, Math.sign(z) * d, w, w);
      if (last) cage(last, next, tokyo ? 2.3 : 2.5, 1.35);
      last = next;
    }
  }
  if (!tokyo) {
    for (let i = 0; i < 4; i++) {
      const angle = (i * tau) / 4;
      const point = (x, y, z) => [x * cos(angle) - z * sin(angle), y, z * cos(angle) + x * sin(angle)];
      const rib = (t) => point(48 * sin(t), 12 + 38 * cos(t), 49 - 15 * cos(t));
      let last = rib(-1.35);
      for (let k = 1; k <= 18; k++) {
        const next = rib(-1.35 + k * 0.15);
        beam(iron, last, next, 3);
        beam(ochre, next, point((k - 9) * 3.9, 55, 32), 1.1);
        last = next;
      }
    }
  }
  const mast = tokyo
    ? [
        [96, 37],
        [112, 32],
        [128, 27],
        [145, 24],
        [161, 20],
        [178, 17],
        [195, 14],
        [212, 11],
        [229, 9],
        [247, 8],
        [268, 6],
      ]
    : [
        [115, 42],
        [131, 35],
        [148, 28],
        [166, 22],
        [184, 18],
        [203, 15],
        [223, 13],
        [243, 11],
        [261, 10],
        [277, 9],
      ];
  let last;
  for (const [h, w] of mast) {
    const next = square(0, h, 0, w, w);
    if (last) cage(last, next, tokyo ? 1.85 : 2.35, 1.25);
    last = next;
  }
  const deck = (y, w, h) => {
    block(tokyo ? white : edge, 0, y, 0, w, h * 0.23, w);
    block(0x364756, 0, y + h * 0.23, 0, w * 0.94, h * 0.59, w * 0.94);
    block(tokyo ? red : ochre, 0, y + h * 0.82, 0, w, h * 0.18, w);
    for (let i = -2; i <= 2; i++) {
      const x = (w * i) / 5;
      block(tokyo ? white : iron, x, y + 0.2 * h, 0, 1.2, 0.65 * h, w * 0.95);
      block(tokyo ? white : iron, 0, y + 0.2 * h, x, w * 0.95, 0.65 * h, 1.2);
    }
  };
  if (tokyo) {
    block(0xdbccbc, 0, 0, 0, 54, 17, 46);
    block(slate, 0, 17, 0, 56, 1, 48);
    deck(143, 35, 14);
    round(white, 0, 245, 0, 11, 3);
    round(slate, 0, 248, 0, 11, 6);
    round(red, 0, 254, 0, 11, 4, 6);
    for (let i = 0; i < 5; i++)
      round(i % 2 ? white : red, 0, 268 + i * 13, 0, 4 - 0.65 * i, 13, 3.35 - 0.65 * i, 8);
  } else {
    deck(54, 72, 7);
    deck(112, 47, 8);
    deck(272, 20, 9);
    round(edge, 0, 281, 0, 7, 12, 4);
    round(ochre, 0, 293, 0, 4, 6, 3);
    round(iron, 0, 299, 0, 2.5, 31, 0.9, 8);
  }
}
function washington({ block, round, beam }) {
  round(0xbaa48c, 0, 0, 0, 27, 0.65, 27, 32);
  block(0xc8b79c, 0, 0, 0, 17, 46, 17, 15, 15);
  block(0xf6eddb, 0, 46, 0, 15, 107, 15, 10.5, 10.5);
  block(0xe5dcc6, 0, 153, 0, 10.5, 16, 10.5, 0.12, 0.12);
  for (const side of [-1, 1])
    for (const shift of [-2, 2]) {
      block(shadow, side * 5.3, 150, shift, 0.4, 1.5, 1.15);
      block(shadow, shift, 150, side * 5.3, 1.15, 1.5, 0.4);
    }
  for (let i = 0; i < 50; i++) {
    const a = (tau * i) / 50,
      x = 38 * cos(a),
      z = 38 * sin(a);
    beam(slate, [x, 0, z], [x, 9, z], 0.23);
    block(0xc03636, x + 1.1, 7.4, z, 2.2, 1.3, 0.12);
    block(0x344778, x + 0.4, 8, z, 0.8, 0.7, 0.17);
  }
}
function london({ block, beam, tri }) {
  block(limestone, 0, 0, 0, 13, 6, 13);
  block(0xa77a51, 0, 6, 0, 11.8, 43, 11.8);
  for (const s of [-1, 1])
    for (let i = -2; i <= 2; i++) {
      block(trim, s * 5.9, 6, i * 2.6, 0.7, 43, 0.7);
      block(trim, i * 2.6, 6, s * 5.9, 0.7, 43, 0.7);
    }
  for (const y of [12, 29, 43, 48]) block(limestone, 0, y, 0, 13, 1.2, 13);
  block(0xc4914d, 0, 49, 0, 12, 12, 12);
  block(trim, 0, 61, 0, 14, 1.4, 14);
  for (let side = 0; side < 4; side++) {
    const a = (side * tau) / 4;
    const point = (t, r, z) => [
      sin(a) * z + r * cos(t) * cos(a),
      55 + r * sin(t),
      cos(a) * z - r * cos(t) * sin(a),
    ];
    for (const [r, z, color] of [
      [4.95, 6.08, slate],
      [4.4, 6.14, gold],
      [4, 6.2, 0xfffce5],
    ]) {
      for (let i = 0; i < 24; i++)
        tri(point(0, 0, z), point((i * tau) / 24, r, z), point(((i + 1) * tau) / 24, r, z), color);
    }
    for (let i = 0; i < 12; i++)
      beam(slate, point((i * tau) / 12, 3.1, 6.24), point((i * tau) / 12, 3.9, 6.24), 0.38);
    for (const [t, r] of [
      [0.52, 3.2],
      [2.58, 2.5],
    ])
      beam(0x182739, point(0, 0, 6.39), point(t, r, 6.39), 0.51);
  }
  block(shadow, 0, 62, 0, 11, 6, 11);
  for (const y of [62, 67, 77]) block(gold, 0, y, 0, y === 77 ? 7 : 13, 1, y === 77 ? 7 : 13);
  for (const x of [-5.6, 5.6])
    for (const z of [-5.6, 5.6]) {
      block(trim, x, 49, z, 1.1, 20, 1.1);
      block(gold, x, 69, z, 1.1, 5, 1.1, 0.12, 0.12);
    }
  block(slate, 0, 68, 0, 13, 9, 13, 6, 6);
  block(limestone, 0, 78, 0, 5, 4, 5);
  block(slate, 0, 82, 0, 6, 10, 6, 0.6, 0.6);
  block(gold, 0, 92, 0, 0.9, 4, 0.9, 0.15, 0.15);
}

function berlin({ block, round, beam }) {
  const sage = 0x397269;
  block(limestone, 0, 0, 0, 65, 0.65, 17);
  function column(x, z, h, r) {
    round(limestone, x, 0.6, z, r * 1.3, 0.6);
    round(trim, x, 1.2, z, r, h - 1.8, r * 0.88);
    block(limestone, x, h - 0.6, z, r * 2.5, 0.6, r * 2.5);
  }
  for (const x of [-14, -8.6, -3.2, 3.2, 8.6, 14]) {
    for (const z of [-4.5, 4.5]) column(x, z, 15, 1.12);
    if (Math.abs(x) > 3.2) block(0xa68f6a, x, 0.6, 0, 1.1, 14.4, 8);
  }
  for (const side of [-1, 1]) {
    const center = 24 * side;
    block(0xa38a62, center, 0.6, 0, 13, 9, 6);
    for (let i = -1; i <= 1; i++) for (const z of [-5, 5]) column(center + 6 * i, z, 10, 0.78);
    block(limestone, center, 10, 0, 17, 1.4, 13);
    block(bronze, center, 11.4, 0, 17, 2.1, 13, 0.35, 13);
  }
  block(limestone, 0, 15, 0, 31, 3, 12);
  for (let i = -7; i <= 7; i++) block(0xb39a71, i * 2, 15, 0, 0.65, 2.6, 12.2);
  block(trim, 0, 18, 0, 32, 1, 13);
  block(limestone, 0, 19, 0, 30, 1.7, 11);
  block(bronze, 0, 20.7, 0, 31, 0.4, 12);
  // The quadriga crowns the wide central passage.
  block(sage, 0, 21, 0, 9, 0.8, 5);
  for (const x of [-3, -1, 1, 3]) {
    block(sage, x, 23, 0.6, 1, 0.9, 2.5);
    for (const z of [-0.3, 1.5]) beam(sage, [x, 23, z], [x, 21.8, z + 0.3], 0.53);
    beam(bronze, [x, 23.6, 1.2], [x, 25, 1.9], 0.75);
    block(sage, x, 24.6, 2.2, 0.75, 0.65, 1.1);
  }
  round(sage, 0, 22, -1.2, 1.1, 3, 0.55);
  round(bronze, 0, 25, -1.2, 0.55, 0.82, 0.36);
  beam(sage, [0.8, 23, -1.1], [0.8, 26, -1.1], 0.18);
}

// Concentric courses step down toward the arena. Leave the southern stretches
// of the upper arcade exposed along the edge of the surviving outer wall.
function rome({ tri, quad, block }) {
  const bays = 80,
    angle = (t) => (tau * t) / bays;
  const point = (t, d, y) => [(94 - d) * cos(angle(t)), y, (78 - d) * sin(angle(t))];
  const wall = (i, d, a, b, c) =>
    quad(point(i, d, a), point(i, d, b), point(i + 1, d, b), point(i + 1, d, a), c);
  const ledge = (i, d, e, y, c) =>
    quad(point(i, d, y), point(i, e, y), point(i + 1, e, y), point(i + 1, d, y), c);
  // Keep the service corridors visible below the partial arena floor.
  for (let z = -22; z <= 22; z += 5) {
    const half = 40 * Math.sqrt(1 - (z / 27) ** 2);
    block(0x9e6647, 0, 0, z, 2 * half, 1.8, 1.7);
    for (let x = -24; x < half; x += 8) {
      if (x > -half) block(0xa77553, x, 0, z + 2, 1.4, 1.64, 5);
    }
  }
  for (let i = 0; i < bays; i++) {
    const stone = [0xca9d76, 0xbc8d68, 0xd5b38f, 0xd9aa84, 0xc79974][i % 5];
    const high = i > 42 && i < 76;
    const tiers = high ? 3 : i > 39 || i < 3 ? 2 : 1;
    const start = high ? 0 : 7;
    tri([0, 0.1, 0], point(i + 1, 51, 0.1), point(i, 51, 0.1), 0x513e32);
    if (i >= 27 && i < 53) tri([-21, 2, 0], point(i + 1, 51, 2), point(i, 51, 2), 0xe1be90);
    for (let j = 0; j < 7; j++) {
      const y = 3 + j * 3,
        d = 51 - j * 5;
      wall(i, d, y, j * 3, 0x956b52);
      ledge(i, d - 5, d, y, i % 5 === 0 ? 0xb1825e : j % 2 ? 0xd5b89c : 0xe5c9ac);
    }
    ledge(i, start, 16, 21, 0xa68063);
    // Seen through the curved openings, each bay has a darker second wall.
    wall(i, start + 2, 0, tiers * 12, 0x5a4036);
    for (let f = 0; f < tiers; f++) {
      const h = f * 12;
      const p = (u, y) => point(i + u, start, h + y);
      quad(p(0, 0), p(0, 12), p(0.19, 12), p(0.19, 0), stone);
      quad(p(0.81, 0), p(0.81, 12), p(1, 12), p(1, 0), stone);
      for (let j = 0; j < 6; j++) {
        const arch = (t) => p(0.5 - 0.31 * cos(t), 7 + 3.2 * sin(t));
        const a = arch((j * Math.PI) / 6),
          b = arch(((j + 1) * Math.PI) / 6);
        quad(a, [a[0], h + 12, a[2]], [b[0], h + 12, b[2]], b, stone);
      }
      wall(i, start - 0.5, h + 11, h + 12, limestone);
      ledge(i, start - 0.5, start + 2, h + 12, trim);
    }
    if (high) {
      wall(i, 0, 36, 48, stone);
      wall(i, 6, 48, 21, 0xc49773);
      for (const h of [23, 35]) {
        const p = (t, y) => point(i + t, 6.3, h + y);
        quad(p(0.2, 0), p(0.8, 0), p(0.8, 5), p(0.2, 5), 0x594335);
        for (let j = 0; j < 4; j++) {
          const top = (t) => p(0.5 + 0.3 * cos(t), 5 + 2.6 * sin(t));
          tri(p(0.5, 5), top((j * Math.PI) / 4), top(((j + 1) * Math.PI) / 4), 0x594335);
        }
        ledge(i, 6, 7, h + 9, limestone);
        wall(i, 7, h + 10, h + 9, trim);
      }
      ledge(i, 0, 6, 48, trim);
      if (i % 2 === 0)
        quad(
          point(i + 0.3, -0.1, 39),
          point(i + 0.3, -0.1, 43),
          point(i + 0.7, -0.1, 43),
          point(i + 0.7, -0.1, 39),
          shadow,
        );
    } else if (tiers === 1) {
      wall(i, 11, 12, 21, stone);
      ledge(i, 7, 11, 12, limestone);
    }
    if (i === 43 || i === 76) quad(point(i, 0, 21), point(i, 6, 21), point(i, 6, 48), point(i, 0, 48), stone);
  }
}

function moscow({ ring, round, beam, walls }) {
  const brick = 0xb83f2b,
    jade = 0x148c63,
    blue = 0x0872b3,
    ivory = 0xfff0d7;
  const hats = [
    [jade, ivory],
    [0xef4425, gold],
    [blue, ivory],
    [jade, gold],
    [0xe54130, ivory],
    [0xe36619, jade],
    [0x0a938c, gold],
    [blue, 0xe14f3a],
  ];
  function onion(x, y, z, r, colors, twist) {
    let previous;
    for (const [h, w] of [
      [0, 0.55],
      [0.45, 0.97],
      [0.95, 1.03],
      [1.45, 0.68],
      [1.85, 0.22],
      [2.25, 0.04],
    ]) {
      const next = ring(x, y + h * r, z, r * w, 24, twist * h);
      if (previous) walls(previous, next, (i) => colors[(i >> 1) % 2]);
      previous = next;
    }
    const top = y + 2.25 * r;
    round(gold, x, top, z, 0.31, 3, 0.21, 6);
    beam(gold, [x - 1, top + 2, z], [x + 1, top + 2, z], 0.35);
  }
  round(brick, 0, 0, 0, 25, 10, 25, 16);
  round(ivory, 0, 10, 0, 26, 1.4, 26, 16);
  round(jade, 0, 11.4, 0, 26, 7, 17, 16);
  round(brick, 0, 11, 0, 10, 22, 9, 8);
  round(ivory, 0, 33, 0, 10, 2, 11, 8);
  round(jade, 0, 35, 0, 10, 21, 1.8, 8);
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8,
      x = 18 * cos(a),
      z = 18 * sin(a);
    beam(trim, [10 * cos(a), 35, 10 * sin(a)], [1.8 * cos(a), 56, 1.8 * sin(a)], 0.8);
    const r = i % 2 ? 4.6 : 6.4,
      h = i % 2 ? 23 : 30;
    round(brick, x, 0, z, r * 1.1, h, r, 8);
    for (let j = 0; j < 8; j++) {
      const t = (tau * j) / 8;
      round(ivory, x + r * cos(t), 1, z + r * sin(t), 0.46, h - 1, 0.38, 5);
    }
    for (const y of [9, h - 4, h]) round(ivory, x, y, z, r * 1.2, 1.2, r * 1.2, 8);
    round(brick, x, h + 1, z, r * 1.18, 3.5, r * 0.57, 8);
    round(gold, x, h + 4.5, z, r * 0.6, 0.7, r * 0.6);
    onion(x, h + 5.2, z, r, hats[i], i % 3 ? 0.5 : -0.12);
  }
  onion(0, 56, 0, 2.6, [gold, 0xffe996], 0.23);
}

const sites = {
  FRA: [(b) => lattice(b, false), 80, 0.62],
  JPN: [(b) => lattice(b, true), 58, -0.23],
  USA: [washington, 18, 0],
  GBR: [london, 8, -0.12],
  DEU: [berlin, 15, Math.PI / 2],
  ITA: [rome, 82, 0.31],
  RUS: [moscow, 24, 0.28],
};
export function makeLandmark(code) {
  if (!Object.hasOwn(sites, code)) return null;
  const [draw, radius, rotation] = sites[code];
  const b = builders();
  draw(b);
  const mesh = b.mesh();
  mesh.rotation.y = rotation;
  mesh.geometry.computeBoundingBox();
  const model = new T.Group();
  model.add(mesh);
  return { model, height: mesh.geometry.boundingBox.max.y, radius };
}
