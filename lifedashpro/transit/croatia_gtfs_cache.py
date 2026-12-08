#!/usr/bin/env python3
"""Build a versioned, provider-scoped, scheduled-only GTFS cache, no DB writes."""
import argparse,csv,datetime as dt,hashlib,io,json,os,shutil,tempfile,zipfile
from collections import defaultdict,Counter
from pathlib import Path
from zoneinfo import ZoneInfo
START='20261213'; END='20271211'
PROVIDERS={
 'hzpp':{'name':'HŽ Putnički prijevoz d.o.o.','url':'https://www.hzpp.hr/GTFS_files.zip','terms':'https://www.hzpp.hr/api/v1/repository/download/a36968de-b7ba-4699-a76e-6a9f24d665ee','info':'https://www.hzpp.hr/vozni-red'},
 'zet':{'name':'Zagrebački električni tramvaj d.o.o.','url':'https://www.zet.hr/gtfs-scheduled/latest','terms':'https://www.zet.hr/odredbe/datoteke-u-gtfs-formatu/669','info':'https://www.zet.hr/gtfs2'}
}
LICENSE='https://narodne-novine.nn.hr/clanci/sluzbeni/2017_07_67_1577.html'
DAYS=('monday','tuesday','wednesday','thursday','friday','saturday','sunday')
def date(s):return dt.datetime.strptime(s,'%Y%m%d').date()
def ds(d):return d.strftime('%Y%m%d')
def seconds(s):
 h,m,sec=map(int,s.split(':'))
 if h<0 or h>72 or not 0<=m<60 or not 0<=sec<60:raise ValueError('bad time')
 return h*3600+m*60+sec
def rows(z,n,required=True):
 if n not in z.namelist():
  if required:raise ValueError('Missing '+n)
  return
 with io.TextIOWrapper(z.open(n),encoding='utf-8-sig',newline='') as f:
  yield from csv.DictReader(f)
