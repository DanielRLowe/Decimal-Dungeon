import * as T from 'three';
import { builders, makeLandmark } from './city-landmarks.js';

// These small symbols evoke local architecture on the board. They are
// decorative scenery, never new streets, map coordinates or battle targets.
const ivory = 0xffedc2,
  sand = 0xe9b876,
  terra = 0xc45632,
  umber = 0x8c503b,
  gold = 0xf7bd46;
const teal = 0x36918c,
  navy = 0x244962,
  ink = 0x493545,
  pearl = 0xf3f5ef,
  pine = 0x298878;
const pi = Math.PI,
  sin = Math.sin,
  cos = Math.cos;
function staircase({ block }, steep) {
  const n = steep ? 9 : 6,
    h = steep ? 1.09 : 0.87;
  const width = steep ? 11 : 14;
  block(umber, 0, 0, 0, width + 0.45, 0.37, width + 0.45);
  for (let i = 0; i < n; i++) {
    const d = width - (i * (width - 3.4)) / n;
    const y = 0.37 + h * i;
    block(i % 2 ? sand : 0xd39f5e, 0, y, 0, d, h, d, d - 0.6, d - 0.6);
    block(ivory, 0, y + h * 0.8, 0, d - 0.35, h * 0.21, d - 0.35);
  }
  const top = n * h + 0.37;
  block(terra, 0, top, 0, 3.39, 1.86, 2.96);
  block(ink, 0, top, 1.51, 1.32, 1.48, 0.156);
  block(ivory, 0, top + 1.72, 0, 3.68, 0.29, 3.17);
  block(steep ? sand : terra, 0, top + 1.99, 0, 3.3, steep ? 2.3 : 0.62, 2.9, 2.74, 1.41);
  for (let i = 0; i < n * 3; i++) {
    const d = width / 2 + 0.31 - ((width / 2 - 1.3) * i) / (n * 3);
    const y = (h * i) / 3;
    block(i % 2 ? ivory : sand, 0, y + 0.313, d, 1.94, 0.4, 0.81);
    for (const sign of [-1, 1]) block(umber, sign * 0.95, y + 0.34, d, 0.24, 0.52, 0.72);
  }
}
function pyramids({ block }) {
  for (const [x, z, d] of [
    [-2, -2, 10],
    [4, 2, 6],
    [-6, 4, 3],
  ]) {
    for (let i = 0; i < 9; i++) {
      const a = d * (1 - i / 9),
        b = d * (1 - (i + 1) / 9);
      block(
        i === 8 ? ivory : i % 2 ? 0xebae5c : 0xf3bc71,
        x,
        d * 0.082 * i,
        z,
        a,
        d * 0.082,
        a,
        b + 0.025,
        b + 0.025,
      );
    }
  }
}
function gate({ block, beam }, wall) {
  const brick = wall ? 0xb68961 : terra;
  const roof = wall ? 0x53656c : teal;
  block(umber, 0, 0, 0, 16, 0.62, 6.21);
  block(sand, 0, 0.58, 0, 15, 2.45, 5, 14.21, 4.24);
  for (let x = -6; x <= 6; x += 1.25) block(ivory, x, 2.98, 0, 0.64, 0.61, 4.21);
  for (const i of [-1, 0, 1]) {
    block(ink, i * 2.25, 0.61, 2.18, 1.18, 1.74, 0.71);
    for (const s of [-1, 1]) beam(sand, [i * 2.25 + s * 0.75, 2.09, 2.48], [i * 2.25, 2.48, 2.48], 0.22);
  }
  for (let j = 0; j < (wall ? 1 : 2); j++) {
    const y = 3.26 + j * 2.43,
      w = wall ? 6 : 10 - j * 2.02;
    block(brick, 0, y, 0, w, 1.77, 3.81);
    for (let i = -2; i <= 2; i++) {
      block(navy, i * (w * 0.189), y + 0.56, 0, w * 0.092, 0.92, 3.86);
      block(gold, i * (w * 0.189) - w * 0.075, y + 0.15, 0, 0.157, 1.51, 3.92);
    }
    block(gold, 0, y + 1.65, 0, w + 1.45, 0.19, 4.9);
    block(roof, 0, y + 1.83, 0, w + 1.67, 1.32, 5.54, w * 0.61, 0.21);
    for (const side of [-1, 1]) {
      beam(roof, [side * (w * 0.5 + 0.87), y + 2.34, 2.95], [side * w * 0.23, y + 1.86, 2.64], 0.31, 0.21);
      beam(gold, [side * (w * 0.5 + 0.81), y + 2.21, 2.96], [side * w * 0.23, y + 1.77, 2.65], 0.14, 0.14);
    }
  }
}

