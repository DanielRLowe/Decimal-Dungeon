import * as T from 'three';

// Each replay has one permanent mast. Only the cloth moves when the
// location changes hands. A small local canvas rasterizes bundled SVG
// flags at the same resolution on WebKit and Chromium.
function fabric(keep, color, src) {
  const canvas = document.createElement('canvas');
  const w = (canvas.width = 384),
    h = (canvas.height = 288);
  const g = canvas.getContext('2d');
  const map = keep(new T.CanvasTexture(canvas));
  map.colorSpace = T.SRGBColorSpace;
  const trim = () => {
    g.fillStyle = '#f4ba55';
    g.fillRect(0, h - 7, w, 7);
    g.fillRect(0, 0, 6, h);
    g.strokeStyle = 'rgba(44,30,11,.22)';
    g.lineWidth = 2;
    g.strokeRect(3, 3, w - 6, h - 6);
    map.needsUpdate = true;
  };
  // A compass standard marks a practice opponent or an uprising.
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  g.save();
  g.translate(w / 2, h / 2);
  g.fillStyle = '#fff2ce';
  g.strokeStyle = '#fff2ce';
  g.lineWidth = 8;
  g.beginPath();
  g.arc(0, 0, 68, 0, Math.PI * 2);
  g.stroke();
  for (let i = 0; i < 8; i++) {
    g.beginPath();
    g.moveTo(-16, 0);
    g.lineTo(0, i % 2 ? -54 : -108);
    g.lineTo(16, 0);
    g.fill();
    g.rotate(Math.PI / 4);
  }
  g.restore();
  trim();
  if (src) {
    const image = new Image();
    image.onload = () => {
      g.drawImage(image, 0, 0, w, h);
      trim();
    };
    map.addEventListener('dispose', () => {
      image.onload = null;
    });
    image.src = src;
  }
  return map;
}

export function standard({ scene, keep }, pad, teams, banners) {
  function solid(shape, color, x, y) {
    const mesh = new T.Mesh(keep(shape), keep(new T.MeshLambertMaterial({ color, flatShading: true })));
    mesh.position.set(x, y, pad);
    mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  }
  solid(new T.CylinderGeometry(0.035, 0.056, 2.86, 10), 0x51546a, 0.05, 1.73);
  solid(new T.CylinderGeometry(0.16, 0.21, 0.18, 10), 0x313b4b, 0.05, 0.4);
  solid(new T.CylinderGeometry(0.12, 0.16, 0.06, 10), 0xffb941, 0.05, 0.51);
  solid(new T.OctahedronGeometry(0.115), 0xffc64a, 0.05, 3.22).scale.y = 1.51;
  solid(new T.CylinderGeometry(0.009, 0.01, 2.44, 6), 0xdab878, -0.04, 1.84);
  const maps = teams.map((c, i) => fabric(keep, c, banners[i]));
  const grid = keep(new T.PlaneGeometry(1, 1, 24, 6));
  const { uv, position } = grid.attributes;
  const colors = new T.Float32BufferAttribute(new Float32Array(position.count * 3), 3);
  grid.setAttribute('color', colors);
  const material = keep(new T.MeshBasicMaterial({ map: maps[0], side: T.DoubleSide, vertexColors: true }));
  const flag = new T.Mesh(grid, material);
  flag.frustumCulled = false;
  flag.castShadow = true;
  scene.add(flag);
  return (t, leading, rise) => {
    material.map = maps[leading];
    flag.position.set(0.076, 0.53 + 2.56 * rise, pad);
    // The hoist stays taut against the pole. Wind propagates out to
    // the free edge, with short folds riding a longer wave.
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i);
      const wave = 7.1 * u - 3.7 * t + 0.58 * v,
        fold = wave * 1.84 + 0.6 * t;
      const dy = (0.016 + 0.062 * u) * Math.sin(wave * 0.75);
      const z = u * (0.143 * Math.sin(wave) + 0.053 * Math.sin(fold));
      const luma = 0.844 + 0.132 * Math.cos(wave) + u * 0.091 * Math.cos(fold) + 0.04 * v;
      const height = Math.min(1, rise * 3 + 0.08);
      position.setXYZ(i, 1.58 * u + z * 0.27, ((v - 1) * 1.135 - 0.11 * u + dy * u) * height, z);
      colors.setXYZ(i, luma, luma, luma);
    }
    position.needsUpdate = true;
    colors.needsUpdate = true;
  };
}
