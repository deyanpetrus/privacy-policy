import datetime as dt, json, tempfile, unittest, zipfile
from pathlib import Path
from croatia_gtfs_cache import build,bucket
class CacheTest(unittest.TestCase):
 def sample(self,p,cal):
  with zipfile.ZipFile(p,'w') as z:
   z.writestr('calendar.txt','service_id,start_date,end_date,monday,tuesday,wednesday,thursday,friday,saturday,sunday\n'+cal)
   z.writestr('routes.txt','route_id,route_short_name,route_long_name,route_type\nr,EC 114,Mimara,2\n')
   z.writestr('stops.txt','stop_id,stop_name,stop_lat,stop_lon\na,Zagreb,45.8,15.9\nb,Villach,46.6,13.8\n')
   z.writestr('trips.txt','route_id,service_id,trip_id,trip_headsign,trip_short_name,shape_id,bikes_allowed,wheelchair_accessible\nr,s,t,Villach,114,,1,\n')
   z.writestr('stop_times.txt','trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type\nt,23:50:00,23:50:00,a,1,0,1\nt,25:10:00,25:10:00,b,2,1,0\n')
 def test_old_rail_rejected(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d)/'data.zip'; self.sample(p,'s,20251214,20261213,1,1,1,1,1,1,1\n')
   with self.assertRaises(ValueError):build('hzpp',p,Path(d)/'out',dt.date(2026,12,8))
 def test_zero_calendar_rejected(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d)/'data.zip';self.sample(p,'s,20261201,20301231,0,0,0,0,0,0,0\n')
   with self.assertRaises(ValueError):build('zet',p,Path(d)/'out',dt.date(2026,12,8))
 def test_zet_date_cutoff(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d)/'data.zip';self.sample(p,'s,20261201,20271231,1,1,1,1,1,1,1\n')
   m=build('zet',p,Path(d)/'out',dt.date(2026,12,8))
   self.assertEqual(m['validFrom'],'20261213');self.assertFalse(m['realtime'])
 def test_valid_new_rail(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d)/'data.zip';self.sample(p,'s,20251214,20271231,1,1,1,1,1,1,1\n')
   out=Path(d)/'out';m=build('hzpp',p,out,dt.date(2026,12,8))
   self.assertEqual(m['validFrom'],'20261213');self.assertEqual(m['validTo'],'20271211')
   self.assertFalse(m['realtime']);self.assertEqual(m['departures'],1)
   dep=json.loads((out/'departures'/f'{bucket("a")}.json').read_text())
   self.assertEqual(dep['a'][0][0],23*3600+50*60)
   path=json.loads((out/'trips'/f'{bucket("t")}.json').read_text())
   self.assertEqual(path['t'][1][-1][2],25*3600+10*60)
if __name__=='__main__':unittest.main()
