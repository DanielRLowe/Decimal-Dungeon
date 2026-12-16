// Coordinates use the same 450 × 454 space as the live board and aim guide.
const tau = 2 * Math.PI;
export const courses = [
  {
    name: 'Moonlight Fair',
    scene: 'fair',
    sky: ['#122049', '#273666', '#804976', '#e4897d'],
    layout(add) {
      for (let row = 0; row < 7; row++) {
        const count = row % 2 ? 7 : 6;
        for (let col = 0; col < count; col++) {
          const offset = col - (count - 1) / 2;
          add(225 + 59 * offset, 90 + row * 46 + Math.cos(offset * 1.8) * 7);
        }
      }
    },
  },
  {
    name: 'Coral Cove',
    scene: 'cove',
    sky: ['#052539', '#13506b', '#237f90', '#8ad9b7'],
    layout(add) {
      for (let row = 0; row < 5; row++)
        for (let col = 0; col < 9; col++) {
          const phase = (col * tau) / 8 + row * 0.92;
          add(45 + col * 45, 105 + row * 63 + Math.sin(phase) * 25);
        }
    },
  },
  {
    name: 'Frost Peaks',
    scene: 'peaks',
    sky: ['#121944', '#304779', '#427b97', '#cce6fb'],
    layout(add) {
      // Three triangular peaks and two passes between them.
      for (const x of [91, 225, 359]) {
        const levels = x === 225 ? 5 : 4;
        for (let row = 0; row < levels; row++) {
          for (let i = 0; i <= row; i++) {
            if (row === levels - 1 && Math.abs(i - row / 2) === 2) continue;
            add(x + (i - row / 2) * 39, 270 - (levels - row - 1) * 46);
          }
        }
      }
      for (const x of [142, 308]) {
        for (const side of [-1, 1]) {
          add(x + side * 63, 320);
          add(x + side * 25, 360);
        }
      }
    },
  },
  {
    name: 'Ring Station',
    scene: 'rings',
    sky: ['#0a112f', '#201d4a', '#453079', '#ca74a6'],
    layout(add) {
      for (const [rx, ry, count] of [
        [189, 147, 24],
        [121, 91, 14],
        [50, 39, 6],
      ]) {
        for (let i = 0; i < count; i++) {
          const a = ((i + 0.5) * tau) / count;
          add(225 + rx * Math.cos(a), 232 + ry * Math.sin(a));
        }
      }
    },
  },
  {
    name: 'Sunset Mesa',
    scene: 'mesa',
    sky: ['#321d4a', '#80334e', '#cd593e', '#ffb554'],
    layout(add) {
      // Two staircases leading to a narrow valley.
      for (const side of [-1, 1]) {
        for (let col = 0; col < 4; col++) {
          for (let i = 0; i < 6 - col; i++) add(225 + side * (179 - col * 47), 88 + col * 50 + 56 * i);
        }
      }
      add(225, 145);
      add(225, 196);
    },
  },
  {
    name: 'Royal Keep',
    scene: 'keep',
    sky: ['#211c48', '#45376e', '#b4628b', '#ffce90'],
    layout(add) {
      for (const x of [74, 376]) {
        for (const side of [-1, 1]) {
          add(x + side * 37, 92);
          for (let j = 0; j < 5; j++) add(x + side * 28, 137 + 58 * j);
        }
        add(x, 113);
      }
      for (let i = -2; i <= 2; i++) add(225 + i * 44, 169);
      for (let i = 0; i < 7; i++)
        add(225 + 74 * Math.cos((Math.PI * i) / 6), 299 - 74 * Math.sin((Math.PI * i) / 6));
      for (const x of [151, 299]) add(x, 363);
      add(225, 103);
      add(225, 342);
    },
  },
  {
    name: 'Lotus Pond',
    scene: 'pond',
    sky: ['#0f1e3c', '#204d5f', '#407d83', '#f6b0a4'],
    layout(add) {
      for (const [x, y] of [
        [95, 151],
        [355, 151],
        [225, 234],
        [95, 318],
        [355, 318],
      ]) {
        add(x, y);
        for (let i = 0; i < 8; i++) add(x + 61 * Math.cos((i * tau) / 8), y + 61 * Math.sin((i * tau) / 8));
      }
    },
  },
  {
    name: 'Windmill Hill',
    scene: 'mill',
    sky: ['#162b53', '#35587d', '#668889', '#fed887'],
    layout(add) {
      for (let arm = 0; arm < 6; arm++) {
        for (let i = 0; i < 6; i++) {
          const a = (tau * arm) / 6 + i * 0.46;
          const r = 46 + i * 24;
          add(225 + 1.16 * r * Math.cos(a), 232 + 0.91 * r * Math.sin(a));
        }
      }
      add(225, 232);
    },
  },
];

export function placePegs(course, seed) {
  const pegs = [];
  courses[course].layout((x, y) => pegs.push({ x, y, r: 9, star: false, hit: false }));
  // On return visits, spread five targets down each side of the course.
  let state = Math.imul(seed + 1, 0x9e3779b9) >>> 0;
  // Reserve one exposed opening shot on a randomly chosen side.
  const opening = state >>> 31;
  pegs.sort((a, b) => a.y - b.y);
  const sides = [pegs.filter((p) => p.x >= 225), pegs.filter((p) => p.x < 225)];
  for (const [side, pool] of sides.entries()) {
    for (let i = 0; i < 5; i++) {
      const start = Math.floor((pool.length * i) / 5);
      const end = Math.floor((pool.length * (i + 1)) / 5);
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const index = i === 0 && side === opening ? 0 : start + Math.floor((state / 2 ** 32) * (end - start));
      Object.assign(pool[index], { star: true, r: 14 });
    }
  }
  return pegs;
}

// A shuffled bag gives every course one turn before a second lap starts.
// At a lap boundary the last course stays out for the first draw only.
export function nextCourse(visited, seed) {
  const skip = visited.length === courses.length ? visited.slice(-1) : visited;
  const choices = courses.map((_, i) => i).filter((i) => !skip.includes(i));
  return choices[(seed >>> 0) % choices.length];
}

export function visitCourse(visited, course) {
  const lap = visited.length === courses.length ? [] : visited;
  return [...lap.filter((i) => i !== course), course];
}

const key = 'atlas-command.pachinko.v1';
let tour = { visited: [], crowns: [] };
let inMemory = false;
const validCourse = (i) => Number.isInteger(i) && i >= 0 && i < courses.length;
const unique = (entries) => [...new Set(entries)].filter(validCourse);

export function getTour() {
  if (inMemory) return tour;
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(data?.visited) && Array.isArray(data?.crowns)) {
      tour = { visited: unique(data.visited), crowns: unique(data.crowns) };
    }
  } catch {
    // The tour still rotates in memory if a browser blocks file storage.
  }
  return tour;
}

// The campaign backup carries medals only. Keep the current device's course rotation.
export function restoreCrowns(crowns) {
  if (!Array.isArray(crowns) || !crowns.length || crowns.length > courses.length) return;
  for (const course of crowns) if (!validCourse(course)) return;
  const local = getTour();
  const merged = unique([...local.crowns, ...crowns]);
  if (merged.length > local.crowns.length) saveTour(local.visited, merged);
}

export function saveTour(visited, crowns) {
  tour = { visited, crowns };
  try {
    localStorage.setItem(key, JSON.stringify(tour));
    inMemory = false;
  } catch {
    // Festival rewards are handled by the campaign, independently of this record.
    inMemory = true;
  }
}
