#!/usr/bin/env python3
"""Regenerate the offline modern states, provinces and populated places.

python3 scripts/build-atlas-regions.py ne_10m_admin_1_states_provinces.zip ne_10m_populated_places.zip

Public-domain Natural Earth data, https://www.naturalearthdata.com/about/terms-of-use/
https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_admin_1_states_provinces.zip
https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_populated_places.zip
"""
import argparse
import collections
import json
import math
import runpy
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
WEB = HERE.parent / 'web'
BASE = runpy.run_path(str(HERE / 'build-world-atlas.py'))
CAPS = runpy.run_path(str(HERE / 'build-capitals.py'))


def unpack(path, polygons=False):
    with zipfile.ZipFile(path) as archive:
        def read(suffix):
            return archive.read(next(k for k in archive.namelist() if k.endswith(suffix)))
        rows = [{k.lower(): v for k, v in r.items()} for r in BASE['dbf_rows'](read('.dbf'))]
        version = read('VERSION.txt').decode().strip()
        if polygons:
            shapes = list(BASE['shape_records'](read('.shp')))
            assert len(shapes) == len(rows)
            return version, zip(rows, shapes)
        return version, rows


def country(row):
    return {'PSX': 'PSE', 'SDS': 'SSD'}.get(row['adm0_a3'], row['adm0_a3'])


def label(row):
    return ' '.join((row['name_en'] or row['name']).split())


def project(lon, lat):
    return round((lon + 180) * 1000 / 360, 3), round((85 - lat) * 540 / 152, 3)


def point(row):
    return project(float(row['longitude']), float(row['latitude']))


def simplify(points, tolerance):
    """Douglas-Peucker with the same tie-break in both border directions."""
    if len(points) <= 2:
        return points
    x, y = points[0]
    dx, dy = points[-1][0]-x, points[-1][1]-y
    d2 = dx*dx+dy*dy
    best = tolerance*tolerance
    pivot = None
    for i in range(1, len(points)-1):
        u, v = points[i][0]-x, points[i][1]-y
        t = (u*dx+v*dy)/d2 if d2 else 0
        if t <= 0:
            dist = u*u+v*v
        elif t >= 1:
            dist = (u-dx)**2+(v-dy)**2
        else:
            dist = (dx*v-dy*u)**2 / d2
        if dist > best:
            pivot, best = i, dist
    if pivot is None:
        return [points[0], points[-1]]
    return simplify(points[:pivot+1], tolerance)[:-1]+simplify(points[pivot:], tolerance)


def junctions(polygons):
    # At a border fork two rings have different pairs of neighbors. Keeping
    # those vertices fixed lets adjacent states simplify their common edges
    # identically without moving the existing national map or its targets.
    neighbors = {}
    forks = set()
    for _, rings in polygons:
        for ring in rings:
            for i, p in enumerate(ring[:-1]):
                a, b = ring[i-1 if i else -2], ring[i+1]
                pair = (a, b) if a < b else (b, a)
                if neighbors.setdefault(p, pair) != pair:
                    forks.add(p)
    return forks


def outline(ring, forks, tolerance):
    raw = ring[:-1]
    cuts = [i for i, p in enumerate(raw) if p in forks] or [raw.index(min(raw))]
    cuts.append(cuts[0]+len(raw))
    coords = [project(*p) for p in raw]
    coords += coords
    out = []
    for i, j in zip(cuts, cuts[1:]):
        seg = coords[i:j+1]
        if seg[0] > seg[-1]:
            edge = simplify(seg[::-1], tolerance)[::-1]
        else:
            edge = simplify(seg, tolerance)
        out.extend(edge[:-1])
    # Small islands can collapse at continental resolution. Keep them when
    # they represent a whole region, even if they are only a few pixels wide.
    if len(set(out)) < 3 or BASE['area'](out+[out[0]]) == 0:
        return None
    return out


def path_for(rings, forks, tolerance):
    def fmt(x):
        return f'{x:.3f}'.rstrip('0').rstrip('.') or '0'

    result = []
    biggest = max(rings, key=BASE['area'])
    for ring in rings:
        if ring is not biggest and BASE['area'](ring) < .00025:
            continue
        shape = outline(ring, forks, tolerance)
        if not shape and ring is biggest:
            shape = outline(ring, forks, .0001)
        if shape:
            result.append('M'+' '.join(fmt(x)+','+fmt(y) for x, y in shape)+'Z')
    return ''.join(result)


def center(row, geometry):
    # A few source label points fall off the simplified polygon, e.g. on an
    # island. Pick a point on the widest horizontal chord in the largest part.
    x, y = point(row)
    if CAPS['inside'](geometry, x, y):
        return x, y
    _, (_, t, _, b) = max(geometry, key=lambda g: BASE['area'](g[0]+[g[0][0]]))
    candidates = []
    for k in range(19):
        y = t + (k+.5)*(b-t)/19
        cuts = []
        for line, (_, top, _, bottom) in geometry:
            if not top <= y <= bottom:
                continue
            ax, ay = line[-1]
            for bx, by in line:
                if (ay > y) != (by > y):
                    cuts.append(ax + (bx-ax)*(y-ay)/(by-ay))
                ax, ay = bx, by
        cuts.sort()
        candidates.extend((r-l, (r+l)/2, y) for l, r in zip(cuts[::2], cuts[1::2]))
    _, x, y = max(candidates)
    return round(x, 6), round(y, 6)


