import * as T from 'three';
import { skylineSize } from './scenic.js';
import terrain from './terrain.json';

// The four Godot heightfields are embedded at build time. Local file mode
// needs no fetch, native plug-in, WASM runtime or cross-origin headers.
const { width: W, height: H, left, back, step } = terrain;
const surfaces = new Map();
export const clamp = (n) => Math.min(1, Math.max(0, n));
export const smooth = (lo, hi, x) => {
  const a = clamp((x - lo) / (hi - lo));
  return a * a * (3 - 2 * a);
};
const lerp = (a, b, t) => a + (b - a) * t;
export function randomSource(n) {
  let i = n | 0;
  return () => (i = (Math.imul(i, 1664525) + 1013904223) >>> 0) / 4294967296;
}
const palettes = {
  canopy: ['#18875a', '#9bc854', '#147064', '#379582', '#f5bc74'],
  glacier: ['#93b3ce', '#fff9ec', '#6996c7', '#7294b6', '#9de3ed'],
  valley: ['#58a449', '#afcb55', '#29755a', '#6c85a4', '#efbd78'],
  summit: ['#49976f', '#a2bd72', '#205358', '#566e8e', '#bddee9'],
  dunes: ['#d77a41', '#ffe693', '#cb6734', '#b04539', '#fff4cc'],
  harbor: ['#49ac71', '#abd950', '#22836e', '#499399', '#ffe69a'],
};
export function relief(kind) {
  if (surfaces.has(kind)) return surfaces.get(kind);
  const bytes = Uint8Array.from(atob(terrain.fields[kind]), (c) => c.charCodeAt(0));
  const y = (i) => {
    const elevation = bytes[2 * i] / 12 - 1.5;
    // Keep the crest visible above the town even in a wide preview.
    return elevation * (1 - smooth(1.5, 10, elevation) * (kind === 'summit' ? 0.43 : 0.28));
  };
  const sample = (x, z) => {
    const u = clamp((x - left) / (step * (W - 1))) * (W - 1),
      v = clamp((z - back) / (step * (H - 1))) * (H - 1);
    const i = Math.min(W - 2, Math.floor(u)),
      j = Math.min(H - 2, Math.floor(v));
    const a = j * W + i,
      b = a + W;
    return lerp(lerp(y(a), y(a + 1), u - i), lerp(y(b), y(b + 1), u - i), v - j);
  };
  const [grass, meadow, pine, stone, beach] = palettes[kind].map((c) => new T.Color(c));
  const snow = new T.Color('#f7fcff'),
    color = new T.Color();
  const vertices = [],
    colors = [],
    indices = [];
  const rng = randomSource(600);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      const x = left + i * step,
        z = back + j * step,
        h = y(k);
      const g = bytes[k * 2 + 1] / 255;
      vertices.push(x, h, z);
      const steep = Math.abs(y(Math.min(k + 1, W * H - 1)) - h) + Math.abs(y(Math.min(k + W, W * H - 1)) - h);
      const highland = smooth(1, 6, h + g);
      const frost =
        kind === 'glacier'
          ? smooth(1.5, 4.32, h + g * 1.46 - steep * 1.74)
          : kind === 'summit'
            ? smooth(4.82, 5.55, h + g * 1.46 - steep * 1.6)
            : kind === 'valley'
              ? smooth(6.6, 7.7, h + g * 1.5 - steep * 1.45)
              : 0;
      color
        .copy(grass)
        .lerp(meadow, smooth(0.26, 0.77, g) * 0.89)
        .lerp(pine, smooth(0.1, 3.5, h + g) * 0.85)
        .lerp(stone, highland * 0.8 + smooth(0.36, 0.9, steep) * 0.2)
        .lerp(beach, 1 - smooth(-0.21, 0.02, h + 0.05))
        .lerp(snow, frost)
        .multiplyScalar(0.91 + rng() * 0.11);
      if (kind === 'glacier') color.lerp(snow, 0.49 + 0.22 * g);
      if (kind === 'harbor' && z > 0) color.lerp(beach, smooth(-0.18, 0.68, z));
      colors.push(color.r, color.g, color.b);
      if (i < W - 1 && j < H - 1) {
        if ((i + j) % 2) indices.push(k, k + W, k + 1, k + 1, k + W, k + W + 1);
        else indices.push(k, k + W, k + W + 1, k, k + W + 1, k + 1);
      }
    }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const description = { geometry, sample };
  surfaces.set(kind, description);
  return description;
}

