import collections,csv,datetime as dt,hashlib,io,json,os,urllib.request,zipfile
from zoneinfo import ZoneInfo
def read(path,cap):
    with urllib.request.urlopen('https://pakbus.app/gtfs/'+path,timeout=45) as r:
        data=r.read(cap+1)
        assert len(data)<=cap
        return data
manifest=json.loads(read('feeds.json',1000000))
feed=next(f for f in manifest['feeds'] if f['source']=='pakbus' and f['status']=='available')
raw=read('pakbus.zip',30000000)
assert hashlib.sha256(raw).hexdigest()==feed['sha256']
z=zipfile.ZipFile(io.BytesIO(raw))
assert sum(f.file_size for f in z.infolist())<250000000
def rows(name):
    if name+'.txt' in z.namelist():
        with z.open(name+'.txt') as src:
            yield from csv.DictReader(io.TextIOWrapper(src,encoding='utf-8-sig'))
b=json.load(open('cities/islamabad/city.json'))['bounds']
def inside(s):
    return b['south']<=float(s['stop_lat'])<=b['north'] and b['west']<=float(s['stop_lon'])<=b['east']
local={s['stop_id'] for s in rows('stops') if s['stop_lat'] and s['stop_lon'] and inside(s)}

import math,sys,functools
# Pakistan Bus Routes contributors, © OpenStreetMap contributors (ODbL 1.0).
start,end=[dt.date.fromisoformat(feed[k]) for k in ('startDate','endDate')]
assert 0 <= (end-start).days <= 366
days=collections.defaultdict(set)
for row in rows('calendar'):
    for i in range((end-start).days+1):
        date=start+dt.timedelta(days=i)
        if row['start_date']<=date.strftime('%Y%m%d')<=row['end_date'] and row[date.strftime('%A').lower()]=='1':
            days[row['service_id']].add(date.isoformat())
for e in rows('calendar_dates'):
    day=dt.datetime.strptime(e['date'],'%Y%m%d').date()
    if start<=day<=end:
        d=days[e['service_id']]
        (d.add if e['exception_type']=='1' else d.discard)(day.isoformat())
routes={r['route_id']:r['route_short_name'] or r['route_id'] for r in rows('routes')}
coords={r['stop_id']:(float(r['stop_lat']),float(r['stop_lon'])) for r in rows('stops') if r['stop_id'] in local}
lines=collections.defaultdict(list)
for p in rows('shapes'):
    lines[p['shape_id']].append((int(p['shape_pt_sequence']),float(p['shape_pt_lat']),float(p['shape_pt_lon'])))
def xy(a,b): return b*92500,a*111000
paths={}
for sid,points in lines.items():
    line=[]
    for _,lat,lon in sorted(points):
        x,y=xy(lat,lon)
        length=math.dist((x,y),xy(*line[-1][1:])) if line else 0
        if line and length<0.1: continue
        line.append([(line[-1][0] if line else 0)+length,lat,lon])
    if len(line)>1: paths[sid]=line
@functools.lru_cache(None)
def project(sid,stop):
    x,y=xy(*coords[stop])
    best=(101,None)
    for (d,a,b),(f,c,e) in zip(paths[sid],paths[sid][1:]):
        u,v=xy(a,b)
        dx,dy=xy(c-a,e-b)
        t=max(0,min(1,((x-u)*dx+(y-v)*dy)/(f-d)**2))
        dist=math.hypot(x-u-t*dx,y-v-t*dy)
        if dist<best[0]: best=dist,d+t*(f-d)
    return best[1] if best[0]<=100 else None
def seconds(t):
    h,m,s=map(int,t.split(':'))
    return h*3600+m*60+s
trips={r['trip_id']:r for r in rows('trips') if r.get('shape_id') in paths and days[r['service_id']]}
stops=collections.defaultdict(list)
for s in rows('stop_times'):
    id_=s['trip_id']
    if id_ not in trips: continue
    stop=s['stop_id']
    a=s['arrival_time'] or s['departure_time']
    dep=s['departure_time'] or a
    d=project(trips[id_]['shape_id'],stop) if stop in local and a else None
    stops[id_].append((int(s['stop_sequence']),[seconds(a),seconds(dep),round(d,2)] if d is not None else None))
out=[]
used=set()
for key,items in stops.items():
    r=trips[key]
    line=r['shape_id']
    pairs=[p for _,p in sorted(items)]
    segments=[]
    for u,v in zip(pairs,pairs[1:]):
        # Never bridge a missing stop, a reversed path or an implausible jump.
        if not u or not v or not (u[0]<=u[1]<v[0]<=v[1]): continue
        if not 0 < v[2]-u[2] <= 36*(v[0]-u[1]): continue
        segments.append([*u,v[0],v[2],v[1]])
    if segments:
        out.append([routes[r['route_id']],line,r['service_id'],segments])
        used.add(line)
print('Islamabad timetable',len(out),'trips', sorted(set(t[0] for t in out)))
assert out
data=dict(end=end.isoformat(),days={k:sorted(v) for k,v in days.items()},trips=out,
          paths={k:paths[k] for k in used},bounds=b,sha=feed['sha256'])
with open(sys.argv[1],'w') as f: json.dump(data,f,separators=(',',':'))