function palace({ block, round }) {
  const stone = 0xfaf4df;
  block(terra, 0, 0, 0, 15, 0.64, 10.5);
  block(stone, 0, 0.64, 0, 14, 0.52, 10);
  function dome(x, y, z, r) {
    round(sand, x, y, z, r, 0.69 * r, r);
    let low = r;
    for (let i = 0; i < 9; i++) {
      const f = (i + 1) / 9,
        high = r * (1.16 - 0.47 * f + 0.14 * sin(f * pi * 2)) * (1 - f ** 4);
      round(stone, x, y + 0.68 * r + i * 0.162 * r, z, low, 0.164 * r, Math.max(0.02, high), 20);
      low = high;
    }
    round(gold, x, y + 2.05 * r, z, r * 0.09, 0.63 * r, 0.04 * r);
  }
  block(stone, 0, 1, 0, 9, 3.59, 6);
  block(ivory, 0, 1, 0, 4.25, 4.66, 6.47);
  block(umber, 0, 1, 3.28, 2.75, 3.53, 0.12);
  block(ink, 0, 1, 3.38, 1.79, 3.19, 0.19);
  dome(0, 4.49, 0, 2.39);
  for (const sign of [-1, 1]) {
    for (const z of [-3.94, 3.94]) {
      const x = sign * 6.32;
      round(stone, x, 1, z, 0.48, 5.51, 0.29);
      for (let j = 1; j < 4; j++) round(sand, x, 1.05 + j * 1.77, z, 0.51, 0.156, 0.51);
      dome(x, 6.42, z, 0.373);
      dome(sign * 3.4, 4.45, z * 0.52, 0.87);
    }
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++)
        block(navy, sign * (2.54 + i * 1.27), 1.36 + j * 1.6, 3.025, 0.71, 1.16, 0.1);
  }
}

function columns({ block, round, tri }) {
  for (let i = 0; i < 3; i++)
    block(i === 0 ? 0xcf9d66 : ivory, 0, 0.36 * i, 0, 14 - i * 0.53, 0.36, 8 - i * 0.5);
  for (const z of [-2.8, 2.8])
    for (let i = 0; i < 8; i++) {
      const x = (i - 3.5) * 1.61;
      round(sand, x, 1, z, 0.44, 4.11, 0.32, 10);
      block(ivory, x, 5, z, 1.01, 0.32, 0.86);
    }
  block(0xb98c58, 0, 1, 0, 9.42, 4.09, 2.84);
  block(ivory, 0, 5.29, 0, 13, 0.84, 7);
  for (let x = -5.9; x < 6; x += 0.85) block(0x9b6d3f, x, 5.33, 0, 0.26, 0.55, 7.1);
  block(terra, 0, 6.12, 0, 13.47, 2.16, 7.35, 0.023, 7.35);
  for (const z of [-3.69, 3.69]) tri([-6, 6.2, z], [6, 6.2, z], [0, 8.12, z], ivory);
}

