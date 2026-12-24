"""Disposable local PostgreSQL only (database ldp_gtfs_scratch). Skipped when SCRATCH_DB_URL is not set."""
import os, sys, tempfile, unittest, zipfile
from datetime import date
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]; sys.path.insert(0, str(ROOT / "scripts"))
import import_ro_tr as M
URL = os.environ.get("SCRATCH_DB_URL", "")
DAY = date(2026, 12, 24)  # Thursday

def feed(folder, name, stops=("S1", "S2", "S3"), extra="", exceptions=""):
    p = Path(folder) / name
    files = {
        "agency.txt": "agency_id,agency_name,agency_url,agency_timezone\na,A,https://a.example,Europe/Istanbul\n",
        "stops.txt": "stop_id,stop_name,stop_lat,stop_lon\n" + "".join(f"{s},Durak {s},{38.4 + i / 100},{27.1 + i / 100}\n" for i, s in enumerate(stops)),
        "routes.txt": "route_id,route_short_name,route_long_name,route_type\nR,T1,Line one,0\nN,N9,Night,3\nF,F,Freq,1\n",
        "trips.txt": "route_id,service_id,trip_id,trip_headsign,shape_id\nR,D,t1,Center,sh\nN,D,night,,\nF,D,tpl,Freq,sh\n" + extra,
        "calendar.txt": "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nD,1,1,1,1,1,1,1,20261201,20270110\n",
        "calendar_dates.txt": "service_id,date,exception_type\n" + exceptions,
        "stop_times.txt": "trip_id,arrival_time,departure_time,stop_id,stop_sequence\n"
            "t1,08:00:00,08:00:00,S1,10\nt1,,,S2,20\nt1,08:10:00,08:10:00,S3,30\n"
            "night,23:50:00,23:50:00,S1,1\nnight,24:20:00,24:20:00,S2,2\nnight,24:40:00,24:40:00,S3,3\n"
            "tpl,00:00:00,00:00:00,S1,1\ntpl,00:05:00,00:05:00,S3,2\n",
        "frequencies.txt": "trip_id,start_time,end_time,headway_secs,exact_times\ntpl,06:00:00,07:00:00,1200,0\n",
        "shapes.txt": "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\nsh,38.4,27.1,1\nsh,38.405,27.105,2\nsh,38.42,27.12,3\n",
    }
    with zipfile.ZipFile(p, "w") as z:
        for k, v in files.items(): z.writestr(k, v)
    return p
SRC = {s: {"id": s, "country": "TR", "timezone": "Europe/Istanbul", "licenseUrl": "https://x", "terms": "t", "attribution": "A"} for s in M.FEEDS}

class Plan(unittest.TestCase):
    def test_plan(self):
        with tempfile.TemporaryDirectory() as d:
            p = M.plan(SRC["tr-konya"], feed(d, "a.zip", exceptions="D,20261225,2\n"), DAY)
        off = {t[1]: t[2] for t in p["timings"]}; t = {x[1]: x for x in p["trips"]}; srv = {x[1]: x[2] for x in p["services"]}
        self.assertEqual((t["t1"][5], off[t["t1"][3]]), (28800, [0, 300, 600]))                      # empty time interpolated
        self.assertEqual((t["night"][5], off[t["night"][3]][-1]), (85800, 3000))                      # after midnight, no modulo
        self.assertNotIn(date(2026, 12, 25), srv[t["t1"][4]]); self.assertIn(DAY, srv[t["t1"][4]])  # calendar exception
        self.assertEqual([(x[5], x[6]) for x in p["trips"] if x[1].startswith("tpl")], [(21600, True), (22800, True), (24000, True)])
        self.assertNotIn("tpl", t)                                                                    # headway, not the template
        self.assertEqual(M.encode([(38.5, -120.2), (40.7, -120.95), (43.252, -126.453)]), "_p~iF~ps|U_ulLnnqC_mqNvxq`@")

