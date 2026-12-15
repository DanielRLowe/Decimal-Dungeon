"""Compile offline city scripts from a local cache of Protomaps vector tiles.
Install pmtiles, mapbox-vector-tile, requests and shapely, run capital_tiles.py,
then this script. Both accept zero or more three-letter country codes.
"""

import argparse
import gzip
import json
from concurrent.futures import ProcessPoolExecutor
from math import hypot
from pathlib import Path

from capital_tiles import DEFAULT, ROOT, capitals, district_radius, grid, tiles
from mapbox_vector_tile.Mapbox import vector_tile_pb2 as vector
from shapely import get_parts, union_all
from shapely.geometry import Polygon, box

LEVELS = {
    "motorway": 5,
    "trunk": 4,
    "primary": 4,
    "secondary": 3,
    "tertiary": 2,
    "residential": 1,
    "unclassified": 1,
    "living_street": 1,
    "pedestrian": 1,
    "cycleway": 0,
    "footway": 0,
}
GREENS = set(
    "park garden grass recreation_ground forest wood pitch nature_reserve golf_course village_green meadow playground".split()
)
PLACES = "museum gallery theatre monument library townhall town_hall attraction park marketplace square station cathedral university".split()


def paths(geom, origin, scale):
    """Read delta-coded vector tile geometry. City units are meters, south positive."""
    x = y = i = 0
    line = []
    while i < len(geom):
        cmd = geom[i] & 7
        n = geom[i] >> 3
        i += 1
        if cmd == 7:
            continue
        if cmd not in (1, 2):
            raise ValueError(cmd)
        if cmd == 1 and line:
            yield line
            line = []
        for _ in range(n):
            a, b = geom[i], geom[i + 1]
            i += 2
            x += (a >> 1) ^ -(a & 1)
            y += (b >> 1) ^ -(b & 1)
            line.append((round(origin[0] + x * scale), round(origin[1] + y * scale)))
    if line:
        yield line


def rings(lines):
    # Exterior rings in MVT have clockwise winding in screen coordinates.
    exterior = None
    for ring in lines:
        if len(ring) < 3:
            continue
        a = sum(x * q - y * p for (x, y), (p, q) in zip(ring, ring[1:] + ring[:1]))
        if a > 0:
            if exterior:
                yield Polygon(*exterior)
            exterior = (ring, [])
        elif a < 0 and exterior:
            exterior[1].append(ring)
    if exterior:
        yield Polygon(*exterior)


def shape(p):
    def flat(r):
        return [round(c) for pt in list(r.coords)[:-1] for c in pt]

    return [flat(p.exterior), *[flat(h) for h in p.interiors if len(h.coords) >= 4]]


