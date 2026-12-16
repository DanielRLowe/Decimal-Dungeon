// Use exactly the same route search as a real order. The preview changes a
// copy of just one country's building list. No units or orders are created.
export function compareRoutes(S, s, id, key) {
  if (s.owners[id] !== 0 || !['rail', 'harbor', 'airport'].includes(key)) return null;
  const country = s.countries[id];
  if (country.built.includes(key) || (key === 'harbor' && !S.harborRoutes(id).length)) return null;
  const check = S.canBuild(s, id, key);
  const queued = S.projects(country).find((p) => p.key === key);
  const ready = queued?.days ?? check.days ?? null;
  const paths = (countries, type) => {
    const u = { owner: 0, id: 1, country: id, type };
    return S.orderPaths({ ...s, countries, units: [u] }, [1]).get(1).options;
  };
  const countries = s.countries.slice();
  countries[id] = { ...country, built: [...country.built, key] };
  const before = paths(s.countries, 'infantry');
  const after = paths(countries, key === 'airport' ? 'jet' : 'infantry');
  const rows = [];
  for (const [to, trip] of after) {
    const was = before.get(to);
    if (was && was.days <= trip.days) continue;
    const due = s.warnings.find((w) => w.target === to)?.due ?? null;
    const arrival = ready == null ? null : s.day + ready + trip.days;
    rows.push({
      to,
      was,
      trip,
      arrival,
      due,
      inTime: due !== null && arrival !== null && arrival <= due,
      home: s.owners[to] === 0,
      daysSaved: was ? was.days - trip.days : 0,
    });
  }
  rows.sort(
    (a, b) =>
      (a.due ?? Infinity) - (b.due ?? Infinity) ||
      b.home - a.home ||
      Number(!!a.was) - Number(!!b.was) ||
      b.daysSaved - a.daysSaved ||
      a.trip.days - b.trip.days ||
      a.to - b.to,
  );
  return { id, key, rows, ready };
}
