// A single digit per country keeps a long campaign's ownership history
// small. Only the map changes are recorded, never orders or lesson data.
export const MAX_MAPS = 192;
const encode = (s) => s.owners.map((owner) => owner + 1).join('');
const decode = (map) => Array.from(map, (c) => Number(c) - 1);
export function recordMap(log, s) {
  if (!s) return;
  const map = encode(s);
  const last = log.at(-1);
  if (last?.map === map) return;
  if (last?.day === s.day) log.pop();
  log.push({ day: s.day, map });
  if (log.length > MAX_MAPS) {
    // Keep the original map, the latest 96 changes and a sampling of
    // earlier maps. Dates are never interpolated into new events.
    log.splice(0, 96, ...log.slice(0, 96).filter((_, i) => i % 2 === 0));
  }
}

export function recoverMaps(s, archive) {
  if (!s) return [];
  const fresh = () => [{ day: s.day, map: encode(s) }];
  if (!Array.isArray(archive) || !archive.length || archive.length > MAX_MAPS) return fresh();
  const log = [];
  for (const frame of archive) {
    if (
      !frame ||
      !Number.isSafeInteger(frame.day) ||
      frame.day < 1 ||
      frame.day <= (log.at(-1)?.day ?? 0) ||
      frame.day > s.day ||
      typeof frame.map !== 'string' ||
      frame.map.length !== s.owners.length ||
      /[^0-9]/.test(frame.map) ||
      decode(frame.map).some((side) => side >= s.factions.length)
    )
      return fresh();
    log.push({ day: frame.day, map: frame.map });
  }
  return log.at(-1).map === encode(s) ? log : fresh();
}

export function timeline(log, s) {
  const frames = [];
  let previous;
  for (const frame of log) {
    const owners = decode(frame.map);
    const totals = s.factions.map(() => 0);
    const changes = [];
    owners.forEach((side, id) => {
      if (side >= 0) totals[side]++;
      if (previous && side !== previous[id]) changes.push({ id, from: previous[id], side });
    });
    const yours = changes.filter((c) => c.from === 0 || c.side === 0);
    frames.push({ day: frame.day, owners, totals, changes, yours });
    previous = owners;
  }
  if (frames.at(-1).day < s.day) frames.push({ ...frames.at(-1), day: s.day, changes: [], yours: [] });
  return frames;
}
