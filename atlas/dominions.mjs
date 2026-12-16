// Far-away lettering follows connected political territory. The original
// country names and hit areas are still used for search and local views.
export function domains(lands, s, shapes, at) {
  const visited = new Set(),
    labels = new Map();
  for (const n of lands) {
    const owner = s.owners[n.id];
    if (owner < 0 || visited.has(n.id) || s.countries[n.id].rebels) continue;
    const members = new Set([n.id]);
    for (const id of members) {
      visited.add(id);
      for (const next of lands[id].neighbors) {
        if (!lands[id].seaNeighbors.includes(next) && s.owners[next] === owner && !s.countries[next].rebels)
          members.add(next);
      }
    }
    if (members.size < 3) continue;
    const sorted = [...members].sort((a, b) => shapes[b].size - shapes[a].size);
    if (shapes[sorted[0]].size < 12) continue;
    const inside = (x, y) => members.has(at(x, y));
    const guide = sweep(
      sorted.slice(0, 12).map((id) => lands[id]),
      inside,
    );
    if (!guide) continue;
    const size = Math.sqrt(sorted.reduce((a, id) => a + shapes[id].size ** 2, 0));
    const label = { owner, main: sorted[0], guide, size, members };
    for (const id of sorted) labels.set(id, label);
  }
  return labels;
}

// Test a small fan of lines through the largest land areas. Tolerate
// tiny lakes but avoid running a name across oceans or a neighboring
// country. Favor broad, nearly horizontal swaths over thin diagonals.
function sweep(seeds, inside) {
  let best = 28,
    guide = null;
  for (const center of seeds) {
    const { x, y } = center;
    if (!inside(x, y)) continue;
    for (let tilt = -7; tilt <= 7; tilt++) {
      const angle = (tilt * Math.PI) / 16,
        c = Math.cos(angle),
        s = Math.sin(angle);
      const point = (dist, side = 0) => [x + c * dist - s * side, y + s * dist + c * side];
      function end(dir) {
        let last = 0;
        for (let d = 2; d <= 370; d += 2) {
          if (inside(...point(dir * d))) last = d;
          else if (d - last > 4) break;
        }
        return last;
      }
      const l = end(-1),
        r = end(1),
        width = l + r;
      if (width < best) continue;
      const mid = (r - l) / 2;
      let area = 0;
      for (let i = -4; i <= 4; i++) {
        for (const sign of [-1, 1])
          if (inside(...point(mid + i * width * 0.087, sign * width * 0.067))) area++;
      }
      const score = width * (0.65 + 0.35 * c) * (0.48 + (0.52 * area) / 18);
      if (score > best) {
        best = score;
        guide = [point(mid - width * 0.418), point(mid + width * 0.418), 0.027];
      }
    }
  }
  return guide;
}

// The map never sends this buffer to the GPU. Rasterize the immutable
// country IDs once, so the layout can sample many points cheaply.
export function countryGrid(paths) {
  const grid = document.createElement('canvas');
  grid.width = 1000;
  grid.height = 540;
  const ink = grid.getContext('2d', { willReadFrequently: true });
  paths.forEach((path, id) => {
    const i = id + 1;
    ink.fillStyle = 'rgb(' + (i % 256) + ',' + (i >> 8) + ',0)';
    ink.fill(path, 'evenodd');
  });
  const bytes = ink.getImageData(0, 0, 1000, 540).data;
  return (x, y) => {
    if (y < 0 || y >= 540) return -1;
    const i = 4 * (Math.floor(y) * 1000 + ((Math.floor(x) + 1000) % 1000));
    return bytes[i] + 256 * bytes[i + 1] - 1;
  };
}
