"""Index outlines outside Atlas Command's original roster.

Run after updating the base atlas using the same Natural Earth boundary file.
python3 scripts/build-atlas-territories.py ne_50m_admin_0_countries.zip ne_10m_populated_places.zip
"""
import json
from pathlib import Path
import runpy
import sys
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
WEB = HERE.parent / "web"
BASE = runpy.run_path(str(HERE / "build-world-atlas.py"))
places = runpy.run_path(str(HERE / "build-atlas-regions.py"))
_, city_rows = places["unpack"](sys.argv[2])
atlas = (WEB / "campaign-data.js").read_text()
capitals = (WEB / "capitals.js").read_text()
lakes = places["CAPS"]["geometry"](json.loads(capitals.split("const lakes = ")[1].split(";")[0]))
roster = {
    json.loads(line.strip().rstrip(","))["code"]
    for line in atlas.splitlines() if line.lstrip().startswith('{"id":')
}
outlines = []
index = []
with ZipFile(sys.argv[1]) as archive:
    def read(suffix):
        return archive.read(next(k for k in archive.namelist() if k.endswith(suffix)))

    for row, rings in zip(BASE["dbf_rows"](read(".dbf")), BASE["shape_records"](read(".shp"))):
        code = row["ISO_A3_EH"]
        if code == "ATA" or (code in roster and row["ADM0_A3"] not in ("IOA", "ATC")):
            continue
        path = BASE["shape"](rings)
        if path:
            outlines.append(path)
            country = row["ADM0_A3"]
            shape = places["CAPS"]["geometry"](path)
            cities = []
            for p in city_rows:
                kind = p["featurecla"]
                if p["adm0_a3"] != country or "historic" in kind.lower() or "scientific" in kind.lower():
                    continue
                x, y = places["on_land"](country, *places["point"](p), {country: shape}, lakes)
                if places["CAPS"]["inside"](shape, x, y):
                    rank = (int(p["adm0cap"]), kind.startswith("Admin-0"), int(p["pop_max"]))
                    cities.append((rank, [places["label"](p), x, y, int(p["pop_max"]), int(p["scalerank"])]))
            data = [city for _, city in sorted(cities, reverse=True)]
            index.append([row["NAME_EN"], row["SUBREGION"], path.count("M"), data])

if json.dumps("".join(outlines)) not in atlas:
    raise ValueError("These territory outlines do not match the base map.")
source = WEB / "atlas-borders.js"
before, rest = source.read_text().split("// BEGIN territory index")
_, after = rest.split("// END territory index")
rows = [f"    {json.dumps(row,ensure_ascii=False)}," for row in index]
source.write_text(before + "// BEGIN territory index\n  const extra = [\n" +
                  "\n".join(rows) + "\n  ];\n  // END territory index" + after)
