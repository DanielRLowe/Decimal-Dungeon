// A movement can contain many paths, and different groups can finish on
// different days. Give each destination one entry with the final ETA.
export function journeys(s, strategy) {
  const trips = new Map();
  if (!s) return trips;
  const deadlines = new Map(s.attacks.map((a) => [a.to, a.due]));
  for (const u of s.units) {
    if (u.owner || !u.move || u.transit) continue;
    const leg = u.move;
    const destination = u.route?.at(-1) ?? leg.to;
    let trip = trips.get(destination);
    if (!trip) {
      trip = {
        destination,
        attack: deadlines.has(destination),
        arrival: leg.end,
        total: 0,
        counts: {},
        legs: new Map(),
        next: new Map(),
      };
      trips.set(destination, trip);
    }
    trip.total++;
    trip.counts[u.type] = (trip.counts[u.type] || 0) + 1;
    trip.legs.set(leg.from + '-' + leg.to, [leg.from, leg.to]);
    let prev = leg.to,
      day = leg.end;
    for (const id of u.route || []) {
      trip.next.set(prev + '-' + id, [prev, id]);
      day += strategy.travelDays(s, u, prev, id);
      prev = id;
    }
    trip.arrival = deadlines.get(destination) ?? Math.max(day, trip.arrival);
  }
  return trips;
}

export const remainingPaths = (trip) => (trip ? [...trip.legs.values(), ...trip.next.values()] : []);