const sunny = {
  sky: 0x168bd4,
  air: 0xc0e7ed,
  rim: 0xfff3ce,
  light: 0xfff4d9,
  under: 0x9cb9e3,
  sparkle: 0xf9fbff,
  ocean: 0x037695,
  shallows: 0x25d6c6,
};
const sunset = {
  sky: 0x677dd6,
  air: 0xffd7aa,
  rim: 0xffbd78,
  light: 0xffdda5,
  under: 0xc2bada,
  sparkle: 0xffef9e,
  ocean: 0x3876a1,
  shallows: 0x84c4be,
};
const ice = {
  sky: 0x3778c4,
  air: 0xc1e2f5,
  rim: 0xfff2db,
  light: 0xffeace,
  under: 0xc4d0f4,
  sparkle: 0xffffff,
  ocean: 0x276ea6,
  shallows: 0x6be6eb,
};

const warm = { ...sunny, sky: 0x3083b3, air: 0xffe5be, ocean: 0x0c7d9f, shallows: 0x72e1c2 };
const tropics = { ...sunny, sky: 0x2478cd, air: 0x9de1d5, under: 0x95bfc0 };
const upper = `
varying vec3 viewRay;
void main(){
  viewRay=position;
  vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
  gl_Position=p.xyww;
}`;
const haze = `
uniform vec3 zenith,air,rim;
uniform vec3 lightDir;
varying vec3 viewRay;
void main(){
 vec3 v=normalize(viewRay);
 vec3 color=mix(air,zenith,smoothstep(-.08,.43,v.y));
 float sun=max(0.,dot(v,lightDir));
 color+=rim*(pow(sun,46.)*.46+pow(sun,600.)*.75);
 color=mix(color,vec3(1.,1.,.9),smoothstep(.99895,.99908,sun));
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
}`;
const waves = `
uniform float time;
uniform vec3 deep,shallows,light;
varying vec3 onSea;
float rhash(vec2 uv){return fract(sin(dot(uv,vec2(13.51,36.59)))*848.87);}
void main(){
  vec2 uv=onSea.xz;
  float r=sin(uv.y*11.+.67*sin(uv.x*2.5+time*1.2)+time*2.2);
  float s=cos(uv.y*18.+sin(uv.x*2.+time)+time*1.3);
  float t=cos(uv.x*2.23+uv.y*2.2-time);
  float caustic=.57+.18*r+.09*t+.09*s;
  vec3 color=mix(deep,shallows,caustic);
  float glint=smoothstep(1.96,2.02,.9*r+.9*s+t*.35);
  float strip=rhash(floor(uv*vec2(2.,18.)+vec2(time,0.)));
  glint+=smoothstep(.93,.995,strip)*max(0.,s)*.24;
  gl_FragColor=vec4(mix(color,light,glint),1.);
  #include <colorspace_fragment>
}`;

// A dirt lane and meadow strips hug the same interpolated surface the
// figures stand on. There is no flat backdrop or full-screen texture.
function ribbon(stage, curve, width, tint) {
  const verts = [],
    idx = [];
  for (let j = 0; j <= 96; j++) {
    const t = j / 96;
    const [x, z] = curve(t),
      [x2, z2] = curve(t + 0.001);
    const unit = (width / Math.hypot(x2 - x, z2 - z)) * 0.5;
    for (const side of [unit, -unit]) {
      const u = x - (z2 - z) * side,
        v = z + (x2 - x) * side;
      verts.push(u, stage.height(u, v) + 0.066, v);
    }
    const i = 2 * j;
    if (j) idx.push(i - 2, i - 1, i, i, i - 1, i + 1);
  }
  const geo = stage.keep(new T.BufferGeometry());
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new T.Mesh(geo, stage.keep(new T.MeshLambertMaterial({ color: tint, side: T.DoubleSide })));
  mesh.receiveShadow = true;
  stage.scene.add(mesh);
}

