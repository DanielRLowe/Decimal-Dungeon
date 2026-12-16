/* Atlas Command's local map workshop. Save a recipe, never imported path markup.
   Build the playable board once before the strategy and rendering code loads. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const base = node ? require('./campaign-data.js') : root.DungeonCampaign;
  const caps = node ? require('./capitals.js') : root.DungeonCapitals;
  const clip = node ? require('./atlas-clip.js') : root.polygonClipping;
  if (node) require('./atlas-ui/regions.js');
  const places = root.AtlasRegions;
  const storageKey = 'atlas-command.borders.v1',
    originalKey = 'atlas-command.world.v1';
  const { NATIONS: original, WIDTH, HEIGHT } = base;
  const MAX_COUNTRIES = 24,
    MAX_POINTS = 96;
  const fail = (reason) => {
    throw new Error(reason);
  };

  // Natural Earth 1:50m admin-0 v5.1.1 and 1:10m populated places, public domain. In the source order of
  // campaign-data.js landPath, these counts identify each unused land outline.
  // Build with scripts/build-atlas-territories.py when the base roster changes.
  // BEGIN territory index
  const extra = [
    ['Northern Mariana Islands', 'Micronesia', 6, [['Capitol Hill', 904.863, 247.934, 2500, 7]]],
    ['United States Virgin Islands', 'Caribbean', 3, [['Christiansted', 320.139, 238.913, 32543, 7]]],
    ['Guam', 'Micronesia', 1, [['Hagåtña', 902.083, 254.12, 122411, 6]]],
    ['American Samoa', 'Polynesia', 1, [['Pago Pago', 25.815, 352.693, 12576, 4]]],
    [
      'Puerto Rico',
      'Caribbean',
      3,
      [
        ['San Juan', 316.306, 236.463, 2478905, 3],
        ['Mayagüez', 313.501, 237.31, 291339, 7],
        ['Ponce', 314.954, 238.025, 160334, 7],
        ['Arecibo', 314.639, 236.463, 69307, 6],
      ],
    ],
    [
      'South Georgia and the South Sandwich Islands',
      'Seven seas (open ocean)',
      2,
      [['Grytviken', 398.589, 494.813, 99, 7]],
    ],
    ['British Indian Ocean Territory', 'Seven seas (open ocean)', 1, []],
    ['Saint Helena', 'Western Africa', 2, []],
    ['Pitcairn Islands', 'Polynesia', 1, []],
    ['Anguilla', 'Caribbean', 1, []],
    [
      'Falkland Islands',
      'South America',
      6,
      [
        ['Stanley', 339.306, 485.645, 2213, 3],
        ['Fox Bay', 333.092, 486.535, 120, 7],
      ],
    ],
    ['Cayman Islands', 'Caribbean', 3, [['George Town', 274.083, 233.477, 4268, 7]]],
    ['Bermuda', 'Northern America', 1, [['Hamilton', 320.045, 187.244, 52320, 3]]],
    ['British Virgin Islands', 'Caribbean', 3, []],
    ['Turks and Caicos Islands', 'Caribbean', 3, []],
    ['Montserrat', 'Caribbean', 1, []],
    ['Jersey', 'Northern Europe', 1, []],
    ['Guernsey', 'Northern Europe', 1, []],
    ['Isle of Man', 'Northern Europe', 1, [['Douglas', 487.555, 109.597, 35854, 7]]],
    [
      'Taiwan',
      'Eastern Asia',
      2,
      [
        ['Taipei', 837.69, 213.031, 6900273, 1],
        ['New Taipei', 837.403, 213.112, 3893740, 5],
        ['Kaohsiung', 834.089, 221.566, 2769072, 3],
        ['Taichung', 835.227, 216.17, 2629323, 4],
        ['Tainan', 833.889, 220.263, 1876312, 6],
        ['Zhongli', 836.713, 213.282, 1632616, 7],
        ['Hsinchu', 836.046, 213.809, 750000, 6],
        ['Changhua', 834.759, 216.45, 750000, 7],
        ['Pingtung City', 834.671, 221.394, 503530, 7],
        ['Taoyuan', 836.975, 213.197, 500000, 8],
        ['Keelung', 838.148, 212.684, 500000, 7],
        ['Chiayi City', 834.542, 218.574, 500000, 7],
        ['Hualien City', 837.778, 216.768, 350468, 6],
        ['Pingzhen', 836.711, 213.357, 201632, 9],
        ['Zhubei', 836.144, 213.75, 200000, 9],
        ['Yangmei', 836.528, 213.454, 175000, 9],
        ['Taitung City', 836.5, 221.132, 175000, 6],
        ['Bade', 836.941, 213.309, 172065, 9],
        ['Nantou City', 835.231, 217.007, 165000, 8],
        ['Yilan City', 838.194, 214.046, 150000, 8],
        ['Miaoli City', 835.611, 214.686, 150000, 7],
        ['Douliu', 834.844, 217.75, 106653, 8],
        ['Puzi', 834.005, 218.625, 50000, 8],
        ['Taibao', 834.259, 218.664, 35000, 9],
      ],
    ],
    [
      'Somaliland',
      'Eastern Africa',
      1,
      [
        ['Hargeisa', 622.404, 268.01, 477876, 3],
        ['Berbera', 625.046, 264.9, 242344, 4],
        ['Erigavo', 631.481, 264.375, 180000, 10],
        ['Burao', 626.5, 268.151, 106593, 7],
        ['Borama', 619.945, 266.659, 67664, 7],
        ['Las Anod', 631.435, 272.013, 60100, 10],
        ['Maydh', 630.826, 262.965, 30000, 7],
      ],
    ],
    ['Niue', 'Polynesia', 1, [['Alofi', 28.018, 369.708, 581, 8]]],
    ['Cook Islands', 'Polynesia', 1, [['Avarua', 56.152, 377.276, 5445, 6]]],
    ['Aruba', 'Caribbean', 1, [['Oranjestad', 305.475, 257.458, 68775, 7]]],
    ['Curaçao', 'Caribbean', 1, [['Willemstad', 308.278, 258.63, 146813, 7]]],
    ['Western Sahara', 'Northern Africa', 1, [['Bir Lehlou', 473.187, 209.182, 500, 6]]],
    [
      'Kosovo',
      'Southern Europe',
      1,
      [
        ['Pristina', 558.794, 150.395, 465186, 4],
        ['Prizren', 557.639, 151.948, 171464, 8],
        ['Pejë', 556.419, 150.417, 105163, 7],
      ],
    ],
    ['Saint Pierre and Miquelon', 'Northern America', 2, []],
    ['Wallis and Futuna', 'Polynesia', 2, []],
    ['Saint Martin', 'Caribbean', 1, []],
    ['Saint Barthélemy', 'Caribbean', 1, []],
    ['French Polynesia', 'Polynesia', 21, [['Papeete', 84.537, 364.263, 131695, 4]]],
    ['New Caledonia', 'Melanesia', 6, [['Noumea', 962.345, 380.944, 93060, 6]]],
    ['French Southern and Antarctic Lands', 'Seven seas (open ocean)', 3, []],
    ['Åland', 'Northern Europe', 3, [['Mariehamn', 555.414, 88.471, 10682, 10]]],
    [
      'Greenland',
      'Northern America',
      17,
      [
        ['Nuuk', 356.418, 73.901, 14798, 3],
        ['Sisimiut', 350.926, 64.005, 5227, 4],
        ['Ilulissat', 358.176, 56.072, 4413, 6],
        ['Qaqortoq', 372.121, 86.226, 3224, 6],
        ['Paamiut', 362.125, 81.696, 1862, 6],
        ['Tasiilaq', 395.402, 68.8101, 1829, 6],
        ['Qasigiannguit', 357.837, 57.484, 1341, 7],
        ['Upernavik', 344.051, 43.664, 1129, 4],
        ['Qaanaaq', 307.41, 26.703, 616, 4],
        ['Kangerlussuaq', 359.139, 63.897, 556, 6],
        ['Ittoqqortoormiit', 438.982, 51.572, 469, 6],
        ['Kulusuk', 396.713, 69.04, 286, 6],
        ['Nuussuaq', 341.454, 38.634, 204, 6],
        ['Kangersuatsiaq', 345.697, 44.615, 200, 6],
        ['Narsarsuaq', 373.843, 84.671, 145, 4],
        ['Timmiarmiut', 382.731, 79.816, 10, 6],
        ['Qeqertarsuaq', 351.178, 55.923, 10, 6],
      ],
    ],
    [
      'Faroe Islands',
      'Northern Europe',
      5,
      [
        ['Tórshavn', 481.055, 81.604, 14398, 6],
        ['Klaksvík', 481.836, 80.867, 4664, 9],
      ],
    ],
    [
      'Turkish Republic of Northern Cyprus',
      'Western Asia',
      1,
      [
        ['Famagusta', 594.2985, 177.2, 42526, 8],
        ['Kyrenia', 592.592, 176.473, 26701, 10],
      ],
    ],
    ['Macau', 'Eastern Asia', 1, [['Macau', 815.373, 223.043, 568700, 6]]],
    ['Hong Kong', 'Eastern Asia', 3, [['Hong Kong', 817.205, 222.777, 7206000, 0]]],
    ['Australian Indian Ocean Territories', 'Seven seas (open ocean)', 3, []],
    ['Heard Island and McDonald Islands', 'Seven seas (open ocean)', 1, []],
    ['Norfolk Island', 'Australia and New Zealand', 1, []],
    ['Ashmore and Cartier Islands', 'Australia and New Zealand', 1, []],
    ['Siachen Glacier', 'Southern Asia', 1, []],
    ['Sint Maarten', 'Caribbean', 1, []],
  ];
  // END territory index
  const islands = base.landPath.match(/M[^Z]+Z/g);
  const territories = extra.map(([name, region, count, cities]) => ({
    cities: cities.map(([name, x, y, pop, rank]) => ({ name, x, y, pop, rank })),
    name,
    region,
    path: islands.splice(0, count).join(''),
  }));
  const indexByCode = new Map(original.map((n) => [n.code, n]));
  const regionIds = new Map(original.map((n) => [n.code, []]));
  places.regions.forEach((p, i) => regionIds.get(p.code)?.push(i));

  function area(ring) {
    let total = 0,
      prev = ring.at(-1);
    for (const p of ring) {
      total += prev[0] * p[1] - prev[1] * p[0];
      prev = p;
    }
    return total / 2;
  }
  function contains(ring, x, y) {
    let inside = false,
      a = ring.at(-1);
    for (const b of ring) {
      if (a[1] > y !== b[1] > y && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])) inside = !inside;
      a = b;
    }
    return inside;
  }
  function parse(path) {
    // Restore the nested polygon structure, including the holes around enclaves.
    const polygons = [],
      holes = [];
    for (const part of path.split('M').slice(1)) {
      const ring = part
        .slice(0, -1)
        .split(' ')
        .map((pair) => pair.split(',').map(Number));
      const size = area(ring);
      if (size > 0) polygons.push([ring]);
      else if (size < 0) holes.push(ring);
    }
    for (const hole of holes) {
      const outer = polygons.find((poly) => contains(poly[0], ...hole[0]));
      if (outer) outer.push(hole);
      else polygons.push([hole.reverse()]);
    }
    return polygons;
  }
  function pathOf(polygons) {
    const result = [];
    for (const poly of polygons)
      for (const ring of poly) {
        const pts = ring.slice(0, -1).map(([x, y]) => Number(x.toFixed(6)) + ',' + Number(y.toFixed(6)));
        if (new Set(pts).size >= 3) result.push('M' + pts.join(' ') + 'Z');
      }
    return result.join('');
  }
  const largest = (polys) => polys.reduce((best, p) => (!best || area(p[0]) > area(best[0]) ? p : best), null);
  const sizeOf = (polys) => polys.reduce((a, poly) => a + poly.reduce((b, ring) => b + area(ring), 0), 0);
  const toKey = (x, y) => x + ',' + y;
  function bounds(points) {
    let l = Infinity,
      t = l,
      r = -l,
      b = -l;
    for (const [x, y] of points) {
      l = Math.min(l, x);
      t = Math.min(t, y);
      r = Math.max(r, x);
      b = Math.max(b, y);
    }
    return { left: l, top: t, width: r - l, height: b - t };
  }
  // Find an inland label on the widest horizontal chord, excluding large lakes.
  function center(path, onLand) {
    const poly = largest(parse(path));
    if (!poly) fail('Pick a larger piece of land.');
    const { top, height } = bounds(poly[0]);
    let best = 0,
      point;
    for (let i = 0; i < 29; i++) {
      const y = top + ((i + 0.5) * height) / 29;
      const cuts = [];
      for (const ring of poly) {
        let a = ring.at(-1);
        for (const b of ring) {
          if (a[1] > y !== b[1] > y) cuts.push(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]));
          a = b;
        }
      }
      cuts.sort((a, b) => a - b);
      for (let j = 1; j < cuts.length; j += 2) {
        const l = cuts[j - 1],
          width = cuts[j] - l;
        if (width <= best) continue;
        for (const part of [0.5, 0.25, 0.75, 0.1, 0.9]) {
          const x = l + width * part;
          if (onLand(x, y)) {
            point = { x, y };
            best = width;
            break;
          }
        }
      }
    }
    return point || fail('This outline needs more land above water.');
  }

  // Keep the game's special crossings. Update links for shared land edges.
  // Islands without a land connection get a game crossing to nearby territory.
  let edgeIndex, coast;
  function edges(path, visit) {
    for (const ring of path.split('M').slice(1)) {
      const points = ring.slice(0, -1).split(' ');
      let a = points.at(-1);
      for (const b of points) {
        if (a !== b) visit(a < b ? a + '|' + b : b + '|' + a);
        a = b;
      }
    }
  }
  function connect(nations, changed) {
    if (!edgeIndex) {
      edgeIndex = new Map();
      coast = original.map((n) => Float64Array.from(n.path.match(/[0-9.]+/g), Number));
      for (const n of original)
        edges(n.path, (edge) => {
          if (!edgeIndex.has(edge)) edgeIndex.set(edge, n.id);
          else edgeIndex.set(edge, [edgeIndex.get(edge), n.id].flat());
        });
    }
    const joined = new Map(),
      bordering = new Map();
    function link(a, b, water = false) {
      for (const [id, next] of [
        [a, b],
        [b, a],
      ]) {
        const n = nations[id];
        if (!n.neighbors.includes(next)) n.neighbors.push(next);
        if (water && !n.seaNeighbors.includes(next)) n.seaNeighbors.push(next);
        if (!water) n.seaNeighbors = n.seaNeighbors.filter((i) => i !== next);
      }
    }
    for (const id of changed) {
      const n = nations[id];
      edges(n.path, (edge) => {
        const outside = edgeIndex.get(edge);
        // An unshared edge of the original outline is coast. Ignore new
        // cut lines and shared land borders when classifying a split.
        if (n.custom && n.parent != null && outside === n.parent) n.coastal = true;
        if (outside !== undefined)
          for (const j of [outside].flat()) {
            if (changed.has(j)) continue;
            link(id, j);
            if (n.custom && n.parent != null) bordering.set(n.parent + ':' + j, [n.parent, j]);
          }
        const other = joined.get(edge);
        if (other != null && other !== id) {
          link(id, other);
          const o = nations[other];
          if (n.custom && n.parent != null && n.parent !== other)
            bordering.set(n.parent + ':' + other, [n.parent, other]);
          if (o.custom && o.parent != null && o.parent !== id)
            bordering.set(o.parent + ':' + id, [o.parent, id]);
        } else joined.set(edge, id);
      });
    }
    // If another nation now occupies the whole old border, retire that land
    // connection. Preserve original agreements over sea and sub-scale borders.
    for (const [a, b] of bordering.values()) {
      if (!original[a].neighbors.includes(b) || original[a].seaNeighbors.includes(b)) continue;
      let touches = false;
      const otherEdges = new Set();
      edges(nations[b].path, (k) => otherEdges.add(k));
      edges(nations[a].path, (k) => {
        if (otherEdges.has(k)) touches = true;
      });
      if (!touches)
        for (const [id, other] of [
          [a, b],
          [b, a],
        ])
          nations[id].neighbors = nations[id].neighbors.filter((i) => i !== other);
    }
    const distance = (n, m) =>
      Math.hypot(Math.min(Math.abs(n.x - m.x), WIDTH - Math.abs(n.x - m.x)), n.y - m.y);
    for (const n of nations.slice(original.length)) {
      if (n.parent != null && !n.neighbors.includes(n.parent)) link(n.id, n.parent, true);
      if (n.neighbors.length) continue;
      // Capital locations can be far inland. Use the nearest border vertices
      // across the dateline to identify two plausible game crossings.
      const nearest = original
        .map((land, i) => {
          const pts = coast[i];
          let d = Infinity;
          for (let j = 0; j < pts.length; j += 2) {
            const dx = Math.abs(pts[j] - n.x),
              dy = pts[j + 1] - n.y;
            d = Math.min(d, Math.min(dx, WIDTH - dx) ** 2 + dy ** 2);
          }
          return { id: land.id, d };
        })
        .sort((a, b) => a.d - b.d);
      for (const m of nearest.slice(0, 2)) link(n.id, m.id, true);
    }
    // Two islands in one design can share a new border far from the mainland.
    const seen = new Set([base.CAPITAL_ID]);
    for (const id of seen) for (const next of nations[id].neighbors) seen.add(next);
    for (const n of nations)
      if (!seen.has(n.id)) {
        const nearest = [...seen].map((i) => nations[i]).sort((a, b) => distance(n, a) - distance(n, b))[0];
        link(n.id, nearest.id, true);
        seen.add(n.id);
      }
    for (const n of nations) for (const links of [n.neighbors, n.seaNeighbors]) links.sort((a, b) => a - b);
  }

  function cleanName(name) {
    if (typeof name !== 'string' || !name.trim() || name.length > 46 || /[<>\x00-\x1f\x7f]/.test(name))
      fail('Enter a name of up to 46 characters without angle brackets.');
    return name.trim().replace(/\s+/g, ' ');
  }
  function recipe(input) {
    if (!Array.isArray(input) || input.length > MAX_COUNTRIES)
      fail('A custom map supports up to ' + MAX_COUNTRIES + ' new countries.');
    const names = new Set(original.map((n) => n.name.toLowerCase())),
      claimed = new Set(),
      added = new Set();
    return input.map((item) => {
      const name = cleanName(item?.name),
        capital = cleanName(item.capital);
      if (names.has(name.toLowerCase())) fail('A country already has this name.');
      names.add(name.toLowerCase());
      if (typeof item.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(item.color)) fail('Choose a flag color.');
      const out = { name, capital, color: item.color.toLowerCase() };
      if (item.territory != null) {
        const i = item.territory;
        if (!Number.isInteger(i) || !territories[i] || added.has(i)) fail('Choose an unused territory.');
        added.add(i);
        return { ...out, territory: i };
      }
      if (typeof item.source !== 'string' || !indexByCode.has(item.source)) fail('Choose an original country.');
      out.source = item.source;
      if (item.regions != null) {
        if (
          !Array.isArray(item.regions) ||
          !item.regions.length ||
          item.regions.length > regionIds.get(item.source).length
        )
          fail('Choose a state or province.');
        out.regions = item.regions
          .map((i) => {
            if (!Number.isInteger(i) || places.regions[i]?.code !== item.source || claimed.has(i))
              fail('Choose regions still belonging to the original country.');
            claimed.add(i);
            return i;
          })
          .sort((a, b) => a - b);
      } else {
        if (!Array.isArray(item.points) || item.points.length < 3 || item.points.length > MAX_POINTS)
          fail('Draw an outline with 3 to ' + MAX_POINTS + ' corners.');
        out.points = item.points.map((pt) => {
          if (
            !Array.isArray(pt) ||
            pt.length !== 2 ||
            !pt.every(Number.isFinite) ||
            pt[0] < 0 ||
            pt[0] > WIDTH ||
            pt[1] < 0 ||
            pt[1] > HEIGHT
          )
            fail('Draw inside the map.');
          return pt.map((n) => Number(n.toFixed(5)));
        });
        if (
          new Set(out.points.map((p) => toKey(...p))).size !== out.points.length ||
          Math.abs(area(out.points)) < 0.00001
        )
          fail('Draw a larger outline with distinct corners.');
      }
      return out;
    });
  }

  const idFor = (design) => {
    if (!design.length) return originalKey;
    // Different scenarios keep different saves, including after a restart.
    let a = 2166136261,
      b = 5391;
    for (const c of JSON.stringify(design)) {
      a = Math.imul(a ^ c.codePointAt(0), 16777619);
      b = Math.imul(b, 33) ^ c.codePointAt(0);
    }
    return originalKey + '.' + (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36);
  };
  const flag = (color) =>
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 32"><rect width="48" height="32" fill="' +
        color +
        '"/><path d="M0 11H48V21H0Z" fill="#fff3d3"/><path d="M0 0L22 16L0 32Z" fill="#153c53"/><path d="M8 10L13 16L8 22L3 16Z" fill="#ffcd69"/></svg>',
    );
  function compile(input = []) {
    const design = recipe(input),
      worldKey = idFor(design);
    if (!design.length) return { board: base, capitals: caps, design, worldKey, places };
    const nations = original.map((n) => ({
      ...n,
      neighbors: [...n.neighbors],
      seaNeighbors: [...n.seaNeighbors],
    }));
    const changed = new Set(),
      taken = new Set(),
      cities = new Map(),
      regionOwner = new Map();
    const board = { ...base, NATIONS: nations };
    for (const item of design) {
      const id = nations.length,
        code = 'X' + String(id - original.length + 1).padStart(2, '0');
      const parent = indexByCode.get(item.source)?.id ?? null,
        n = nations[parent];
      let path, region;
      if (n) {
        const originalPolys = parse(n.path);
        let cut;
        try {
          let shape;
          if (item.regions) {
            const polys = item.regions.map((i) => parse(places.regions[i].path));
            shape = polys.length === 1 ? polys[0] : clip.union(...polys);
          } else shape = [[item.points]];
          cut = clip.intersection(originalPolys, shape);
          const rest = clip.difference(originalPolys, shape);
          const before = sizeOf(originalPolys);
          if (sizeOf(cut) < Math.max(0.00001, before * 1e-8))
            fail('Include some of the source country’s remaining land.');
          if (sizeOf(rest) < Math.max(0.00001, before * 0.005))
            fail('Leave some land in the original country.');
          path = pathOf(cut);
          n.path = pathOf(rest);
        } catch (e) {
          if (/^Include |^Leave /.test(e.message)) throw e;
          fail('These edges are too close together. Try fewer corners or select different regions.');
        }
        region = n.region;
        for (const i of item.regions || []) regionOwner.set(i, code);
        changed.add(parent);
      } else {
        const t = territories[item.territory];
        path = t.path;
        region = t.region;
        taken.add(t);
      }
      nations.push({
        id,
        code,
        iso2: code,
        name: item.name,
        parent,
        custom: true,
        coastal: parent == null && !['Kosovo', 'Siachen Glacier'].includes(territories[item.territory].name),
        region,
        color: item.color,
        flag: flag(item.color),
        path,
        tint: id % 13,
        neighbors: [],
        seaNeighbors: [],
        tiny: sizeOf(parse(path)) < 10,
      });
      changed.add(id);
    }
    board.landPath = territories
      .filter((t) => !taken.has(t))
      .map((t) => t.path)
      .join('');
    const containsPoint = caps.onAtlas(board);
    for (const id of changed) {
      const n = nations[id],
        baseCity = caps.get(id);
      const inside = (x, y) => containsPoint(id, x, y);
      if (n.custom || !inside(n.x, n.y)) Object.assign(n, center(n.path, inside));
      if (!n.custom && inside(baseCity.x, baseCity.y)) continue;
      const item = design[id - original.length];
      const available =
        item?.territory != null
          ? territories[item.territory].cities.filter((p) => inside(p.x, p.y))
          : places.cities.filter((p) => p.code === (item?.source || n.code) && inside(p.x, p.y));
      const city =
        available.find((p) => p.name.toLowerCase() === item?.capital.toLowerCase()) ||
        (!n.custom && available[0]);
      cities.set(id, {
        name: item?.capital || city?.name || n.name + ' City',
        x: city?.x ?? n.x,
        y: city?.y ?? n.y,
        note: 'Custom map',
      });
    }
    const capitals = {
      ...caps,
      containsPoint,
      get: (id) => (cities.has(id) ? { ...cities.get(id) } : caps.get(id)),
    };
    connect(nations, changed);
    const regions = places.regions.map((p, i) =>
      regionOwner.has(i) ? { ...p, originalCode: p.code, code: regionOwner.get(i) } : p,
    );
    const custom = nations.slice(original.length);
    const movedCities = places.cities.map((p) => {
      const owner = custom.find((n) => original[n.parent]?.code === p.code && containsPoint(n.id, p.x, p.y));
      return owner ? { ...p, originalCode: p.code, code: owner.code } : p;
    });
    design.forEach((item, i) => {
      if (item.territory == null) return;
      const country = nations[original.length + i];
      for (const p of territories[item.territory].cities)
        if (containsPoint(country.id, p.x, p.y)) movedCities.push({ ...p, code: country.code, region: '' });
    });
    return { design, board, capitals, worldKey, places: { regions, cities: movedCities } };
  }

  function read() {
    try {
      const raw = root.localStorage.getItem(storageKey);
      if (raw) return JSON.parse(raw) || {};
    } catch {}
    return { current: [], previous: [] };
  }
  function activate(design) {
    const target = compile(design);
    const existing = read();
    const previous = existing.current?.length ? existing.current : existing.previous || [];
    root.localStorage.setItem(storageKey, JSON.stringify({ current: target.design, previous }));
    return target;
  }
  let active;
  try {
    active = compile(node ? [] : read().current);
  } catch {
    active = compile();
  }
  function matches(design = []) {
    try {
      return JSON.stringify(recipe(design)) === JSON.stringify(active.design);
    } catch {
      return false;
    }
  }
  if (!node) {
    root.DungeonCampaign = active.board;
    root.DungeonCapitals = active.capitals;
    root.AtlasRegions = active.places;
  }
  function open({ selected = base.CAPITAL_ID, save, navigation, controls, math = true } = {}) {
    const dialog = document.createElement('dialog');
    dialog.id = 'atlas-workshop';
    dialog.setAttribute('aria-labelledby', 'ws-heading');
    dialog.innerHTML = `
      <header class="row between">
        <div><div class="eyebrow">Custom geography</div><h2 id="ws-heading">Map workshop</h2></div>
        <button type="button" data-ws="exit" class="secondary">Back to world</button>
      </header>
      <div class="ws-main">
        <section class="ws-tools">
          <nav class="row">
            <button data-ws="regions">Regions</button>
            <button data-ws="draw">Draw</button>
            <button data-ws="extra">Territories</button>
          </nav>
          <label class="ws-base">Start with<select aria-label="Source country"></select></label>
          <label class="ws-extra">Add a territory<select aria-label="Territory"></select></label>
          <p class="ws-help"></p>
          <div class="ws-picker">
            <input type="search" placeholder="Find a state or province" aria-label="Filter regions">
            <div class="ws-list" aria-label="Regions"></div>
          </div>
          <div class="row wrap ws-draw"><button class="secondary" data-ws="undo">Undo corner</button><button class="secondary" data-ws="clear">Clear drawing</button></div>
          <div class="ws-fields">
            <label>Name<input maxlength="46" class="ws-name" placeholder="New country" autocomplete="off"></label>
            <label>Color<input class="ws-color" type="color"></label>
          </div>
          <label>Capital<input maxlength="46" class="ws-capital" placeholder="Capital city" autocomplete="off"></label>
          <button class="primary full" data-ws="stage">Add to map</button>
        </section>
        <section class="ws-map">
          <div class="ws-box">
            <canvas aria-label="Preview boundaries. Drag to pan, pinch or use + and − to zoom."></canvas>
            <div class="ws-toolbar row"><button data-ws="minus" aria-label="Zoom out">−</button><button data-ws="plus" aria-label="Zoom in">+</button><button data-ws="fit">Fit</button></div>
            <div class="ws-maptext"></div>
          </div>
          <div class="ws-legend"><b class="eyebrow">Custom countries</b><div class="ws-tags row wrap"></div></div>
        </section>
      </div>
      <footer>
        <div class="ws-msg" role="status"></div>
        <div class="row wrap">
          <button data-ws="original" class="secondary">Restore original</button>
          <button data-ws="previous" class="secondary">Reopen custom map</button>
          <button data-ws="apply" class="primary end">Play this map</button>
        </div>
      </footer>
      <section class="ws-check" hidden><article>
        <div class="eyebrow">Map workshop</div><h2></h2><p></p>
        <div class="row wrap"><button class="secondary" data-ws="cancel">Keep editing</button><button class="primary" data-ws="confirm">Switch map</button></div>
      </article></section>`;
    document.getElementById('game').append(dialog);
    const el = (s) => dialog.querySelector(s),
      btn = (a) => el('[data-ws="' + a + '"]');
    const source = el('.ws-base select'),
      extra = el('.ws-extra select'),
      canvas = el('canvas'),
      g = canvas.getContext('2d');
    const name = el('.ws-name'),
      capital = el('.ws-capital'),
      color = el('.ws-color'),
      filter = el('.ws-picker input');
    const note = (text = '', bad = false) => {
      el('.ws-msg').textContent = text;
      el('.ws-msg').classList.toggle('danger', bad);
    };
    const palette = ['#4fbd9c', '#dd8367', '#8f9de7', '#e8b75e', '#b888cd', '#79bad6'];
    const selectedLand = active.board.NATIONS[selected];
    const initial = selectedLand?.custom ? selectedLand.parent : selected;
    function options(select, all) {
      all
        .map((o, i) => [o.name, i])
        .sort(([a], [b]) => a.localeCompare(b))
        .forEach(([text, i]) => select.add(new Option(text, String(i))));
    }
    options(source, original);
    source.value = String(original[initial]?.id ?? base.CAPITAL_ID);
    options(extra, territories);
    extra.value = String(
      active.design[selected - original.length]?.territory ??
        territories.findIndex((t) => t.name === 'Puerto Rico'),
    );
    let preview = active,
      mode = 'regions',
      chosen = new Set(),
      points = [],
      target,
      lines = [],
      localCities = [],
      panning;
    let current,
      originalId,
      regionPaths = [],
      currentPath,
      stored,
      oldName,
      oldCapital;
    try {
      stored = recipe(read().previous || []);
    } catch {
      stored = [];
    }
    const pathCache = new Map();
    function getPath(path) {
      if (!pathCache.has(path)) pathCache.set(path, new Path2D(path));
      return pathCache.get(path);
    }
    const view = { x: 0, y: 0, w: 0, h: 0, k: 1 };
    function fit() {
      const rect = canvas.getBoundingClientRect();
      view.w = rect.width;
      view.h = rect.height;
      canvas.width = Math.round(rect.width * Math.min(devicePixelRatio, 2));
      canvas.height = Math.round(rect.height * Math.min(devicePixelRatio, 2));
      const poly = largest(parse(current.path));
      if (!poly) return;
      const { left, top, width, height } = bounds(poly[0]);
      view.x = left + width / 2;
      view.y = top + height / 2;
      view.k = 0.82 * Math.min(view.w / width, view.h / height);
      paint();
    }
    function paint() {
      const { x, y, w, h, k } = view;
      if (!w || !h) return;
      g.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      g.fillStyle = '#102f43';
      g.fillRect(0, 0, w, h);
      g.save();
      g.translate(w / 2, h / 2);
      g.scale(k, k);
      g.translate(-x, -y);
      const dx = 50 / k;
      g.strokeStyle = '#95b5cc19';
      g.lineWidth = 0.8 / k;
      g.beginPath();
      for (let i = Math.floor((x - w / k / 2) / dx); i * dx < x + w / k / 2; i++) {
        g.moveTo(i * dx, y - h / k / 2);
        g.lineTo(i * dx, y + h / k / 2);
      }
      for (let i = Math.floor((y - h / k / 2) / dx); i * dx < y + h / k / 2; i++) {
        g.moveTo(x - w / k / 2, i * dx);
        g.lineTo(x + w / k / 2, i * dx);
      }
      g.stroke();
      for (const [poly, col] of lines) {
        g.fillStyle = col;
        g.strokeStyle = '#102f43';
        g.lineWidth = 1 / k;
        g.fill(poly, 'evenodd');
        g.stroke(poly);
      }
      g.fillStyle = mode === 'extra' ? color.value : '#91b5ae';
      g.fill(currentPath, 'evenodd');
      g.save();
      g.clip(currentPath, 'evenodd');
      if (mode !== 'extra')
        for (const [i, path] of regionPaths) {
          g.strokeStyle = '#21394797';
          g.lineWidth = 0.85 / k;
          g.stroke(path);
          if (chosen.has(i)) {
            g.fillStyle = color.value;
            g.fill(path, 'evenodd');
          }
        }
      if (points.length) {
        g.beginPath();
        for (const [px, py] of points) g.lineTo(px, py);
        g.fillStyle = color.value;
        g.fill('evenodd');
      }
      g.restore();
      g.strokeStyle = '#c9e4d9';
      g.lineWidth = 1.25 / k;
      g.stroke(currentPath);
      g.strokeStyle = '#ffda8b';
      g.lineWidth = 2 / k;
      for (const [i, path] of regionPaths) if (chosen.has(i)) g.stroke(path);
      g.fillStyle = '#17435d';
      g.fill(getPath(caps.lakePath), 'evenodd');
      if (points.length) {
        g.beginPath();
        for (const [px, py] of points) g.lineTo(px, py);
        g.stroke();
        if (points.length > 2) {
          g.beginPath();
          g.moveTo(...points.at(-1));
          g.lineTo(...points[0]);
          g.setLineDash([5 / k, 4 / k]);
          g.stroke();
          g.setLineDash([]);
        }
        g.fillStyle = '#ffda8b';
        for (const [px, py] of points) {
          g.beginPath();
          g.arc(px, py, 3.8 / k, 0, Math.PI * 2);
          g.fill();
        }
      }
      g.restore();
      const labels = [];
      function label(p, region) {
        const a = (p.x - x) * k + w / 2,
          b = (p.y - y) * k + h / 2,
          text = region ? p.name.toUpperCase() : p.name;
        g.font = region ? '800 11px Manrope' : '700 12px Manrope';
        const half = g.measureText(text).width / 2 + 6;
        if (
          a < half ||
          a > w - half ||
          b < 13 ||
          b > h - 37 ||
          labels.some(([u, v, l]) => Math.abs(a - u) < l + half && Math.abs(b - v) < 23)
        )
          return;
        labels.push([a, b, half]);
        g.textAlign = 'center';
        g.lineJoin = 'round';
        g.strokeStyle = '#182d3ce0';
        g.lineWidth = 3;
        g.strokeText(text, a, b);
        g.fillStyle = region ? '#ffdf9c' : '#f4f4ea';
        g.fillText(text, a, b);
        if (!region) {
          g.beginPath();
          g.arc(a, b + 7, 3, 0, Math.PI * 2);
          g.lineWidth = 1.4;
          g.fill();
          g.stroke();
        }
      }
      if (mode === 'regions') for (const [i] of regionPaths) if (chosen.has(i)) label(places.regions[i], true);
      for (const city of localCities) label(city, false);
      if (mode === 'regions') for (const [i] of regionPaths) if (!chosen.has(i)) label(places.regions[i], true);
      const summary =
        mode === 'extra'
          ? current.name
          : current.name + '  ·  ' + (mode === 'draw' ? points.length + ' corners' : chosen.size + ' selected');
      el('.ws-maptext').textContent = summary + '  ·  Drag to pan, pinch or use + and − to zoom';
    }
    function list() {
      const host = el('.ws-list');
      host.replaceChildren();
      const query = filter.value.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
      for (const [i] of regionPaths) {
        const p = places.regions[i];
        if (!p.name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().includes(query)) continue;
        const b = document.createElement('button');
        b.dataset.ws = 'select';
        b.dataset.id = String(i);
        b.textContent = p.name;
        b.setAttribute('aria-pressed', String(chosen.has(i)));
        host.append(b);
      }
      if (!host.childNodes.length)
        host.textContent = query ? 'No matching regions.' : 'No available regions. Try Draw.';
    }
    function draft() {
      const ready =
        mode === 'extra'
          ? !preview.design.some((item) => item.territory === +extra.value)
          : mode === 'draw'
            ? points.length >= 3
            : chosen.size > 0;
      btn('stage').disabled = !ready;
      btn('undo').disabled = btn('clear').disabled = !points.length;
      btn('apply').disabled = matches(preview.design);
      const first = chosen.size ? places.regions[chosen.values().next().value] : null;
      const suggested = mode === 'extra' ? current.name : first?.name || '';
      const city =
        mode === 'extra' ? current.cities[0] : first && localCities.find((c) => c.region === first.name);
      if (!name.value || name.value === oldName) name.value = suggested;
      if (!capital.value || capital.value === oldCapital)
        capital.value = city?.name || (suggested ? suggested + ' City' : '');
      oldName = suggested;
      oldCapital = city?.name || (suggested ? suggested + ' City' : '');
      paint();
    }
    function reset() {
      chosen.clear();
      points = [];
      name.value = '';
      capital.value = '';
      filter.value = '';
      color.value = palette[preview.design.length % palette.length];
      originalId = +source.value;
      current = mode === 'extra' ? territories[+extra.value] : preview.board.NATIONS[originalId];
      currentPath = getPath(current.path);
      const used = new Set(preview.design.flatMap((item) => item.regions || []));
      lines = preview.board.NATIONS.filter((n) => n !== current).map((n) => [
        getPath(n.path),
        n.custom ? n.color : '#3e6570',
      ]);
      regionPaths = (regionIds.get(current.code) || [])
        .filter((i) => !used.has(i))
        .map((i) => [i, getPath(places.regions[i].path)]);
      regionPaths.sort(([i], [j]) => places.regions[i].name.localeCompare(places.regions[j].name));
      localCities =
        mode === 'extra'
          ? current.cities
          : preview.places.cities.filter((c) => c.code === current.code).sort((a, b) => b.pop - a.pop);
      el('.ws-picker').hidden = mode !== 'regions';
      el('.ws-draw').hidden = mode !== 'draw';
      el('.ws-base').hidden = mode === 'extra';
      el('.ws-extra').hidden = mode !== 'extra';
      for (const key of ['regions', 'draw', 'extra'])
        btn(key).setAttribute('aria-pressed', String(mode === key));
      el('.ws-help').textContent =
        mode === 'regions'
          ? 'Select one or more regions in the list or on the map.'
          : mode === 'draw'
            ? 'Click at least three corners. Only land inside the source country will change.'
            : 'Give a territory outside the original roster its own place in your game. The labels follow Natural Earth.';
      const tags = el('.ws-tags');
      tags.replaceChildren();
      preview.design.forEach((item, i) => {
        const b = document.createElement('button');
        b.dataset.ws = 'remove';
        b.dataset.id = String(i);
        b.title = 'Remove ' + item.name;
        b.className = 'secondary';
        b.textContent = item.name + '  ×';
        b.style.borderLeft = '5px solid ' + item.color;
        tags.append(b);
      });
      if (!preview.design.length) tags.textContent = 'Add a country to start a custom map.';
      btn('original').hidden = !active.design.length;
      btn('previous').hidden = !!active.design.length || !stored.length;
      note('Changes apply only to this game. Original borders stay available.');
      if (mode === 'extra' && preview.design.some((i) => i.territory === +extra.value))
        note('This territory is already on the map.');
      list();
      fit();
      draft();
    }
    function toggle(i) {
      if (chosen.has(i)) chosen.delete(i);
      else chosen.add(i);
      el('.ws-list [data-id="' + i + '"]')?.setAttribute('aria-pressed', String(chosen.has(i)));
      draft();
    }
    function confirm(design) {
      target = compile(design);
      const resumed = !!localStorage.getItem(target.worldKey);
      el('.ws-check h2').textContent = target.design.length
        ? 'Play this custom map?'
        : 'Restore original borders?';
      el('.ws-check p').textContent =
        'Your current campaign stays saved with its borders. ' +
        (resumed ? 'Resume the campaign for this map.' : 'Choose a new home on this map.') +
        (math ? ' Math progress follows you.' : '') + ' The game will reload.';
      el('.ws-check').hidden = false;
      btn('confirm').focus();
    }
    function zoom(f, px = view.w / 2, py = view.h / 2) {
      const old = view.k;
      view.k = Math.max(0.5, Math.min(view.k * f, 250000));
      view.x += (px - view.w / 2) * (1 / old - 1 / view.k);
      view.y += (py - view.h / 2) * (1 / old - 1 / view.k);
      paint();
    }
    const position = (e) => {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    navigation?.(canvas, {
      mode: () => controls,
      zoom,
      start: () => { if (panning) panning.moved = true; },
      pan(dx, dy) {
        view.x += dx / view.k;
        view.y += dy / view.k;
        paint();
      },
    });
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      panning = { start: position(e), last: position(e) };
    };
    canvas.onpointermove = (e) => {
      if (!panning) return;
      const [x, y] = position(e);
      if (!panning.moved && Math.hypot(panning.start[0] - x, panning.start[1] - y) < 4) return;
      panning.moved = true;
      view.x += (panning.last[0] - x) / view.k;
      view.y += (panning.last[1] - y) / view.k;
      panning.last = [x, y];
      paint();
    };
    canvas.onpointercancel = () => (panning = null);
    canvas.onpointerup = (e) => {
      const click = panning && !panning.moved;
      panning = null;
      if (!click) return;
      const [x, y] = position(e),
        a = view.x + (x - view.w / 2) / view.k,
        b = view.y + (y - view.h / 2) / view.k;
      if (mode === 'draw') {
        if (points.length >= MAX_POINTS) return note('The drawing has reached its corner limit.', true);
        if (a < 0 || a > WIDTH || b < 0 || b > HEIGHT) return note('Stay within the world map.', true);
        points.push([a, b]);
        draft();
      } else if (mode === 'regions') {
        g.save();
        g.resetTransform();
        const record = regionPaths.find(([, p]) => g.isPointInPath(p, a, b, 'evenodd'));
        g.restore();
        if (record) toggle(record[0]);
      }
    };
    filter.oninput = list;
    color.oninput = paint;
    source.onchange = extra.onchange = reset;
    dialog.onclick = (e) => {
      e.stopPropagation();
      const button = e.target.closest('[data-ws]');
      if (!button) return;
      const key = button.dataset.ws,
        i = Number(button.dataset.id);
      try {
        if (key === 'exit') {
          dialog.close();
          return;
        }
        if (key === 'cancel') {
          el('.ws-check').hidden = true;
          btn('apply').focus();
          return;
        }
        if (key === 'confirm') {
          save?.();
          activate(target.design);
          location.reload();
          return;
        }
        if (key === 'apply') return confirm(preview.design);
        if (key === 'previous') return confirm(stored);
        if (key === 'original') return confirm([]);
        if (['regions', 'draw', 'extra'].includes(key)) {
          mode = key;
          reset();
          return;
        }
        if (key === 'plus' || key === 'minus') return zoom(key === 'plus' ? 1.55 : 1 / 1.55);
        if (key === 'fit') return fit();
        if (key === 'select') return toggle(i);
        if (key === 'undo' || key === 'clear') {
          if (key === 'undo') points.pop();
          else points = [];
          draft();
          return;
        }
        if (key === 'remove') {
          preview = compile(preview.design.filter((_, j) => j !== i));
          reset();
          return;
        }
        if (key === 'stage') {
          if (!name.value.trim() || !capital.value.trim())
            return note('Name your new country and its capital.', true);
          const area =
            mode === 'extra'
              ? { territory: +extra.value }
              : { source: current.code, ...(mode === 'regions' ? { regions: [...chosen] } : { points }) };
          preview = compile([
            ...preview.design,
            { name: name.value, capital: capital.value, color: color.value, ...area },
          ]);
          reset();
          note(preview.design.at(-1).name + ' added. Choose Play this map to save the new borders.');
        }
      } catch (err) {
        el('.ws-check').hidden = true;
        note(
          err.name === 'Error' ? err.message : 'Could not save this map. Check browser storage and try again.',
          true,
        );
      }
    };
    const observer = new ResizeObserver(fit);
    dialog.onclose = () => {
      observer.disconnect();
      dialog.remove();
    };
    dialog.oncancel = (e) => {
      if (!el('.ws-check').hidden) {
        e.preventDefault();
        el('.ws-check').hidden = true;
      }
    };
    dialog.showModal();
    reset();
    observer.observe(canvas);
  }

  const api = {
    compile,
    activate,
    matches,
    open,
    design: active.design,
    worldKey: active.worldKey,
    territories,
  };
  if (node) module.exports = api;
  else root.AtlasBorders = api;
})(globalThis);