@unittest.skipUnless(URL, "no scratch database")
class Database(unittest.TestCase):
    def setUp(self):
        import psycopg
        self.assertFalse(M.verify_db(URL))
        self.db = psycopg.connect(URL, autocommit=True)
        self.db.execute("drop schema if exists transit_next cascade"); self.db.execute((ROOT / "tests/scratch_schema.sql").read_text()); self.db.execute((ROOT / "sql/001_ro_tr_trip_tables.sql").read_text())
        self.db.execute("""insert into transit_next.balkan_feed_meta_v1(feed_id,country_code,display_name,active,published,valid_until,stops) values('rs:beograd','RS','x',true,true,'2099-01-01',1);
          insert into transit_next.balkan_stops_v1 values('rs:beograd','S1','x',44,20,'bus','{}',null); insert into transit_next.balkan_departures_v1 values('rs:beograd','S1','2026-12-24','[]')""")
    def tearDown(self): self.db.close()
    def mark(self, f):
        return tuple(self.db.execute(f"select md5(coalesce(string_agg(t::text,'|' order by t::text),'')) from transit_next.{t} t where feed_id=%s", (f,)).fetchone()[0]
                     for t in ("balkan_feed_meta_v1", "balkan_stops_v1", "balkan_departures_v1", "gtfs_trips_v1", "gtfs_variants_v1", "gtfs_timings_v1", "gtfs_services_v1", "gtfs_shapes_v1"))
    def test_scoped_replace_and_rollback(self):
        with tempfile.TemporaryDirectory() as d:
            today = self.db.execute("select current_date").fetchone()[0]
            if not date(2026, 12, 2) <= today <= date(2027, 1, 1): self.skipTest("fixture calendar")
            a, b = M.plan(SRC["tr-konya"], feed(d, "a.zip"), today), M.plan(SRC["tr-izmir-tram"], feed(d, "b.zip"), today)
            M.save(a, self.db); M.save(b, self.db)
            other, own = (self.mark("rs:beograd"), self.mark("tr:izmir-tram")), self.mark("tr:konya")
            a2 = M.plan(SRC["tr-konya"], feed(d, "a2.zip", stops=("S1", "S2", "S3"), extra="R,D,t2,Back,\n"), today)
            with self.assertRaises(RuntimeError): M.save(a2, self.db, fail=True)
            self.assertEqual(self.mark("tr:konya"), own)
            small = {**a, "stops": a["stops"][:1], "sha": "other"}
            with self.assertRaisesRegex(RuntimeError, "COVERAGE_DROP"): M.save(small, self.db)
            M.save(a2, self.db)
            self.assertEqual((self.mark("rs:beograd"), self.mark("tr:izmir-tram")), other)
            self.assertEqual(M.save(a2, self.db), "unchanged")
        q = lambda stop, now, window=3600, day=today: [(r[0], r[2], r[7]) for r in self.db.execute("select * from public.transit_next_gtfs_board_v1('tr:konya',%s,%s,%s,%s)", (stop, day, now, window)).fetchall()]
        self.assertEqual(q("S2", 28800), [("t1", 29100, False)])
        self.assertEqual(q("S3", 28800), [])                       # the last stop is not a departure
        self.assertEqual(q("S2", 600), [("night", 87600, False)])  # 24:20 of the previous service day
        self.assertEqual(q("S1", 21600), [("tpl@21600", 21600, True), ("tpl@22800", 22800, True), ("tpl@24000", 24000, True)])
        trip = self.db.execute("select public.transit_next_gtfs_trip_v1('tr:konya','t1')").fetchone()[0]
        self.assertEqual([(s["id"], s["seq"], s["secs"]) for s in trip["stops"]], [("S1", 10, 28800), ("S2", 20, 29100), ("S3", 30, 29400)])
        self.assertTrue(trip["path"])
        self.assertFalse(self.db.execute("select has_function_privilege('anon','public.transit_next_gtfs_trip_v1(text,text)','execute')").fetchone()[0])
if __name__ == "__main__": unittest.main()
