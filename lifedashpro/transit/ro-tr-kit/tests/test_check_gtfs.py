import os,sys,tempfile,unittest,zipfile
from pathlib import Path
from datetime import date
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from check_gtfs import validate_zip, gtfs_seconds, verify_url
SOURCE={"maxExpandedMiB":5,"timezone":"Europe/Istanbul"}
def fixture(p,expiry="20270131",extra=None,overrides=None):
    data={
      "agency.txt":"agency_name,agency_url,agency_timezone\nSample,https://example.org,Europe/Istanbul\n",
      "stops.txt":"stop_id,stop_name,stop_lat,stop_lon\ns1,One,38.0,32.5\ns2,Two,38.01,32.51\n",
      "routes.txt":"route_id,route_type\nr,3\n",
      "trips.txt":"route_id,service_id,trip_id,shape_id\nr,s,t,sh\n",
      "stop_times.txt":"trip_id,stop_id,stop_sequence,arrival_time,departure_time\nt,s1,1,25:10:00,25:10:00\nt,s2,2,25:20:00,25:20:00\n",
      "calendar.txt":"service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\ns,1,1,1,1,1,1,1,20261101,"+expiry+"\n",
      "calendar_dates.txt":"service_id,date,exception_type\ns,20261225,2\n",
      "shapes.txt":"shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\nsh,38,32.5,1\nsh,38.01,32.51,2\n"
    }
    if overrides: data.update(overrides)
    with zipfile.ZipFile(p,"w",compression=zipfile.ZIP_DEFLATED) as z:
        for name,value in data.items(): z.writestr(name,value)
        if extra: z.writestr(extra,"invalid")
class Tests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(); self.p=Path(self.temp.name)/"test.zip"
    def tearDown(self): self.temp.cleanup()
    def test_calendar_exception_and_after_midnight(self):
        fixture(self.p)
        r=validate_zip(self.p,SOURCE,date(2026,12,24))
        self.assertEqual(r["days_with_service"],13)
        self.assertEqual(r["service_window"][1]["scheduled_trips"],0)
        self.assertEqual(r["max_gtfs_seconds"],25*3600+20*60)
        self.assertEqual(r["trips_without_shape"],0)
    def test_expired(self):
        fixture(self.p,expiry="20261201")
        with self.assertRaisesRegex(ValueError,"EXPIRED"): validate_zip(self.p,SOURCE,date(2026,12,24))
    def test_bad_path(self):
        fixture(self.p,extra="../escape.txt")
        with self.assertRaisesRegex(ValueError,"UNSAFE"): validate_zip(self.p,SOURCE,date(2026,12,24))
    def test_bad_reference(self):
        fixture(self.p,overrides={"stop_times.txt":"trip_id,stop_id,stop_sequence,arrival_time,departure_time\nt,nope,1,10:00:00,10:00:00\n"})
        with self.assertRaisesRegex(ValueError,"BAD_STOP_TIME_REFERENCE"): validate_zip(self.p,SOURCE,date(2026,12,24))
    def test_missing_shape(self):
        fixture(self.p,overrides={"shapes.txt":"shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\n"})
        r=validate_zip(self.p,SOURCE,date(2026,12,24))
        self.assertEqual(r["trips_without_shape"],1)
    def test_url_and_time(self):
        self.assertEqual(gtfs_seconds("27:01:02"),97262)
        with self.assertRaises(ValueError): gtfs_seconds("00:60:00")
        with self.assertRaises(ValueError): verify_url("https://good.org.evil.test/a",["good.org"])
        with self.assertRaises(ValueError): verify_url("http://good.org/a",["good.org"])
if __name__=="__main__": unittest.main()