export function landscape(stage, kind, id, evening) {
  const { scene, keep, rng, models, part, quality } = stage;
  const coast = kind === 'harbor',
    desert = kind === 'dunes';
  const snow = kind === 'glacier',
    jungle = kind === 'canopy';
  const colors = evening
    ? sunset
    : snow || kind === 'summit'
      ? ice
      : desert
        ? warm
        : jungle
          ? tropics
          : sunny;
  const pigment = (name) => ({ value: new T.Color(colors[name]) });
  const { geometry, sample } = relief(kind);
  stage.height = sample;
  const ground = new T.Mesh(geometry, stage.mat);
  ground.receiveShadow = true;
  scene.add(ground);
  scene.fog = new T.FogExp2(colors.air, evening ? 0.029 : 0.025);
  const ambient = new T.HemisphereLight(evening ? 0xfff2ee : 0xfffbeb, colors.under, evening ? 1.54 : 1.38);
  const sun = new T.DirectionalLight(colors.light, evening ? 2.58 : 2.36);
  sun.position.set(-8, 11, 2.5);
  sun.castShadow = quality !== 'low';
  sun.shadow.mapSize.setScalar(quality === 'high' ? 2048 : 1024);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 0.2, far: 42 });
  sun.shadow.normalBias = 0.017;
  sun.shadow.bias = -0.00028;
  sun.shadow.radius = 2;
  keep(sun.shadow);
  const rim = new T.DirectionalLight(colors.rim, 0.85);
  rim.position.set(3, 3, -5);
  scene.add(sun, ambient, rim);
  const sky = new T.Mesh(
    keep(new T.BoxGeometry(1, 1, 1)),
    keep(
      new T.ShaderMaterial({
        uniforms: {
          zenith: pigment('sky'),
          air: pigment('air'),
          rim: pigment('rim'),
          lightDir: { value: new T.Vector3(-0.42, 0.192, -1).normalize() },
        },
        vertexShader: upper,
        fragmentShader: haze,
        side: T.BackSide,
        depthWrite: false,
        fog: false,
      }),
    ),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  scene.add(sky);
  const uniforms = {
    time: { value: 0 },
    deep: pigment('ocean'),
    shallows: pigment('shallows'),
    light: pigment('sparkle'),
  };
  const water = new T.Mesh(
    keep(new T.PlaneGeometry(72, 64).rotateX(-Math.PI / 2)),
    keep(
      new T.ShaderMaterial({
        uniforms,
        vertexShader: `
    varying vec3 onSea;
    void main(){vec4 p=modelMatrix*vec4(position,1.);onSea=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
        fragmentShader: waves,
      }),
    ),
  );
  water.position.set(0, -0.27, -18);
  scene.add(water);

  const lane = coast ? -0.81 : 0.41;
  ribbon(
    stage,
    (t) => [(t - 0.5) * 25, lane + 0.26 * Math.sin(t * 11)],
    coast ? 0.85 : 1.47,
    snow ? 0x9bc1d9 : desert ? 0xf1ae5c : 0xefd094,
  );
  ribbon(
    stage,
    (t) => [Math.sin(t * 11) * t * 4, -13 * t + lane],
    0.66,
    snow ? 0xbcd2d9 : desert ? 0xd8733f : 0xdeb983,
  );

  const clouds = new T.Group();
  const puff = keep(new T.IcosahedronGeometry(1, 0));
  const mist = keep(new T.MeshLambertMaterial({ color: evening ? 0xffc5a6 : 0xfffffc, flatShading: true }));
  const cloudsBatch = keep(new T.InstancedMesh(puff, mist, 65));
  const cloud = new T.Object3D();
  clouds.add(cloudsBatch);
  for (let i = 0; i < 13; i++) {
    const x = (rng() - 0.5) * 68,
      h = 4.3 + rng() * 4,
      z = -18 - rng() * 29;
    for (let n = 0; n < 5; n++) {
      const v = 1 - Math.abs(n - 2) / 3;
      cloud.position.set(x + n * 1.5, h + v * rng(), z);
      cloud.scale.set(1.8 + rng(), v * (0.8 + rng()), 1.4);
      cloud.updateMatrix();
      cloudsBatch.setMatrixAt(i * 5 + n, cloud.matrix);
    }
  }
  scene.add(clouds);
  const silhouette = skylineSize(stage.code);
  let rotor;
  if (silhouette) {
    // Keep the skyline beyond both lines of figures, clear of the route
    // to the central flag. Each landmark is one mesh and one draw.
    const key = 'site/' + stage.code;
    const m = new T.Mesh(
      stage.table.geometry(key, ''),
      keep(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })),
    );
    m.scale.setScalar(silhouette);
    const x = -5.14,
      z = -6.75;
    m.position.set(x, sample(x, z) - 0.08, z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  } else {
    const tower = coast ? 'beacon' : 'mill';
    const windmill = part(tower, -4.95, 0, -4.25, coast ? 3.83 : 3.34, 0.26);
    windmill.position.y = sample(-4.95, -4.25) - 0.05;
    rotor = windmill.getObjectByName('vanes');
  }
  const village = (x, z, k, a) => models('villa', x, sample(x, z) - 0.02, z, k, a);
  for (const [x, z, k, a] of [
    [2.1, -4.5, 1.52, -0.41],
    [3.6, -4.9, 1.28, -0.2],
    [4.9, -3.7, 1.02, -0.59],
    [-3, -5, 1.33, 0.45],
    [-2, -5.7, 0.97, 0.1],
    [1.45, -6.4, 1.48, 0.4],
    [-4.7, -6.2, 1.15, 0.6],
  ])
    if (!silhouette || x > -2.5) village(x, z, k, a);
  if (coast) {
    models('port', 5.2, -0.17, 0.3, 2.66, -0.34);
  }
  for (let i = 0; i < 134; i++) {
    const x = 42 * rng() - 21,
      z = -0.35 - 23 * rng(),
      y = sample(x, z);
    if (silhouette && x < 0 && z > -10) continue;
    if (Math.abs(x) < 1.5 || (Math.abs(x) < 6 && z > -7) || y < -0.05 || y > 7 || (desert && rng() > 0.22))
      continue;
    const tree = jungle || ((coast || desert) && z > -14) ? 'palm' : 'tree';
    models(tree, x, y - 0.22 - Math.abs(y - sample(x + 0.4, z)), z, 1.14 + rng() * 1.72, rng() * 6.3);
  }
  for (const [x, z, k] of [
    [-6.2, -2, 2.56],
    [-3.9, -3, 1.52],
    [-2.03, -4.2, 1.14],
    [2.6, -3.36, 1.36],
    [5.5, -5.38, 2.36],
    [6.2, -3.12, 1.58],
    [-1.2, -5.1, 0.86],
    [3.8, -6.2, 2.45],
  ]) {
    if (silhouette && x < 0 && x > -5.9) continue;
    models(coast || desert || jungle ? 'palm' : 'tree', x, sample(x, z) - 0.05, z, k, rng() * 6.28);
  }
  // Shore stones, flowers and the wheat field stay a handful of draw
  // calls even when several hundred pieces are visible at once.
  const flower = keep(new T.DodecahedronGeometry(0.5, 0));
  const daisy = keep(new T.MeshLambertMaterial({ flatShading: true }));
  const field = keep(new T.InstancedMesh(flower, daisy, 390));
  field.count = 0;
  const obj = new T.Object3D(),
    color = new T.Color();
  for (let i = 0; i < 390; i++) {
    const x = rng() * 18 - 9,
      z = rng() * 9 - 5.3,
      y = sample(x, z);
    if (y < -0.07 || Math.abs(z - lane) < 1 || (Math.abs(x) < 1.2 && z < 0.8)) continue;
    const size = 0.035 + 0.088 * rng();
    obj.position.set(x, y + 0.018, z);
    obj.scale.set(size, size * 1.6, size);
    obj.updateMatrix();
    field.setMatrixAt(field.count, obj.matrix);
    field.setColorAt(
      field.count++,
      color.setHex(
        (snow
          ? [0xf7fcff, 0xadcde1, 0xc4e3fc, 0x759cc5]
          : desert
            ? [0xe7803c, 0xffcf36, 0xfcab49]
            : [0xffb62c, 0xe36442, 0xffffee, 0x619749])[i % (desert ? 3 : 4)],
      ),
    );
  }
  scene.add(field);
  for (let i = 0; i < 47; i++) {
    const x = rng() * 17 - 8.5,
      z = coast ? 0.85 + rng() * 0.75 : 2.7 + rng() * 1.73;
    if (Math.abs(x) < 2.5) continue;
    models('rock', x, sample(x, z) - 0.05, z, rng() * 0.7 + 0.13, rng() * 6);
  }
  if (!coast) {
    // Fence line winding down the meadow.
    const timber = keep(new T.BoxGeometry());
    const wood = keep(new T.MeshLambertMaterial({ color: 0xac6e40 }));
    const rails = keep(new T.InstancedMesh(timber, wood, 42));
    rails.count = 0;
    for (let i = 0; i < 14; i++) {
      const x = (i < 7 ? -8 : 3) + (i % 7) * 0.82,
        z = -1.7 + 0.035 * x;
      const y = sample(x, z);
      for (const [w, h, dx, dy] of [
        [0.09, 0.61, 0, 0.27],
        [0.84, 0.08, 0.41, 0.24],
        [0.84, 0.08, 0.41, 0.46],
      ]) {
        if (dx && i % 7 === 6) continue;
        obj.position.set(x + dx, y + dy, z);
        obj.scale.set(w, h, 0.09);
        obj.updateMatrix();
        rails.setMatrixAt(rails.count++, obj.matrix);
      }
    }
    rails.castShadow = true;
    scene.add(rails);
  }
  const weather = flurries(stage, snow, desert, jungle, evening);
  return (time) => {
    weather?.(time);
    uniforms.time.value = time;
    clouds.position.x = Math.sin(0.022 * time) * 5;
    if (rotor) rotor.rotation.z = -time * 0.68;
  };
}

// Each flake, petal or mote is a tiny 3D instance. Seek directly to any
// frame without retaining particles across visits to a different country.
function flurries({ scene, keep, rng, quality }, snow, desert, jungle, evening) {
  if (quality === 'low' || (!snow && !desert && !jungle && !evening)) return;
  const count = snow ? 254 : desert ? 110 : jungle ? 68 : 54;
  const geometry = keep(new T.OctahedronGeometry(1));
  const material = keep(
    new T.MeshBasicMaterial({
      color: snow ? 0xf6ffff : evening ? 0xffde69 : jungle ? 0xf6ff81 : 0xffb439,
      transparent: true,
      opacity: snow ? 0.83 : desert ? 0.49 : 0.72,
      depthWrite: false,
    }),
  );
  const drift = keep(new T.InstancedMesh(geometry, material, count));
  drift.frustumCulled = false;
  scene.add(drift);
  const particles = Array.from({ length: count }, () => ({
    x: rng() * 24 - 12,
    y: rng() * 8,
    z: 3 - rng() * 17,
    r: 0.013 + rng() * 0.029,
    s: rng() * 0.64 + 0.85,
  }));
  const o = new T.Object3D();
  return (t) => {
    let i = 0;
    for (const a of particles) {
      const u = t * a.s + a.y;
      const size = a.r * (snow ? 1 : 0.8 + 0.52 * Math.sin(u * 3));
      o.scale.set(size * (desert ? 3.5 : 1), size * (desert ? 0.31 : 1), size * 0.68);
      o.rotation.set(u * 0.26, u, desert ? 0.04 * u : 2 * u);
      o.position.set(
        desert ? ((a.x + 12 + u * 2.87) % 24) - 12 : a.x + Math.sin(u * 0.97) * 0.94,
        snow ? 8 - ((u * 1.04) % 8.52) : 0.11 + a.y * (desert ? 0.29 : 0.63) + 0.23 * Math.sin(u * 1.4),
        a.z + Math.cos(u) * 0.45,
      );
      o.updateMatrix();
      drift.setMatrixAt(i++, o.matrix);
    }
    drift.instanceMatrix.needsUpdate = true;
  };
}
