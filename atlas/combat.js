import * as T from 'three';
import { clamp, smooth } from './landscape.js';

// A deterministic timeline, in fractions of a shot. Seeking and switching
// cameras reconstruct the same pose, flight path and sparks at any time.
export const clashes = [0.377, 0.471, 0.565];
const pi = Math.PI;
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const up = v(0, 1, 0);
const white = 0xfffce1,
  gold = 0xffcb32,
  blue = 0x62e8ff,
  orange = 0xff6427;
const age = (p, start, length) => clamp((p - start) / length);
const lift = (p, start, end) => Math.sin(pi * clamp((p - start) / (end - start)));
const swingAt = (p, delay = 0) => {
  let strike = 0,
    wind = 0;
  for (const moment of clashes) {
    const dt = p - moment - delay;
    strike += smooth(-0.031, 0, dt) * (1 - smooth(0.007, 0.049, dt));
    wind += lift(dt, -0.064, -0.01);
  }
  return { strike, wind };
};

export function jetPose(a, p, preview, t) {
  const { i, side, dir } = a;
  // Each wing flies a different altitude and stagger. Fly out of frame
  // before the return run, rather than reversing in the player's view.
  const pass = preview
    ? 0.426 + 0.04 * Math.sin(t * 0.5 + i)
    : p < 0.665
      ? (p - 0.07) * 1.86 - side * 0.066 - i * 0.063
      : (p - 0.642) * 2.77 - side * 0.062 - i * 0.064;
  const x = dir * (pass - 0.5) * 18;
  const z = -2.86 + 2.9 * Math.sin(pass * 2.78) - i * 1.32 - side * 2.76;
  const y = 2.52 + i * 0.57 + side * 0.87 + Math.pow(pass - 0.39, 2) * 5.53;
  return { x, y, z, pass };
}

