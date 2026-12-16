import { standard } from './standard.js';
import { combatFX, jetPose } from './combat.js';
import * as T from 'three';
import { cast, landscape as biome, sum } from './chronicle.mjs';
import { landscape, randomSource, smooth, clamp } from './landscape.js';

const TAU = Math.PI * 2;
const white = 0xfff2c9;
const pieceNames = ['champion', 'tank', 'jet', 'ship'];
const scales = [1.41, 2.36, 2.75, 3.11];
const breeze = (t) => Math.sin(t * 1.36) * 0.078;
const move = (a, b, t) => a + (b - a) * t;
const sin = Math.sin,
  cos = Math.cos;

// Environment, actors and camera are separate. Changing the army with
// the slider only replaces a bounded cast, never the landscape or the GPU.
export function battlefield(table, nation, record, teams, quality, banners) {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(38, 2, 0.09, 135);
  const kind = biome(nation, record.water),
    coast = kind === 'harbor';
  const owned = [];
  const keep = (v) => {
    owned.push(v);
    return v;
  };
  const rng = randomSource(7193 + nation.id * 2971);
  const mat = keep(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  const batches = new Map();
  const figures = new T.Group();
  scene.add(figures);
  const temp = new T.Object3D();
  function models(name, x, y, z, size, angle = 0) {
    if (!batches.has(name)) batches.set(name, []);
    temp.position.set(x, y, z);
    temp.rotation.set(0, angle, 0);
    temp.scale.setScalar(size);
    temp.updateMatrix();
    batches.get(name).push(temp.matrix.clone());
  }
  function part(name, x, y, z, size, angle = 0, team = '', parent = scene) {
    const base = table.models.getObjectByName(name);
    if (!base) throw new Error('Missing miniature ' + name);
    const mesh = new T.Mesh(table.geometry(name, team), mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(size);
    mesh.rotation.y = angle;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = name;
    for (const joint of base.children) {
      const sub = new T.Mesh(table.geometry(joint.name, team), mat);
      sub.position.copy(joint.position);
      sub.name = joint.name;
      sub.castShadow = sub.receiveShadow = true;
      mesh.add(sub);
    }
    parent.add(mesh);
    return mesh;
  }
  const stage = { scene, keep, rng, models, part, mat, quality, table, code: nation.code };
  const trim = landscape(stage, kind, nation.id, record.kind === 'defense' || nation.id % 6 === 0);
  for (const [name, matrices] of batches) {
    const batch = keep(new T.InstancedMesh(table.geometry(name, ''), mat, matrices.length));
    batch.castShadow = batch.receiveShadow = true;
    matrices.forEach((m, i) => batch.setMatrixAt(i, m));
    scene.add(batch);
  }
  const height = stage.height;
  const delivery = record.kind === 'flight';
  const defense = record.kind === 'defense';
  const initial = defense || delivery ? 0 : 1,
    final = record.won || delivery ? 0 : 1;
  const pad = coast ? -2.26 : -1.87;
  const solid = (color, flatShading = true) => keep(new T.MeshLambertMaterial({ color, flatShading }));
  const cylinder = (radius, base, depth, color, y) => {
    const mesh = new T.Mesh(keep(new T.CylinderGeometry(radius, base, depth, 10)), solid(color));
    mesh.position.set(0.05, y, pad);
    mesh.receiveShadow = mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  };
  cylinder(0.6, 0.74, 0.18, 0x635b53, 0.035);
  cylinder(0.58, 0.63, 0.12, 0xedd8af, 0.17);
  cylinder(0.51, 0.56, 0.08, 0xffbc44, 0.27);
  const flyFlag = standard(stage, pad, teams, banners);
  const ringGeo = keep(new T.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2));
  const ring = (color, y) => {
    const mesh = new T.Mesh(
      ringGeo,
      keep(new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: T.DoubleSide })),
    );
    mesh.position.set(0, y, pad);
    scene.add(mesh);
    return mesh;
  };
  const pulse = ring(white, 0.175);
  const seal = ring(teams[initial], 0.142);
  seal.scale.setScalar(1.02);
  const rays = new T.Group();
  const rayMat = keep(
    new T.MeshBasicMaterial({ color: 0xffde64, transparent: true, opacity: 0.72, depthWrite: false }),
  );
  const rayShape = keep(new T.OctahedronGeometry(1));
  for (let i = 0; i < 14; i++) {
    const a = (TAU * i) / 14;
    const beam = new T.Mesh(rayShape, rayMat);
    beam.scale.set(0.035, i % 2 ? 0.19 : 0.35, 0.035);
    beam.position.set(1.31 * sin(a), 1.31 * cos(a), 0);
    beam.rotation.z = -a;
    rays.add(beam);
  }
  rays.position.set(0.93, 2.54, pad - 0.8);
  scene.add(rays);

  const smoke = keep(
    new T.InstancedMesh(
      keep(new T.DodecahedronGeometry(0.5, 0)),
      keep(
        new T.MeshBasicMaterial({
          color: coast ? 0xc8ffff : 0xffe8bc,
          transparent: true,
          depthWrite: false,
          opacity: coast ? 0.53 : 0.38,
        }),
      ),
      120,
    ),
  );
  smoke.frustumCulled = false;
  scene.add(smoke);
  const badges = teams.map((team) => {
    const mat = keep(
      new T.MeshBasicMaterial({ color: team, transparent: true, opacity: 0.93, depthWrite: false }),
    );
    return mat;
  });
  const actors = [];
  const fx = combatFX(stage, teams);
  let signature, data;

  function setCast(next) {
    data = next;
    const ranks = [cast(next.us), cast(next.them)];
    const stamp = JSON.stringify(ranks);
    if (stamp === signature) return;
    signature = stamp;
    figures.clear();
    actors.length = 0;
    ranks.forEach((counts, side) => {
      const dir = side ? -1 : 1;
      counts.forEach((n, index) => {
        for (let i = 0; i < n; i++) {
          const mesh = part(pieceNames[index], 0, 0, 0, scales[index], dir * 1.22, teams[side], figures);
          const marker = index < 2 ? new T.Mesh(ringGeo, badges[side]) : null;
          if (marker) {
            marker.scale.setScalar(index === 0 ? 0.44 : 1.1);
            figures.add(marker);
          }
          const actor = {
            dir,
            side,
            index,
            mesh,
            i,
            n,
            marker,
            phase: (i + side * 0.71) * 2.17,
            tank: counts[1],
            soldiers: counts[0],
            duel: index === 0 && i === 0 && ranks[1 - side][0] > 0,
          };
          if (index === 0) fx.equip(actor);
          actors.push(actor);
        }
      });
    });
  }
  setCast(record);
  const airship = delivery ? part('aurora', 0, 2, 0, 5.65, 1.15, teams[0]) : null;
  const box = delivery ? part('parcel', 0, 0, 0, 1.05, 0.4) : null;
  const blades = airship?.children ?? [];

  const motes = quality === 'low' ? 44 : 124;
  const confetti = keep(
    new T.InstancedMesh(
      keep(new T.PlaneGeometry(0.087, 0.158)),
      keep(new T.MeshBasicMaterial({ side: T.DoubleSide })),
      motes,
    ),
  );
  confetti.frustumCulled = false;
  const flares = [],
    color = new T.Color();
  for (let i = 0; i < motes; i++) {
    const angle = rng() * TAU,
      range = 1.25 + rng() * 6;
    const palette = [0xffcc3d, 0xffffff, teams[0], 0xff7954, 0x49e7cc];
    confetti.setColorAt(i, color.set(palette[i % palette.length]));
    flares.push({
      x: cos(angle) * range,
      z: sin(angle) * range * 0.51,
      r: angle,
      high: 1.9 + rng() * 3.88,
      delay: rng() * 0.2,
    });
  }
  scene.add(confetti);
  const emit = (x, y, z, w, h, d) => {
    if (smoke.count >= 120) return;
    temp.position.set(x, y, z);
    temp.rotation.set(0, x, 0);
    temp.scale.set(w, h, d);
    temp.updateMatrix();
    smoke.setMatrixAt(smoke.count++, temp.matrix);
  };
  function movement(a, time, p, preview) {
    const { dir, side, index, mesh, i, marker, phase, tank, soldiers } = a;
    const victor = final === side;
    const close = smooth(0.015, 0.495, p);
    const give = smooth(0.55, 0.91, p);
    const moveIn = preview ? 0.66 : close;
    const onGuard = initial === side;
    const gap = onGuard ? 0.28 : 0;
    const avoid = preview ? 0 : give * (victor ? -0.69 : 5.9);
    const walk = onGuard && !preview ? 0.5 : 1;
    const dist = move(4.25 - gap * 5, 1.68 - gap, moveIn) + avoid;
    const fade = preview || victor ? 1 : 1 - smooth(0.632, 0.898, p);
    const running = preview
      ? 0.22
      : clamp((1 - smooth(0.34, 0.52, p)) * walk + smooth(0.52, 0.66, p) * (1 - smooth(0.84, 0.96, p)));
    const pace = time * 10.2 + phase;
    mesh.visible = fade > 0.01;
    if (marker) marker.visible = mesh.visible && (preview || victor || fade > 0.93);
    if (!mesh.visible) return;
    let x,
      y,
      z,
      yaw = dir * 1.15;
    const shore = coast ? -1.23 : 0;
    if (index === 0 || index === 1) {
      const foot = index === 0;
      const col = foot ? i % 3 : i;
      const row = foot ? Math.floor(i / 3) : 0;
      let off = foot ? col * 1.02 + row * 0.35 : i * 1.98 + (soldiers ? 1.89 : 0.47);
      z =
        shore +
        (foot
          ? (tank ? 1.72 : 1.22) - row * 1.08 + col * 0.15
          : (soldiers && soldiers > 3 ? -0.64 : 0.21) - i * 0.91);
      if (coast) z = Math.min(0.46, z);
      x = -dir * (dist + off);
      const melee = a.duel && !preview ? smooth(0.199, 0.358, p) * (1 - smooth(0.6, 0.697, p)) : 0;
      if (melee) {
        const sway = sin(((p - 0.377) * TAU) / 0.094);
        x = move(x, -dir * (0.827 - 0.069 * sway), melee);
        z = move(z, coast ? 0.33 : 1.56, melee);
      }
      y = height(x, z) + 0.017;
      yaw += dir * (0.07 * sin(time * 1.6 + phase) + 0.17);
      if (foot) {
        fx.pose(a, p, !!melee, running, pace, preview, victor);
        yaw = move(yaw, dir * Math.PI * 0.5, melee);
        y += Math.abs(cos(pace)) * 0.059 * running;
      } else {
        y += 0.009 * sin(pace) * running;
        mesh.rotation.x = running * 0.011 * sin(pace * 0.5);
      }
      marker.position.set(x, height(x, z) + 0.049, z);
      if (!preview && running > 0.16 && fade > 0.4) {
        for (let k = 0; k < (foot ? 3 : 6); k++) {
          const age = (time * 1.78 + phase + 0.22 * k) % 1;
          const scale = (1 - age) * running * (foot ? 0.23 : 0.41);
          emit(
            x - dir * (age * 1.25 + (foot ? 0.27 : 1)),
            y + 0.06 + age * 0.38,
            z + 0.2 * cos(k * 7),
            scale * 1.4,
            scale,
            scale,
          );
        }
      }
    } else if (index === 2) {
      // A banked arc in depth. The second wing enters after the first.
      const current = jetPose(a, p, preview, time);
      const { pass } = current;
      ({ x, y, z } = current);
      y += breeze(time + phase);
      yaw = dir * (1.22 + 0.7 * pass);
      mesh.rotation.z = dir * (-0.36 + 0.7 * pass);
      mesh.rotation.x = 0.16 - 0.39 * pass;
      for (let k = 0; k < 10; k++) {
        const d = k * 0.29;
        emit(x - dir * (1.2 + d), y + 0.04 + 0.13 * d, z - 0.3 * d, 0.46, 0.025 + d * 0.03, 0.05 + d * 0.024);
      }
    } else {
      z = 2.7 + i * 1.26 + side * 0.31;
      x = -dir * (dist + i * 1.5 + 0.35);
      y = -0.38 + 0.041 * sin(time * 2 + phase);
      mesh.rotation.x = 0.043 * cos(time * 2.2 + phase);
      mesh.rotation.z = 0.032 * sin(time * 1.2 + phase);
      yaw = dir * 1.39;
      for (let k = 0; k < 12; k++) {
        const age = (time * 1.2 + k * 0.149) % 1;
        emit(
          x - dir * (age * 2.96 - 1),
          -0.233,
          z + (k % 2 ? 1 : -1) * (0.29 + age * 0.42),
          0.42,
          0.069,
          0.17,
        );
      }
    }
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = yaw;
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scales[index] * fade);
  }

  function draw(renderer, aspect, t, p, angle, lens = null) {
    const alt = angle === 1;
    const preview = !!data.preview;
    trim(t);
    smoke.count = 0;
    for (const actor of actors) movement(actor, t, p, preview);
    fx.draw(actors, p, preview);
    smoke.instanceMatrix.needsUpdate = true;
    if (delivery) {
      const f = preview ? 0.475 + 0.06 * sin(t * 0.54) : smooth(-0.1, 1.15, p);
      airship.position.set(
        -8 + f * 16,
        2.33 + breeze(2 * t) + Math.pow(f - 0.49, 2) * 3,
        -0.44 + 1.12 * sin(f * 3.7),
      );
      airship.rotation.y = 1.25 + 0.65 * (f - 0.5);
      airship.rotation.z = 0.06 * sin(t * 1.43);
      for (const b of blades) b.rotation.z = t * 23;
      const drop = smooth(0.38, 0.68, p);
      box.visible = !preview && p > 0.38;
      box.position.set(
        move(-1.32, 0.13, drop),
        0.04 + 2.28 * (1 - drop ** 2) + sin(smooth(0.67, 0.79, p) * Math.PI) * 0.45,
        coast ? -0.08 : 1,
      );
      box.rotation.y = 0.4 + drop * TAU;
    }
    const blink = !preview && p > 0.56;
    const leading = blink ? final : initial;
    const rise =
      preview || initial === final ? 1 : !blink ? 1 - smooth(0.45, 0.56, p) : smooth(0.56, 0.73, p);
    flyFlag(t, leading, rise);
    seal.material.color.set(teams[leading]);
    seal.material.opacity = 0.74 + sin(t * 3.3) * 0.2;
    const push = preview ? (t * 0.3) % 1 : clamp((p - 0.49) / 0.32);
    pulse.scale.setScalar(1 + push * (preview ? 1.38 : 5));
    pulse.material.opacity = (1 - push) * (preview ? 0.5 : 0.91);
    const glow = smooth(0.51, 0.69, p) * (1 - smooth(0.82, 1, p));
    rays.visible = !preview && data.won && glow > 0.02;
    rays.rotation.z = t * 0.34;
    rays.scale.setScalar(glow);
    confetti.visible = !preview && data.won && p > 0.595;
    if (confetti.visible) {
      for (let i = 0; i < motes; i++) {
        const { x, z, r, high, delay } = flares[i];
        const age = clamp((p - 0.59) * 2.56 - delay);
        temp.position.set(
          x * age + sin(r + t * 4) * 0.17,
          1.83 + age * (4 * high - age * (4 * high + 2.5)),
          pad + z * age,
        );
        temp.rotation.set(4 * t + r, 2 * t + high, t * 5 + r);
        temp.scale.setScalar(smooth(0, 0.08, age) * (1 - smooth(0.81, 1, age)));
        temp.updateMatrix();
        confetti.setMatrixAt(i, temp.matrix);
      }
      confetti.instanceMatrix.needsUpdate = true;
    }
    const a = preview ? 0.46 : smooth(0, 1, p);
    const crowd = sum(data.us) + sum(data.them);
    const distance = delivery ? 11.6 : coast ? 12.4 : crowd > 3 ? 10.73 : 9.91;
    // Keep the figures readable even in the narrow troop panel. The
    // desktop playback uses a gentle lateral dolly, plus an optional crane.
    const tall = aspect < 1.74 ? 1.74 / aspect : 1;
    camera.aspect = aspect;
    camera.fov =
      (2 *
        Math.atan((Math.tan(0.356) * Math.min(1.45, tall) * Math.min(1, 2.41 / aspect)) / (lens?.zoom ?? 1)) *
        180) /
      Math.PI;
    const arc = (preview ? 0.035 * sin(t * 0.4) : move(-0.29, 0.21, a)) + (lens?.yaw ?? 0);
    const aerial = crowd > 0 && crowd === data.us[2] + data.them[2];
    const small = crowd <= 2;
    const impact = smooth(0.22, 0.392, p) * (1 - smooth(0.55, 0.795, p));
    const zoom =
      preview || alt || delivery
        ? 0
        : angle === 2
          ? 0.25 + (aerial ? 0.037 : 0.14) * impact
          : aerial
            ? 0.062 * impact
            : small && !coast
              ? 0.12 + (data.them[0] && data.us[0] ? 0.19 : 0.044) * impact
              : 0.04 * impact;
    const dist = distance * (1 + (alt ? 0.09 : 0) - 0.075 * a - zoom);
    const high = coast ? 3.78 : 2.49;
    const follow = angle === 2 || aerial;
    const aimY = follow && aerial ? 2.55 : delivery ? 2.14 : coast ? 1.02 : 1.52;
    const lean = preview || alt ? 0 : zoom * (aerial ? -0.65 : 2.14);
    const height = (alt ? 8.75 : high + 0.22 * cos(a * Math.PI) - lean) + (lens?.rise ?? 0);
    const targetY = (alt ? 0.34 : aimY - (!aerial && small ? impact * 0.28 : 0)) + (lens?.y ?? 0);
    const pan = lens?.x ?? 0;
    camera.position.set(sin(arc) * dist, Math.max(0.87, height), cos(arc) * dist);
    camera.lookAt(cos(arc) * pan, targetY, (coast ? 0 : -0.52) - sin(arc) * pan);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  return {
    draw,
    setCast,
    dispose: () => {
      for (const item of owned) item.dispose();
      scene.clear();
    },
  };
}
