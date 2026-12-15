"""Extract local OpenStreetMap city districts from a Protomaps PMTiles basemap.
Only the build machine uses HTTP. The browser opens small local city scripts.
See https://docs.protomaps.com/basemaps/downloads for current basemap URLs.
"""

import json
import subprocess
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from functools import lru_cache
from math import asinh, cos, floor, pi, radians, tan
from pathlib import Path

import requests
from pmtiles.tile import (
    deserialize_directory,
    deserialize_header,
    find_tile,
    zxy_to_tileid,
)

ROOT = Path(__file__).resolve().parents[1]
DEFAULT = "https://build.protomaps.com/20261215.pmtiles"


def capitals():
    rows = json.loads(
        subprocess.check_output(
            [
                "node",
                "-e",
                """
const caps=require('./web/capitals.js'), nations=require('./web/campaign-data.js').NATIONS;
console.log(JSON.stringify(nations.map(n=>{const c=caps.get(n.id);return {code:n.code,name:c.name,center:[c.x*.36-180,85-c.y*152/540]}})))
""",
            ],
            cwd=ROOT,
        )
    )
    featured = json.loads((ROOT / "scripts/featured-capitals.json").read_text())
    overrides = json.loads((ROOT / "scripts/capital-centers.json").read_text())
    for row in rows:
        if row["code"] in overrides:
            row["center"] = overrides[row["code"]]
        row.update(featured.get(row["code"], {}))
        row["featured"] = row["code"] in featured
    return sorted(rows, key=lambda row: not row["featured"])


def grid(center, z):
    lon, lat = center
    n = 2**z
    return (
        n * (lon + 180) / 360,
        n * (1 - asinh(tan(radians(lat))) / pi) / 2,
        40075016.686 * cos(radians(lat)) / n,
    )


def district_radius(city):
    return 4000 if city["featured"] else 1580


def tiles(city, z):
    x, y, side = grid(city["center"], z)
    width = district_radius(city)
    return [
        (z, i, j)
        for i in range(floor(x - width / side), floor(x + width / side) + 1)
        for j in range(floor(y - width / side), floor(y + width / side) + 1)
    ]


class Archive:
    def __init__(self, url, cache):
        self.url = url
        self.cache = Path(cache) / Path(url).stem
        self.cache.mkdir(parents=True, exist_ok=True)
        self.local = threading.local()
        data = self.get(0, 16384)
        self.header = deserialize_header(data)
        start = self.header["root_offset"]
        self.directory = deserialize_directory(data[start : start + self.header["root_length"]])

    def get(self, start, length):
        filename = self.cache / f"{start}-{length}"
        if filename.exists():
            return filename.read_bytes()
        if not hasattr(self.local, "session"):
            self.local.session = requests.Session()
        for attempt in range(4):
            try:
                end = start + length - 1
                with self.local.session.get(
                    self.url,
                    headers={
                        "Range": f"bytes={start}-{end}",
                        "User-Agent": "AtlasCommand-Offline-Builder/1.0",
                    },
                    stream=True,
                    timeout=35,
                ) as r:
                    r.raise_for_status()
                    if r.status_code != 206 or not r.headers.get("Content-Range", "").startswith(
                        f"bytes {start}-{end}/"
                    ):
                        raise ValueError("Expected partial content from archive")
                    data = r.content
                    if len(data) != length:
                        raise ValueError("Incomplete download")
                    filename.write_bytes(data)
                    return data
            except (requests.RequestException, ValueError):
                if attempt == 3:
                    raise
                time.sleep(1 + 2**attempt)

    @lru_cache(maxsize=12)
    def leaf(self, off, size):
        return deserialize_directory(self.get(off, size))

    def address(self, t):
        id = zxy_to_tileid(*t)
        item = find_tile(self.directory, id)
        if item.run_length == 0:
            item = find_tile(
                self.leaf(self.header["leaf_directory_offset"] + item.offset, item.length), id
            )
        return self.header["tile_data_offset"] + item.offset, item.length

    def path(self, t):
        return self.cache / ("%d-%d-%d.pbf.gz" % t)

    def extract(self, city, z):
        paths = [self.path(t) for t in tiles(city, z)]
        wanted = sorted(
            [(*self.address(t), self.path(t)) for t in tiles(city, z) if not self.path(t).exists()]
        )
        while wanted:
            start, n, path = wanted.pop(0)
            group = [(start, n, path)]
            end = start + n
            while wanted and wanted[0][0] <= end + 32000 and end - start < 1300000:
                entry = wanted.pop(0)
                group.append(entry)
                end = max(end, entry[0] + entry[1])
            data = self.get(start, end - start)
            for off, size, p in group:
                p.write_bytes(data[off - start : off - start + size])
        return sum(p.stat().st_size for p in paths)


def download(cities, url, cache, z):
    archive = Archive(url, cache)
    errors = []
    with ThreadPoolExecutor(max_workers=5) as pool:
        work = {pool.submit(archive.extract, c, z): c["code"] for c in cities}
        for n, f in enumerate(as_completed(work)):
            try:
                print(work[f], n + 1, "/", len(work), f.result(), flush=True)
            except Exception as e:
                errors.append(work[f])
                print("ERROR", work[f], str(e), flush=True)
    if errors:
        raise RuntimeError("Download incomplete: " + str(errors))


if __name__ == "__main__":
    import argparse

    p = argparse.ArgumentParser()
    p.add_argument("codes", nargs="*")
    p.add_argument("--cache", default="/tmp/atlas-capitals")
    p.add_argument("--url", default=DEFAULT)
    p.add_argument("--zoom", default=15, type=int)
    a = p.parse_args()
    download([c for c in capitals() if not a.codes or c["code"] in a.codes], a.url, a.cache, a.zoom)