// GPU batches keep bursts cheap. Bright cores sit inside soft glow and
// dissipating smoke. Nothing in the effects code changes campaign state.
export function combatFX({ scene, keep }, teams) {
  const temp = new T.Object3D(),
    c = new T.Color();
  function pool(geometry, count, params = {}) {
    const mat = keep(new T.MeshBasicMaterial({ ...params, fog: false }));
    const mesh = keep(new T.InstancedMesh(keep(geometry), mat, count));
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  }
  const lines = pool(new T.CylinderGeometry(0.5, 0.5, 1, 6), 230);
  const stars = pool(new T.OctahedronGeometry(0.5), 320);
  const smoke = pool(new T.IcosahedronGeometry(0.5, 0), 180, {
    transparent: true,
    depthWrite: false,
    opacity: 0.61,
  });
  const embers = pool(new T.IcosahedronGeometry(0.5, 1), 130);
  const radial = document.createElement('canvas');
  radial.width = radial.height = 64;
  const ctx = radial.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [k, value] of [
    [0, 1],
    [0.21, 0.72],
    [0.51, 0.21],
    [1, 0],
  ])
    gradient.addColorStop(k, 'rgba(255,255,255,' + value + ')');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = keep(new T.CanvasTexture(radial));
  const halo = pool(new T.PlaneGeometry(), 64, {
    map: texture,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const pools = [lines, stars, smoke, embers, halo];
  const steel = keep(
    new T.MeshStandardMaterial({ color: 0xe1f8ff, roughness: 0.21, metalness: 0.45, emissive: 0x617684 }),
  );
  const hilt = keep(new T.MeshLambertMaterial({ color: gold }));
  const plate = keep(new T.BoxGeometry(0.08, 0.49, 0.039));
  const cross = keep(new T.BoxGeometry(0.27, 0.054, 0.063));
  const tip = keep(new T.ConeGeometry(0.059, 0.146, 4));
  const jewel = teams.map((t, i) => keep(new T.MeshBasicMaterial({ color: i ? 0xff6a32 : 0x44dfff })));
  const edge = keep(new T.BoxGeometry(0.021, 0.503, 0.051));
  function equip(actor) {
    const { mesh, side } = actor;
    actor.arm = mesh.getObjectByName(side ? 'gloveR' : 'gloveL');
    actor.otherArm = mesh.getObjectByName(side ? 'gloveL' : 'gloveR');
    actor.boots = [mesh.getObjectByName('bootL'), mesh.getObjectByName('bootR')];
    const sword = new T.Group();
    sword.position.set(0, -0.054, 0.207);
    for (const [shape, mat, x, y] of [
      [cross, hilt, 0, 0.069],
      [plate, steel, 0, 0.325],
      [edge, jewel[side], 0, 0.32],
      [tip, steel, 0, 0.632],
    ]) {
      const m = new T.Mesh(shape, mat);
      m.position.set(x, y, 0);
      sword.add(m);
    }
    actor.arm.add(sword);
    actor.blade = sword;
  }
  function pose(actor, p, duel, running, pace, preview, won) {
    const { arm, otherArm, boots, blade, side } = actor;
    const stride = Math.sin(pace) * 0.56 * running;
    boots[0].rotation.x = stride;
    boots[1].rotation.x = -stride;
    const { strike, wind } = swingAt(p);
    const draw = duel && !preview ? smooth(0.22, 0.307, p) * (1 - smooth(0.74, 0.82, p)) : 0;
    const salute = won && !preview ? lift(p, 0.76, 0.985) : 0;
    const cast = lift(p, 0.123, 0.18) + lift(p, 0.216, 0.272);
    arm.rotation.x =
      stride * 0.45 - draw * (0.39 + 0.25 * wind - 0.48 * strike) - cast * 0.34 - salute * 0.99;
    otherArm.rotation.x = -stride * 0.42 - 0.24 * draw;
    blade.visible = draw > 0.03;
    blade.scale.setScalar(draw);
    blade.rotation.x = 0.01 + 0.83 * strike - 0.3 * wind;
    blade.rotation.z = side ? -0.012 : 0.012;
  }

  function push(mesh, color) {
    const n = mesh.count;
    if (n >= mesh.instanceMatrix.count) return;
    temp.updateMatrix();
    mesh.setMatrixAt(n, temp.matrix);
    mesh.setColorAt(n, c.set(color));
    mesh.count++;
  }
  function ball(mesh, pos, r, color, aspect = 1) {
    if (r < 0.002) return;
    temp.position.copy(pos);
    temp.scale.set(r, r * aspect, r);
    temp.quaternion.identity();
    push(mesh, color);
  }
  const delta = v();
  function streak(a, b, w, color, mesh = lines) {
    if (w < 0.001) return;
    delta.subVectors(b, a);
    const len = delta.length();
    if (len < 0.001) return;
    temp.position.lerpVectors(a, b, 0.5);
    temp.scale.set(w, len, w);
    temp.quaternion.setFromUnitVectors(up, delta.multiplyScalar(1 / len));
    push(mesh, color);
  }
  function burst(pos, q, size, clang = false) {
    if (q < 0 || q >= 1) return;
    const brightness = 1 - smooth(0.03, 0.63, q);
    const width = size * brightness;
    ball(halo, pos, width * 3.4, gold);
    ball(embers, pos, width * (clang ? 0.27 : 0.77), white);
    for (let j = 0; j < (clang ? 20 : 13); j++) {
      const angle = j * 2.399;
      const reach = (0.58 + 0.55 * Math.sin(j * 5) ** 2) * size;
      const offset = v(Math.cos(angle), Math.sin(angle), 0.43 * Math.cos(j)).multiplyScalar(reach);
      const start = pos.clone().addScaledVector(offset, q * 0.96 + 0.1);
      start.y -= q * q * size * 0.48;
      const end = start.clone().addScaledVector(offset, 0.39 * (1 - q));
      streak(start, end, (1 - q) * size * 0.059, j % 3 ? gold : white, stars);
    }
    if (clang) return;
    for (let i = 0; i < 8; i++) {
      const angle = i * 2.399;
      const r = size * (q + 0.17) * 0.51;
      const ember = pos
        .clone()
        .add(v(r * Math.cos(angle), r * Math.sin(angle) + q * size * 0.42, 0.13 * Math.sin(i)));
      const puff = Math.sin(pi * q) * size;
      if (q < 0.6) ball(embers, ember, puff * 0.47, i % 2 ? orange : gold);
      else ball(smoke, ember, puff * 0.56, i % 2 ? 0x64737f : 0xbac4c7);
    }
  }
  function arc(a, b, u, bend) {
    const point = a.clone().lerp(b, u);
    point.y += 4 * u * (1 - u) * bend;
    return point;
  }

  function eye(actor, progress) {
    if (actor.index === 2) {
      const { x, y, z } = jetPose(actor, progress, false, 0);
      return v(x, y + 0.32, z);
    }
    const p = actor.mesh.position.clone();
    p.y += [0.89, 0.67, 0.33, 0.62][actor.index];
    return p;
  }
  function volley(source, target, p, start, end, weight) {
    if (p < start || p > end + 0.118) return;
    const { index, dir } = source;
    const missile = index === 2;
    const beam = index === 0;
    const from = eye(source, start);
    const to = eye(target, end);
    const tint = source.side ? orange : blue;
    from.x += dir * (missile ? 0.55 : beam ? 0.36 : 1.02);
    from.y += missile ? -0.095 : beam ? 0.12 : 0.06;
    to.x -= dir * 0.23;
    to.z += 0.22;
    const q = age(p, start, end - start);
    const peak = missile ? 0.68 : beam ? 0.03 : 0.37;
    const flash = 1 - smooth(0, 0.018, p - start);
    ball(halo, from, flash * (beam ? 0.81 : 1.26), tint);
    ball(embers, from, flash * (beam ? 0.2 : 0.37), white);
    if (p <= end) {
      const here = arc(from, to, q, peak),
        tail = arc(from, to, Math.max(q - 0.23, 0), peak);
      streak(tail, here, weight * 0.112, tint);
      streak(here, arc(from, to, q + 0.013, peak), weight * 0.081, white);
      ball(halo, here, weight * 0.91, tint);
      if (missile) {
        const nose = arc(from, to, q + 0.055, peak);
        streak(arc(from, to, q - 0.024, peak), nose, 0.117, white);
        streak(nose, arc(from, to, q + 0.095, peak), 0.122, orange, stars);
        streak(arc(from, to, q - 0.115, peak), arc(from, to, q - 0.024, peak), 0.137, gold, stars);
      }
    }
    if (missile) {
      const travel = age(p, start, end - start + 0.069) * 1.38;
      for (let k = 0; k < 26; k++) {
        const phase = k / 26,
          lag = travel - phase;
        if (lag < 0 || lag > 0.68) continue;
        const mote = arc(from, to, phase, peak);
        mote.y += 0.28 * lag;
        ball(smoke, mote, 0.079 + 0.2 * Math.sin((pi * lag) / 0.68), 0xfff2d1);
      }
    }
    if (p >= end) burst(to, (p - end) / (beam ? 0.054 : 0.117), weight);
  }

  function draw(actors, p, preview) {
    for (const batch of pools) batch.count = 0;
    if (!preview && p > 0.11 && p < 0.79) {
      const sides = [actors.filter((a) => !a.side), actors.filter((a) => a.side)];
      if (sides.every((a) => a.length)) {
        const duel = sides.every((group) => group[0].index === 0);
        for (const actor of actors) {
          const foes = sides[1 - actor.side];
          const { index, i, side } = actor;
          const offset = 0.018 * side + i * 0.011;
          if (index === 0) {
            if (i > 1) continue;
            const target = foes[Math.min(i, foes.length - 1)];
            for (const beat of [0.14, 0.232, ...(duel ? [] : [0.373, 0.469])]) {
              volley(actor, target, p, beat + offset, beat + offset + 0.058, 0.41);
            }
          } else if (index === 2) {
            const air = foes.find((f) => f.index === 2);
            const target = i === 0 && air ? air : (foes.find((f) => f.index === 1) ?? foes[0]);
            const start = 0.161 + i * 0.062 + side * 0.034;
            volley(actor, target, p, start, air === target ? start + 0.109 : start + 0.167, 0.96);
          } else if (i < 2) {
            const target = foes.find((f) => f.index === index) ?? foes.at(-1);
            const start = 0.216 + i * 0.123 + side * 0.059;
            volley(actor, target, p, start, start + 0.091, 0.95);
            if (i === 0 && !duel) volley(actor, target, p, start + 0.215, start + 0.314, 1.08);
          }
        }
        if (duel) {
          const middle = eye(sides[0][0], p).lerp(eye(sides[1][0], p), 0.5);
          middle.y += 0.43;
          middle.z += 0.27;
          for (const hit of clashes) burst(middle, (p - hit + 0.003) / 0.082, 0.91, true);
        }
      }
    }
    for (const mesh of pools) {
      if (!mesh.count) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }
  return { draw, pose, equip };
}
