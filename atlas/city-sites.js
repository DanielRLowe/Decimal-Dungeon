// Align the 128 m game pads to a 32 m planning grid in local metres.
// Reserve all six sites together so that construction order never moves them.
const STEP = 32,
  WATER = 1,
  GREEN = 2,
  ROAD = 4,
  TRACK = 8,
  RESERVED = 16,
  STREAM = 32;

function zones(db, ax, ay) {
  const [west, north, east, south] = db.bounds;
  // Only inspect the neighbourhood the player sees at city scale.
  const left = Math.ceil(Math.max(west, ax - 1600) / STEP),
    top = Math.ceil(Math.max(north, ay - 1600) / STEP);
  const width = Math.floor(Math.min(east, ax + 1600) / STEP) - left + 1,
    height = Math.floor(Math.min(south, ay + 1600) / STEP) - top + 1;
  const mask = new Uint8Array(width * height);

  // Scan each polygon with even-odd fill, retaining islands in rivers.
  const hits = [];
  for (const feature of db.land) {
    const flag = feature[0] === 'water' ? WATER : GREEN;
    const outline = feature[1];
    let low = height,
      high = -1;
    for (let i = 1; i < outline.length; i += 2) {
      const y = outline[i] / STEP - top;
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
    for (let row = Math.max(0, Math.ceil(low)); row < high && row < height; row++) {
      const y = (row + top) * STEP;
      hits.length = 0;
      for (let r = 1; r < feature.length; r++) {
        const ring = feature[r];
        let a = ring.at(-2),
          b = ring.at(-1);
        for (let i = 0; i < ring.length; i += 2) {
          const x1 = ring[i],
            y1 = ring[i + 1];
          if (b > y !== y1 > y) hits.push((a + ((y - b) * (x1 - a)) / (y1 - b)) / STEP - left);
          a = x1;
          b = y1;
        }
      }
      if (hits.length > 2) hits.sort((a, b) => a - b);
      else if (hits[0] > hits[1]) hits.reverse();
      for (let i = 0; i + 1 < hits.length; i += 2) {
        for (let col = Math.max(0, Math.ceil(hits[i])); col < hits[i + 1] && col < width; col++)
          mask[row * width + col] |= flag;
      }
    }
  }

  // Include narrow rivers and major streets even when their entire width
  // fits between two rows of samples.
  for (const [rank, , line] of db.roads) {
    if (rank < 3 && rank >= 0) continue;
    const flag = rank === -3 ? STREAM : rank === -2 ? TRACK : ROAD;
    for (let i = 2; i < line.length; i += 2) {
      const x = line[i - 2],
        y = line[i - 1],
        dx = line[i] - x,
        dy = line[i + 1] - y;
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / (STEP / 2)));
      for (let k = 0; k <= n; k++) {
        const col = Math.round((x + (dx * k) / n) / STEP) - left,
          row = Math.round((y + (dy * k) / n) / STEP) - top;
        if (col >= 0 && row >= 0 && col < width && row < height) mask[row * width + col] |= flag;
      }
    }
  }

  function reserve(x, y, radius) {
    const cx = x / STEP - left,
      cy = y / STEP - top,
      r = radius / STEP;
    for (let row = Math.max(0, Math.ceil(cy - r)); row <= cy + r && row < height; row++) {
      for (let col = Math.max(0, Math.ceil(cx - r)); col <= cx + r && col < width; col++) {
        if ((col - cx) ** 2 + (row - cy) ** 2 < r * r) mask[row * width + col] |= RESERVED;
      }
    }
  }
  return { mask, width, height, left, top, reserve };
}

const offsets = {
  industry: [0, 0],
  harbor: [0, -320],
  rail: [-420, 170],
  city: [450, -280],
  university: [-330, -330],
  airport: [180, 560],
};

export function projectSites(db) {
  const places = Object.values(db.poi);
  const [ax, ay] = db.featured && places.length ? places[0] : [0, 0];
  const { mask, width, height, left, top, reserve } = zones(db, ax, ay);
  for (const [x, y] of places) reserve(x, y, 145);

  // A water-free plot is more important than the exact target distance.
  // On small islands let the edge of a pad overhang if no dry plot fits.
  const costs = new Float32Array(mask.length),
    shore = new Uint8Array(mask.length);
  for (let row = 2; row < height - 2; row++) {
    for (let col = 2; col < width - 2; col++) {
      const i = row * width + col;
      if (mask[i] & (RESERVED | WATER | STREAM)) continue;
      let penalty = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let j = i + dy * width - 2; j <= i + dy * width + 2; j++) {
          const f = mask[j];
          if (f & (WATER | STREAM)) penalty += 100000;
          if (f & GREEN) penalty += 24;
          if (f & ROAD) penalty += 125;
        }
      }
      if (mask[i] & GREEN) penalty += 18000;
      if (mask[i] & ROAD) penalty += 18000;
      costs[i] = penalty;
      for (let d = 3; d <= 5; d++) {
        if (
          (mask[i - d * width] |
            mask[i + d * width] |
            (col >= d ? mask[i - d] : 0) |
            (col + d < width ? mask[i + d] : 0)) &
          WATER
        ) {
          shore[i] = 1;
          break;
        }
      }
    }
  }

  const sites = {};
  for (const [key, [ox, oy]] of Object.entries(offsets)) {
    let best = Infinity,
      chosen;
    for (let row = 2; row < height - 2; row++) {
      const y = (row + top) * STEP,
        dy = y - ay;
      for (let col = 2; col < width - 2; col++) {
        const i = row * width + col;
        if (mask[i] & (RESERVED | WATER | STREAM)) continue;
        const x = (col + left) * STEP,
          dx = x - ax;
        const distance = Math.sqrt((dx - ox) ** 2 + (dy - oy) ** 2);
        let score = costs[i] + distance;
        if (key === 'industry' && db.featured) {
          if (distance < 250 || distance > 400) score += 6000;
          score += Math.max(0, 240 - Math.abs(dx)) + Math.max(0, -dy) * 1.8;
        }
        if (key === 'harbor' && !shore[i]) score += 9000;
        if (key === 'rail' && mask[i] & TRACK) score -= 260;
        if (score < best) {
          best = score;
          chosen = [x, y];
        }
      }
    }
    if (!chosen) throw Error('Insufficient dry sites in ' + db.code);
    sites[key] = chosen;
    reserve(...chosen, 192);
  }
  return sites;
}
