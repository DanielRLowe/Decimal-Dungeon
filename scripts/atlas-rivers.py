"""Project Natural Earth ne_50m_rivers_lake_centerlines.zip onto the game atlas."""
from pathlib import Path
from struct import unpack_from, iter_unpack
import sys
from zipfile import ZipFile

with ZipFile(sys.argv[1]) as source:
    data = source.read('ne_50m_rivers_lake_centerlines.shp')
paths = []
offset = 100
while offset < len(data):
    length = unpack_from('>I', data, offset + 4)[0] * 2
    line = memoryview(data)[offset+8:offset+8+length]
    offset += 8 + length
    if unpack_from('<I', line)[0] == 0:
        continue
    assert unpack_from('<I', line)[0] == 3
    parts, count = unpack_from('<II', line, 36)
    starts = [*unpack_from('<' + 'I'*parts, line, 44), count]
    start = 44+parts*4
    points = [(round((lon+180)*1000/360, 2), round((85-lat)*540/152, 2))
              for lon, lat in iter_unpack('<dd', line[start:start+count*16])]
    for l, r in zip(starts, starts[1:]):
        paths.append('M' + ' '.join(f'{x},{y}' for x, y in points[l:r]))
(Path(__file__).resolve().parents[1]/'atlas'/'rivers.txt').write_text(''.join(paths))