def build(arg):
    city, cache, zoom = arg
    code = city["code"]
    featured = city["featured"]
    d = district_radius(city)
    cx, cy, side = grid(city["center"], zoom)
    poi = {}
    for name, lonlat in city.get("poi", {}).items():
        x, y, _ = grid(lonlat, zoom)
        poi[name] = [round((x - cx) * side), round((y - cy) * side)]
    roads, water, buildings, land, places = [], [], [], [], []
    names = {}
    for z, x, y in tiles(city, zoom):
        filename = cache / ("%d-%d-%d.pbf.gz" % (z, x, y))
        tile = vector.tile.FromString(gzip.decompress(filename.read_bytes()))
        left, top = (x - cx) * side, (y - cy) * side
        # Crop tile overlap before combining coastlines, rivers and parks.
        clip = box(
            max(-d, round(left)),
            max(-d, round(top)),
            min(d, round(left + side)),
            min(d, round(top + side)),
        )
        for layer in tile.layers:
            what = layer.name
            if what not in ("buildings", "landuse", "water", "roads", "places", "pois"):
                continue
            if featured and what == "pois":
                continue
            values = [v.ListFields()[0][1] for v in layer.values]
            for f in layer.features:
                if what == "buildings" and f.type != 3:
                    continue
                tags = {layer.keys[i]: values[j] for i, j in zip(f.tags[::2], f.tags[1::2])}
                kind = tags.get("kind", "")
                sub = tags.get("kind_detail", "")
                name = tags.get("name:en") or tags.get("name", "")
                lines = paths(f.geometry, (left, top), side / layer.extent)
                if what in ("pois", "places"):
                    if not name or len(name) > 55:
                        continue
                    if what == "pois" and kind not in PLACES:
                        continue
                    if what == "places" and kind != "neighbourhood":
                        continue
                    pos = next(lines)[0]
                    if max(map(abs, pos)) >= d - 100:
                        continue
                    if what == "places":
                        names[name] = pos
                    else:
                        places.append((PLACES.index(kind), hypot(*pos), name, pos))
                elif f.type == 2:
                    if what == "roads":
                        if tags.get("is_tunnel"):
                            continue
                        rank = LEVELS.get(
                            sub, 2 if sub.endswith("_link") else -2 if kind == "rail" else -1
                        )
                        if rank == -1 or rank == 0 and not name:
                            continue
                        if rank == 5:
                            name = tags.get("ref", name)
                    elif what == "water" and kind in ("river", "canal", "stream"):
                        rank = -3
                    else:
                        continue
                    for line in lines:
                        if len(line) < 2:
                            continue
                        if not any(-d <= px <= d and -d <= py <= d for px, py in line):
                            continue
                        roads.append([rank, name, [c for pt in line for c in pt]])
                elif f.type == 3:
                    if what == "buildings":
                        if kind != "building" or tags.get("min_height", 0) > 2:
                            continue
                        typ = "building"
                    elif what == "water" and kind not in ["swimming_pool", "fountain"]:
                        typ = "water"
                    elif what == "landuse":
                        if kind in GREENS:
                            typ = "green"
                        elif kind in ("college", "university", "school"):
                            typ = "campus"
                        else:
                            continue
                    else:
                        continue
                    for poly in rings(lines):
                        if poly.area < 20:
                            continue
                        if typ == "building":
                            bx, by = poly.centroid.coords[0]
                            if not (
                                left <= bx < left + side
                                and top <= by < top + side
                                and max(abs(bx), abs(by)) < d
                            ):
                                continue
                            distance = min(
                                [hypot(bx, by)] + [hypot(bx - u, by - v) for u, v in poi.values()]
                            )
                            size = poly.area
                            if size < (
                                48
                                if distance < 680
                                else 95
                                if distance < 1300
                                else 190
                                if distance < 2300
                                else 440
                            ):
                                continue
                            h = max(0, min(650, round(tags.get("height", 0))))
                            score = (size**0.6 + min(120, h) * 2) / (1 + distance / 650) ** 1.9
                            buildings.append((score, h, poly))
                        else:
                            if not poly.is_valid:
                                poly = poly.buffer(0)
                            for p in get_parts(poly.intersection(clip)):
                                if p.geom_type != "Polygon" or p.area < 55:
                                    continue
                                if typ == "water":
                                    water.append(p)
                                else:
                                    land.append([typ, *shape(p.simplify(1.9))])
    for p in get_parts(union_all(water, grid_size=1)):
        if p.geom_type == "Polygon" and p.area >= 40:
            land.append(["water", *shape(p.simplify(1.2))])
    blocks = []
    for _, height, p in sorted(buildings, key=lambda e: -e[0])[: 18000 if featured else 5100]:
        p = p.simplify(1.25)
        if p.area < 18 or not p.is_valid:
            continue
        blocks.append([height, *shape(p)])
    for _, _, name, pos in sorted(places):
        if len(poi) >= 12:
            break
        if name not in poi and all(hypot(pos[0] - u, pos[1] - v) > 185 for u, v in poi.values()):
            poi[name] = pos
    data = dict(
        code=code,
        name=city["name"],
        center=city["center"],
        bounds=[-d, -d, d, d],
        featured=featured,
        poi=poi,
        neighborhoods=names,
        roads=roads,
        land=land,
        buildings=blocks,
    )
    out = ROOT / "web" / "atlas-ui" / "cities" / f"{code}.js"
    out.parent.mkdir(exist_ok=True)
    out.write_text(
        "/* © OpenStreetMap contributors via Protomaps, ODbL 1.0 https://www.openstreetmap.org/copyright */\nglobalThis.AtlasCityData="
        + json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        + ";\n",
        encoding="utf-8",
    )
    return (code, len(blocks), len(roads), len(land), len(poi), out.stat().st_size)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("codes", nargs="*")
    p.add_argument("--cache", type=Path, default=Path("/tmp/atlas-capitals"))
    p.add_argument("--url", default=DEFAULT)
    p.add_argument("--zoom", default=15, type=int)
    p.add_argument("--jobs", type=int, default=4)
    a = p.parse_args()
    with ProcessPoolExecutor(a.jobs) as pool:
        for result in pool.map(
            build,
            [
                (c, a.cache / Path(a.url).stem, a.zoom)
                for c in capitals()
                if not a.codes or c["code"] in a.codes
            ],
        ):
            print(*result, flush=True)