def dump(p,v):
 p.parent.mkdir(parents=True,exist_ok=True)
 p.write_text(json.dumps(v,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
def bucket(v):
 # FNV-1a over UTF-8 bytes; mirrored in client.
 n=2166136261
 for b in v.encode():n=((n^b)*16777619)&0xffffffff
 return format(n%256,'02x')
def build(source,zip_path,out,asof=None):
 asof=asof or dt.datetime.now(ZoneInfo('Europe/Zagreb')).date()
 lower=date(START) if source=='hzpp' else max(date(START),asof-dt.timedelta(days=1))
 upper=date(END) if source=='hzpp' else asof+dt.timedelta(days=90)
 if lower>upper or (source=='hzpp' and asof>upper):raise ValueError('Requested timetable period expired')
 checkday=max(lower,asof)+dt.timedelta(days=7)
 filehash=hashlib.sha256(Path(zip_path).read_bytes()).hexdigest()
 with zipfile.ZipFile(zip_path) as z:
  if sum(i.file_size for i in z.infolist())>400*1024*1024:raise ValueError('Uncompressed source exceeds budget')
  cal={}
  for r in rows(z,'calendar.txt',False):
   st,en=max(date(r['start_date']),lower),min(date(r['end_date']),upper)
   if st<=en:cal[r['service_id']]=[ds(st),ds(en),sum((r[k]=='1')<<i for i,k in enumerate(DAYS)),[],[]]
  for r in rows(z,'calendar_dates.txt',False):
   d=date(r['date'])
   if lower<=d<=upper:
    a=cal.setdefault(r['service_id'],[ds(lower),ds(upper),0,[],[]])
    a[3 if r['exception_type']=='1' else 4].append(ds(d))
  def active(a,d):
   k=ds(d)
   return k not in a[4] and (k in a[3] or (a[0]<=k<=a[1] and a[2]&(1<<d.weekday())))
  cal={k:a for k,a in cal.items() if a[2] or a[3]}
  # Require genuine future operation, not a calendar boundary row from the old feed.
  if not cal or not any(active(a,checkday) for a in cal.values()):
   raise ValueError(f'{source}: no service seven days after {max(lower,asof)}; refusing old/stale feed')
  routes={r['route_id']:[r['route_short_name'] or r['route_long_name'],r['route_long_name'],int(r['route_type'])] for r in rows(z,'routes.txt')}
  stops={r['stop_id']:[r['stop_name'],float(r['stop_lat']),float(r['stop_lon'])] for r in rows(z,'stops.txt') if r['stop_lat'] and r['stop_lon'] and abs(float(r['stop_lat']))<=90 and abs(float(r['stop_lon']))<=180}
  trips={}
  for r in rows(z,'trips.txt'):
   if r['service_id'] in cal and r['route_id'] in routes:
    trips[r['trip_id']]=[r['route_id'],r['service_id'],r.get('trip_headsign',''),r.get('trip_short_name',''),r.get('shape_id',''),r.get('bikes_allowed',''),r.get('wheelchair_accessible','')]
  # Confirm actual trips on future date, not just unused calendar entries.
  if not any(active(cal[x[1]],checkday) for x in trips.values()):raise ValueError('No valid future trips')
  bystop=defaultdict(list); bytrip=defaultdict(list); stoproutes=defaultdict(set)
  for r in rows(z,'stop_times.txt'):
   tid,sid=r['trip_id'],r['stop_id']
   if tid not in trips or sid not in stops:continue
   try:a,b=seconds(r['arrival_time']),seconds(r['departure_time'])
   except (ValueError,TypeError):continue
   seq=int(r['stop_sequence']);pick=int(r.get('pickup_type') or 0);drop=int(r.get('drop_off_type') or 0)
   bytrip[tid].append([sid,a,b,seq,pick,drop])
   if pick!=1:
    tr=trips[tid];stoproutes[sid].add(tr[0])
    bystop[sid].append([b,tid,tr[0],tr[1],tr[2],tr[3],seq,pick])
  if not bystop:raise ValueError('No departures')
  root=Path(out);root.mkdir(parents=True,exist_ok=True)
  usedstops={s for t in bytrip.values() for s,*_ in t}
  validtrips=set(bytrip)
  activecal={trips[t][1] for t in validtrips}
  if not any(active(cal[k],checkday) for k in activecal):raise ValueError('No future trips with stop times')
  usedroutes={trips[t][0] for t in validtrips}
  dump(root/'stops.json',[[s,*stops[s],sorted(stoproutes[s])] for s in sorted(usedstops)])
  dump(root/'routes.json',{k:routes[k] for k in sorted(usedroutes)})
  dump(root/'calendar.json',{k:cal[k] for k in sorted(activecal)})
  buckets=defaultdict(dict)
  for s,a in bystop.items():buckets[bucket(s)][s]=sorted(a)
  for k,a in buckets.items():dump(root/'departures'/f'{k}.json',a)
  buckets=defaultdict(dict)
  for t,a in bytrip.items():buckets[bucket(t)][t]=[trips[t],sorted(a,key=lambda x:x[3])]
  for k,a in buckets.items():dump(root/'trips'/f'{k}.json',a)
  shapeids={trips[t][4] for t in validtrips if trips[t][4]}; shapes=defaultdict(list)
  for r in rows(z,'shapes.txt',False):
   s=r['shape_id']
   if s in shapeids:shapes[s].append([int(r['shape_pt_sequence']),float(r['shape_pt_lat']),float(r['shape_pt_lon'])])
  buckets=defaultdict(dict)
  for s,a in shapes.items():buckets[bucket(s)][s]=[[x[1],x[2]] for x in sorted(a)]
  for k,a in buckets.items():dump(root/'shapes'/f'{k}.json',a)
  meta={**PROVIDERS[source],'license':'Open Licence – Republic of Croatia (NN 67/17, Annex I)','licenseUrl':LICENSE,'providerId':'hr-'+source,'timezone':'Europe/Zagreb','quality':'SCHEDULED','realtime':False,'modified':True,'transformation':'Date-restricted and indexed GTFS; no realtime inference.','independentService':True,'disclaimer':'LifeDashPro is not an official service of the named operator. Check the operator for official transport information.','updateInterval':'daily','retrievedAt':dt.datetime.now(dt.timezone.utc).isoformat(),'sourceSha256':filehash,'dataVersion':filehash[:20]+'-'+ds(lower),'validFrom':min(cal[k][0] for k in activecal),'validTo':max(cal[k][1] for k in activecal),'stops':len(usedstops),'routes':len(usedroutes),'trips':len(validtrips),'departures':sum(map(len,bystop.values())),'shapes':len(shapes),'routeTypes':dict(Counter(routes[r][2] for r in usedroutes)),'schemaVersion':1}
  dump(root/'manifest.json',meta)
  return meta
def main():
 p=argparse.ArgumentParser();p.add_argument('source',choices=PROVIDERS);p.add_argument('zip');p.add_argument('output');p.add_argument('--as-of');a=p.parse_args()
 out=Path(a.output);out.parent.mkdir(parents=True,exist_ok=True)
 with tempfile.TemporaryDirectory(dir=out.parent) as temp:
  result=build(a.source,a.zip,Path(temp)/'data',date(a.as_of) if a.as_of else None)
  if out.exists():raise ValueError('Output exists; use a fresh destination')
  shutil.move(str(Path(temp)/'data'),out)
 print(json.dumps(result,ensure_ascii=False))
if __name__=='__main__':main()