function clockHall({ block, round, beam }) {
  block(0xac835b, 0, 0, 0, 15, 3.92, 5);
  block(pine, 0, 3.86, 0, 15.36, 2.37, 5.45, 14, 0.69);
  for (let i = -6; i <= 6; i++) {
    block(navy, i, 1, 0, 0.44, 2.12, 5.2);
    block(sand, i - 0.5, 0, 0, 0.32, 4.17, 5.25);
  }
  for (const s of [-1, 1]) {
    block(sand, s * 6, 0, 0, 2.42, 5.6, 5.35);
    block(pine, s * 6, 5.6, 0, 2.54, 2.32, 5.55, 0.97, 0.38);
  }
  block(sand, 0, 0, 0.94, 3.94, 9, 4.6);
  block(umber, 0, 4.62, 0.94, 4.41, 0.51, 4.8);
  block(navy, 0, 0.22, 3.26, 1.53, 2.94, 0.179);
  block(ink, 0, 5.87, 3.27, 2.76, 2.76, 0.15);
  block(ivory, 0, 6.14, 3.37, 2.19, 2.19, 0.1);
  beam(ink, [0, 7.23, 3.55], [0.12, 8.12, 3.55], 0.15);
  beam(ink, [0, 7.23, 3.55], [-0.62, 7.12, 3.55], 0.15);
  block(teal, 0, 8.8, 0.94, 4.61, 5.06, 5.24, 0.62, 0.61);
  round(gold, 0, 13.74, 0.94, 0.087, 1.37, 0.08);
  block(terra, 0.57, 14.31, 0.94, 1.18, 0.78, 0.086);
}
function capital({ block, round }) {
  block(0xb5c2cc, 0, 0, 0, 19, 0.52, 7);
  for (const sign of [-1, 1]) {
    const x = sign * 1.06;
    block(pearl, x, 0, 0, 1.86, 12.56, 2.67);
    block(navy, x, 0.38, 0, 1.47, 11.92, 2.73);
    for (let i = 1; i <= 18; i++) block(0x7b9ba9, x, 0.4 + i * 0.607, 0, 1.61, 0.07, 2.79);
  }
  block(ivory, 0, 0.82, 0.22, 17.84, 1.51, 4.76);
  round(pearl, 5.34, 2.32, 0, 0.83, 2.4, 3.41, 20);
  round(pearl, -5.49, 2.32, 0, 3.23, 1.24, 1.93, 20);
  round(pearl, -5.49, 3.54, 0, 1.93, 0.31, 0.32, 20);
}
function sails({ block, tri, beam }) {
  block(umber, 0, 0, 0, 17, 0.79, 7.46);
  block(sand, 0, 0.78, 0, 16, 0.56, 6.99);
  for (const z of [-1.69, 1.65]) {
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 3.71,
        y = [3.56, 6.44, 8.33, 5.35][i] * (z > 0 ? 0.94 : 1);
      const crest = [x + (i === 3 ? 1.72 : -1.72), y + 1.43, z];
      for (const side of [-1, 1]) {
        const a = [x - 2.64, 1.34, z + side * 1.65],
          b = [x + 2.41, 1.34, z + side * 1.65];
        tri(a, b, crest, side > 0 ? pearl : ivory);
        beam(0xe4d6ad, a, crest, 0.104);
        beam(ivory, b, crest, 0.097);
      }
      tri([x - 1.26, 1.42, z + 1.55], [x - 1.26, 1.42, z - 1.55], crest, navy);
    }
  }
}

const monuments = {
  MEX: [(b) => staircase(b, false), -0.47, 6.7],
  GTM: [(b) => staircase(b, true), -0.35, 4.85],
  BLZ: [(b) => staircase(b, true), 0.46, 4.45],
  EGY: [pyramids, -0.28, 8.61],
  GRC: [columns, -0.44, 6.58],
  CHN: [(b) => gate(b, true), -0.45, 6.54],
  KOR: [(b) => gate(b, false), 0.32, 6.7],
  VNM: [(b) => gate(b, false), -0.57, 6.45],
  IND: [palace, -0.28, 6.82],
  CAN: [clockHall, -0.28, 5.18],
  BRA: [capital, -0.37, 6.28],
  AUS: [sails, -0.24, 6.94],
};
const landmarks = { FRA: 5.35, GBR: 4.87, ITA: 7.28, DEU: 6.47, JPN: 5.56, USA: 5.49, RUS: 4.54 };
export const skylineSize = (code) =>
  Object.hasOwn(landmarks, code) ? landmarks[code] : Object.hasOwn(monuments, code) ? monuments[code][2] : 0;
// Both WebGL canvases share the same normalized, vertex-colored mesh.
// Local street view keeps its own taller model in real-world meters.
export function scenicGeometry(code) {
  let mesh;
  if (Object.hasOwn(monuments, code)) {
    const [draw, rotation] = monuments[code];
    const b = builders();
    draw(b);
    mesh = b.mesh();
    mesh.rotation.y = rotation;
  } else if (Object.hasOwn(landmarks, code)) {
    mesh = makeLandmark(code).model.children[0];
  } else return;
  const g = mesh.geometry;
  mesh.material.dispose();
  g.rotateY(code === 'DEU' ? -0.27 : mesh.rotation.y);
  g.computeBoundingBox();
  const box = g.boundingBox;
  const size = box.getSize(new T.Vector3());
  const s = 1 / Math.max(size.x, size.z, size.y);
  g.translate(-(box.max.x + box.min.x) * 0.5, -box.min.y, -(box.max.z + box.min.z) * 0.5);
  g.scale(s, s, s);
  return g;
}
