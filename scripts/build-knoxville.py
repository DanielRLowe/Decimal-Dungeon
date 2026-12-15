"""Build a standalone OpenStreetMap extract for the Knoxville explorer.
Usage: python3 scripts/build-knoxville.py tennessee-latest.osm.pbf
Requires osmium 4.4 and shapely 2.2. Source https://download.geofabrik.de/north-america/us/tennessee.html
Output is a derivative database under ODbL 1.0. No address, person or contributor fields.
"""
import sys, re, json
from pathlib import Path
import osmium
from shapely.geometry import Polygon, LineString, box
from shapely import get_parts

# Local equirectangular meters relative to downtown Knoxville.
LON,LAT = -83.92,35.965
def point(loc):
    return (round((loc.lon-LON)*90200),round((LAT-loc.lat)*110960))

bounds = (-25000,-15500,15500,13500)
extent = box(*bounds)
def nearby(p):
    return bounds[0] <= p[0] <= bounds[2] and bounds[1] <= p[1] <= bounds[3]
def local(nodes,large=False):
    if not nodes or not nodes[0].location.valid(): return False
    p=point(nodes[0].location)
    if nearby(p):return True
    return large and any(n.location.valid() and nearby(point(n.location)) for n in nodes)
def coords(nodes):
    return [point(n.location) for n in nodes if n.location.valid()]
def flat(path):
    return [round(c) for p in path for c in p]
def meters(tags):
    for k,mult in [('height',1),('building:levels',3.4)]:
        raw=tags.get(k,'')
        match=re.match(r'^(\d+(?:\.\d+)?)',raw)
        if match:
            h=float(match.group(1))*mult
            if 'ft' in raw or "'" in raw:h*=.3048
            if 2<h<250:return round(h)
    return 0

roads=[]; shapes=[]; blocks=[]; places={}; pois={}
def named(tags,xy):
    name=tags.get('name','')
    if not name or not nearby(xy):return
    if tags.get('place') in ('suburb','neighbourhood','town','village','hamlet','quarter','city'):
        places[name]=xy
    if re.search(r'Sunsphere|Neyland Stadium|Market Square|Tennessee Theatre|World.s Fair Park|Knoxville Zoo|Zoo Knoxville|UT Gardens|Ijams Nature Center|University of Tennessee, Knoxville|Knoxville Museum of Art|Knoxville Civic Coliseum|West Town Mall|Knoxville Botanical Garden|Lakeshore Park|Old City|Knoxville Station|Knoxville Convention Center|Knoxville City Hall|Knoxville Downtown Island|Knoxville High School|Knoxville College|Knoxville Smokies|Cal Johnson Park|Covenant Health Park|Marble Springs|Memorial Auditorium|Volunteer Landing|Charles Krutch Park|Krutch Park|Knoxville Visitors Center|Knoxville Central|Tom Black Track|Thompson.Boling|James White.s Fort|Maple Hall|Knoxville Airport',name):
        pois[name]=xy

def handle_area(item):
    t=item.tags
    typ='water' if t.get('natural') in ('water','bay') or t.get('waterway')=='riverbank' else (
        'green' if t.get('leisure') in ('park','garden','nature_reserve','golf_course','pitch','recreation_ground') or t.get('landuse') in ('grass','recreation_ground','cemetery','village_green','forest') or t.get('natural') in ('wood','scrub','wetland','grassland') else (
        'campus' if t.get('amenity') in ('college','university','school') else (
        'building' if 'building' in t else None)))
    if not typ:return
    for outer in item.outer_rings():
        if not local(outer,typ!='building'):continue
        pts=coords(outer)
        if len(pts)<4:continue
        holes=[hole for h in item.inner_rings(outer) if len(hole:=coords(h))>=4]
        poly=Polygon(pts,holes)
        if poly.is_empty:continue
        x,y=map(round,poly.centroid.coords[0])
        named(t,(x,y))
        if typ=='building':
            # Retain detailed footprints in central Knoxville and large buildings farther out.
            central=-5000<=x<=4100 and -3800<=y<=3300
            if poly.area < (42 if central else 1350):continue
            outline=poly.simplify(.85 if central else 2.4)
            if not outline.is_valid:continue
            blocks.append([meters(t),flat(list(outline.exterior.coords)[:-1]),*[flat(list(h.coords)[:-1]) for h in outline.interiors]])
        else:
            if poly.area<150:continue
            if not poly.is_valid:poly=poly.buffer(0)
            for p in get_parts(poly.intersection(extent).simplify(2.2)):
                if p.geom_type=='Polygon' and p.area>150:
                    shapes.append([typ,flat(p.exterior.coords),*[flat(h.coords) for h in p.interiors]])
levels={'motorway':5,'trunk':4,'primary':4,'secondary':3,'tertiary':2,'residential':1,'unclassified':1,'living_street':1,'pedestrian':1,'cycleway':0}
keys=('highway','building','natural','waterway','landuse','leisure','amenity','railway','place','name')
data=osmium.FileProcessor(sys.argv[1]).with_locations().with_areas().with_filter(osmium.filter.KeyFilter(*keys))
for item in data:
    if item.is_node():
        if 'name' in item.tags and item.location.valid():named(item.tags,point(item.location))
    elif item.is_area():handle_area(item)
    elif item.is_way():
        t=item.tags
        kind=t.get('highway','')
        rank=levels.get(kind,2 if kind.endswith('_link') else -1)
        if t.get('railway')=='rail':rank=-2
        elif t.get('waterway') in ('stream','river','canal'):rank=-3
        if rank==-1 or not local(item.nodes,rank>=3 or rank<0):continue
        pts=coords(item.nodes)
        if len(pts)<2:continue
        name=t.get('ref','') if rank==5 else t.get('name','')
        if name:named(t,pts[len(pts)//2])
        for p in get_parts(LineString(pts).intersection(extent).simplify(1.4)):
            if p.geom_type=='LineString' and p.length>3:
                roads.append([rank,name or '',flat(p.coords)])
out=Path(__file__).resolve().parents[1]/'web/atlas-ui/knoxville.js'
content={'bounds':bounds,'roads':roads,'land':shapes,'buildings':blocks,'neighborhoods':places,'poi':pois}
print({k:len(v) for k,v in content.items()},pois,flush=True)
assert len(roads)>500 and len(blocks)>200 and len(shapes)>20
out.write_text('/* © OpenStreetMap contributors. Knoxville extract via Geofabrik. ODbL 1.0 https://www.openstreetmap.org/copyright */\nglobalThis.KnoxvilleMap='+json.dumps(content,ensure_ascii=False,separators=(',',':'))+';\n')