def on_land(code, x, y, countries, lakes, region=None):
    # The more detailed admin-1 source has islands and peninsulas absent
    # from the campaign's coarser country paths. Snap coastal pins locally
    # but don't move an unmapped island to another island or the mainland.
    inside = CAPS['inside']
    land = countries[code]
    if inside(land, x, y) and not inside(lakes, x, y):
        return x, y
    for radius in (.005, .015, .03, .06, .12, .22):
        for i in range(12):
            angle = i*math.pi/6
            a, b = round(x+radius*math.cos(angle), 4), round(y+radius*math.sin(angle), 4)
            if (not region or inside(region, a, b)) and inside(land, a, b) and not inside(lakes, a, b):
                return a, b
    return x, y


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('states')
    parser.add_argument('cities')
    args = parser.parse_args()
    nations = [json.loads(line.strip().rstrip(','))
               for line in (WEB / 'campaign-data.js').read_text(encoding='utf8').splitlines()
               if line.lstrip().startswith('{"id":')]
    roster = {n['code']: CAPS['geometry'](n['path']) for n in nations}
    assert len(roster) == 195
    capitals = (WEB / 'capitals.js').read_text(encoding='utf8')
    lakes = CAPS['geometry'](json.loads(capitals.split('const lakes = ')[1].split(';')[0]))
    revision, rows = unpack(args.states, polygons=True)
    groups = collections.defaultdict(list)
    for row, rings in rows:
        if country(row) in roster and label(row):
            groups[country(row)].append((row, rings))
    regions = []
    lookup = collections.defaultdict(list)
    for code in sorted(groups):
        polygons = groups[code]
        if len(polygons) == 1:
            continue  # No internal divisions in this dataset.
        forks = junctions(polygons)
        tolerance = .022 if code in ('USA', 'CAN') else .046
        english_names = collections.Counter(label(row) for row, _ in polygons)
        for row, rings in polygons:
            name = label(row)
            if row['name'] and (code in ('USA', 'CAN') or english_names[name] > 1):
                name = row['name']
            path = path_for(rings, forks, tolerance)
            if not path:
                continue
            geom = CAPS['geometry'](path)
            x, y = center(row, geom)
            x, y = on_land(code, x, y, roster, lakes, geom)
            assert CAPS['inside'](geom, x, y), (code, name, x, y)
            lookup[code].append((geom, name, row['name']))
            regions.append(dict(name=name, code=code, x=x, y=y, path=path))
    cities = []
    city_version, places = unpack(args.cities)
    for row in places:
        code = country(row)
        if code not in roster or row['featurecla'].lower() in (
                'historic place', 'scientific station', 'meteorological station'):
            continue
        name = label(row)
        if code == 'USA' and row['adm0cap'] == '1':
            name = 'Washington, D.C.'
        x, y = point(row)
        state = row['adm1name']
        geom, region = next(((g, n) for g, n, _ in lookup[code] if CAPS['inside'](g, x, y)), (None, None))
        if not region:
            region = next((n for _, n, alt in lookup[code] if state in (n, alt)), state)
        x, y = on_land(code, x, y, roster, lakes, geom)
        cities.append(dict(name=name, code=code, x=x, y=y, pop=max(0, int(row['pop_max'])),
                           region=region, rank=int(row['scalerank'])))
    # Some microstates have no city point in the source. Reuse the capital
    # or seat of government already positioned in the offline base map.
    for code in sorted(roster.keys()-{c['code'] for c in cities}):
        data = capitals.split('\n    '+code+':')[1].splitlines()[0].rstrip(',')
        name, x, y = json.loads(data)[:3]
        cities.append(dict(name=name, code=code, x=x, y=y, pop=0, region='', rank=7))
    cities.sort(key=lambda c: (c['rank'], -c['pop'], c['code'], c['name']))
    assert sum(r['code'] == 'USA' for r in regions) == 51
    assert sum(r['code'] == 'CAN' for r in regions) == 13
    assert any(c['name'] == 'Knoxville' and c['region'] == 'Tennessee' for c in cities)
    assert all(r['name'] and 0 <= r['x'] <= 1000 and 0 <= r['y'] <= 540 for r in regions+cities)
    data = json.dumps(dict(regions=regions, cities=cities), ensure_ascii=False, separators=(',', ':'))
    out = WEB / 'atlas-ui' / 'regions.js'
    out.write_text(f'/* Natural Earth 1:10m, Admin 1 v{revision}, Populated Places v{city_version}. '
                   'POP_MAX is used only for relative label priority. See scripts/build-atlas-regions.py. */\n'
                   'globalThis.AtlasRegions='+data+';\n', encoding='utf8')
    print(f'Wrote {out.name}, {len(regions):,} regions and {len(cities):,} cities.')


if __name__ == '__main__':
    main()
