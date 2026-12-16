// Portable and bounded. A replay contains only the pieces that arrived,
// never references to live units, HTML, player names or simulation RNG.
export const MAX_SCENES = 12;
export const types = ['infantry', 'tank', 'jet', 'ship'];
const count = (group) => types.map((k) => group.reduce((n, u) => n + (u.type === k), 0));
export const sum = (lineup) => lineup.reduce((n, c) => n + c, 0);
export function entry(event) {
  const { day, country, kind, won, owner, report, participants, opposition = [], rebels } = event;
  const us = count(participants);
  const them = rebels ? [rebels, 0, 0, 0] : count(opposition);
  return {
    day,
    country,
    kind,
    owner,
    won,
    us,
    them,
    water: !!(event.water || us[3] || them[3]),
    lost: report?.lost ?? event.legacyLoss ?? 0,
    enemyLost: report?.enemyLost ?? 0,
  };
}

export function safeHistory(history, s) {
  if (!s || !Array.isArray(history)) return [];
  const natural = (x) => Number.isSafeInteger(x) && x >= 0;
  const valid = (a) => Array.isArray(a) && a.length === 4 && a.every((n) => natural(n) && n < 1e7);
  return (
    history
      .slice(0, MAX_SCENES)
      .filter(
        (r) =>
          r &&
          natural(r.country) &&
          r.country < s.owners.length &&
          (r.owner === -1 || (natural(r.owner) && r.owner > 0 && r.owner < s.factions.length)) &&
          typeof r.won === 'boolean' &&
          typeof r.water === 'boolean' &&
          ['defense', 'attack', 'reclaim'].includes(r.kind) &&
          natural(r.day) &&
          r.day <= s.day &&
          valid(r.us) &&
          valid(r.them) &&
          natural(r.lost) &&
          r.lost <= sum(r.us) &&
          natural(r.enemyLost) &&
          r.enemyLost <= sum(r.them),
      )
      // Never allow preview-only controls, HTML or embedded objects from a
      // backup to be passed to the renderer as part of a legitimate replay.
      .map(({ country, owner, won, water, kind, day, us, them, lost, enemyLost }) => ({
        country,
        owner,
        won,
        water,
        kind,
        day,
        us,
        them,
        lost,
        enemyLost,
      }))
  );
}

export function previewScene(s, country, plan, S) {
  const defense = s.owners[country] === 0;
  const rebels = s.countries[country].rebels;
  const challenge = s.warnings.find((w) => w.target === country);
  const owner = defense ? (challenge?.owner ?? -1) : s.owners[country];
  const ids = new Set(plan?.units);
  const scene = entry({
    kind: rebels ? 'reclaim' : defense ? 'defense' : 'attack',
    country,
    owner,
    participants: s.units.filter((u) => u.owner === 0 && ids.has(u.id)),
    opposition: owner > 0 ? S.forces(s, owner, country, defense) : [],
    rebels,
    water: plan?.paths.some(([a, b]) => b === country && S.waterLink(a, b)),
  });
  scene.preview = true;
  return scene;
}

export function landscape(nation, water) {
  if (water) return 'harbor';
  if (
    /^(DZA|MAR|EGY|NAM|BWA|LBY|SDN|ESH|SOM|TCD|SAU|QAT|MRT|YEM|OMN|ARE|JOR|IRQ|SYR|IRN|KWT|TUN|ISR|BHR|NER|MLI|AUS|DJI|TKM)$/.test(
      nation.code,
    )
  )
    return 'dunes';
  if (/^(CAN|ISL|NOR|SWE|FIN|RUS|GRL|MNG)$/.test(nation.code)) return 'glacier';
  if (
    /^(BRA|GTM|BLZ|PNG|KEN|COL|CRI|HND|PAN|NIC|SLV|VEN|ECU|SUR|GUY|VNM|THA|IDN|PHL|TZA|MDG|LAO|KHM|MYS|LKA|MMR|NGA|COG|COD|GAB|GHA|CMR|UGA|IND|SGP|CIV|LBR|SLE|BEN|TGO|CAF|GNQ|BOL)$/.test(
      nation.code,
    )
  )
    return 'canopy';
  if (/^(CHE|NPL|CHL|GEO|AUT|KAZ|AFG|PAK|PER|KGZ|TJK|ITA|BTN|ARG|SVN|AND)$/.test(nation.code))
    return 'summit';
  if (nation.seaNeighbors.length && !nation.neighbors.length) return 'harbor';
  return 'valley';
}

// Scale an unlimited army down to a readable number of actors, with at
// least one miniature per participating type. Numeric labels stay exact.
export function cast(lineup) {
  const caps = [7, 3, 3, 2];
  const seats = lineup.map((n) => Number(n > 0));
  while (sum(seats) < 10) {
    let best = -1,
      priority = 0;
    for (let i = 0; i < 4; i++) {
      if (seats[i] >= Math.min(caps[i], lineup[i])) continue;
      const score = lineup[i] / (seats[i] + 1);
      if (score > priority) {
        priority = score;
        best = i;
      }
    }
    if (best < 0) break;
    seats[best]++;
  }
  return seats;
}

export const resultText = (r) =>
  r.kind === 'defense'
    ? r.won
      ? 'Border held'
      : 'Border lost'
    : r.kind === 'reclaim'
      ? 'Country reclaimed'
      : r.won
        ? r.owner < 0
          ? 'New territory'
          : 'Victory'
        : 'Turned back';
