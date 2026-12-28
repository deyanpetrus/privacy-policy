"""Small GTFS fixtures for the Bavarian bus importer. No network or DB writes."""
import io
import unittest
import zipfile
from contextlib import redirect_stdout
from datetime import datetime, timedelta
from unittest.mock import patch
from zoneinfo import ZoneInfo

import next_rural_bus_h3_refresh as bus
from next_compact_slot_refresh import MAX_DB_BYTES
from next_fix07_health import check_capacity, check_timetable

SATURDAY = datetime(2026, 12, 26, 9, tzinfo=ZoneInfo("Europe/Berlin"))


def feed(*, served=1, cancel=False, city=40, route_type=3):
    """Sparse weekend, normal Monday and a Sunday evening city run."""
    archive = io.BytesIO()
    with zipfile.ZipFile(archive, "w") as z:
        z.writestr("stops.txt", "stop_id,stop_name,stop_lat,stop_lon\n" +
                   "".join(f"C{i},City,49.0134,12.1016\n" for i in range(40)) +
                   "".join(f"N{i},Rural,48.806,11.766\n" for i in range(3)))
        z.writestr("routes.txt", "route_id,route_type,route_short_name\nB,3,26\n"
                   f"M,{route_type},25\n")
        z.writestr("trips.txt", "trip_id,route_id,service_id\n"
                   "city,B,sat\nrural,B,sat\nlate,B,sun\nnormal,M,mon\n")
        z.writestr("calendar.txt",
                   "service_id,start_date,end_date,monday,tuesday,wednesday,thursday,friday,saturday,sunday\n"
                   "mon,20261228,20261228,1,0,0,0,0,0,0\n")
        z.writestr("calendar_dates.txt", "service_id,date,exception_type\n"
                   "sat,20261226,1\nsun,20261227,1\n" + ("mon,20261228,2\n" if cancel else ""))
        z.writestr("stop_times.txt", "trip_id,stop_id,departure_time\n" +
                   "".join(f"city,C{i},10:00:00\n" for i in range(city)) +
                   "".join(f"rural,N{i},12:00:00\n" for i in range(served)) +
                   "".join(f"normal,N{i},11:00:00\n" for i in range(3)) +
                   "late,C0,18:00:00\nlate,C0,21:00:00\n")
    return archive


class BusRefreshTest(unittest.TestCase):
    def test_sparse_service_is_verified_but_monday_is_not_imported(self):
        with redirect_stdout(io.StringIO()) as log:
            stops, rows, stats = bus.build(feed(), now=SATURDAY)
        self.assertIn("Verified 3 stops on 2026-12-28", log.getvalue())
        self.assertEqual(len(stops), 41)
        self.assertEqual(stats["events"], 42)
        self.assertEqual(stats["area_coverage_6km"][bus.NEUSTADT], 1)
        self.assertEqual({event["tripId"] for _, _, row in rows for event in row.obj},
                         {"city", "rural", "late"})
        self.assertEqual(datetime.fromisoformat(stats["expires_at"]), SATURDAY + timedelta(hours=35))

    def test_no_current_service_or_invalid_evidence_still_fails(self):
        for case in (dict(served=0), dict(cancel=True), dict(route_type=2)):
            with self.subTest(case=case), self.assertRaisesRegex(RuntimeError, "NO_CONFIRMED_NEUSTADT"):
                bus.build(feed(**case), now=SATURDAY)

    def test_normal_coverage_does_not_depend_on_future_service(self):
        _, _, stats = bus.build(feed(served=3, cancel=True), now=SATURDAY)
        self.assertEqual(stats["area_coverage_6km"][bus.NEUSTADT], 3)

    def test_city_coverage_is_still_required(self):
        with self.assertRaisesRegex(RuntimeError, "NO_CONFIRMED_REGENSBURG_LOCAL"):
            bus.build(feed(city=39), now=SATURDAY)

    def test_cap_fallback_shortens_expiry_and_never_raises_the_cap(self):
        with patch.object(bus, "MAX_EVENTS", 41):
            _, _, stats = bus.build(feed(), now=SATURDAY)
            self.assertEqual(stats["events"], 41)
            self.assertEqual(datetime.fromisoformat(stats["expires_at"]), SATURDAY + timedelta(hours=27))
        with patch.object(bus, "MAX_PAYLOAD_BYTES", 1), self.assertRaisesRegex(RuntimeError, "OVER_CAP"):
            bus.build(feed(), now=SATURDAY)

    def test_capacity_guard_uses_the_importer_limit_before_rounding(self):
        mib = 1024 * 1024
        cases = (
            (390 * mib - 1, True, False),
            (390 * mib, True, True),
            (round(390.97 * mib), True, True),
            (MAX_DB_BYTES - 1, True, True),
            (MAX_DB_BYTES, False, False),
            (MAX_DB_BYTES + 1, False, False),
        )
        for size, accepted, warning in cases:
            with self.subTest(size=size), redirect_stdout(io.StringIO()) as log:
                self.assertEqual(check_capacity(size), accepted)
                self.assertEqual("::warning::" in log.getvalue(), warning)
                self.assertEqual("::error::" in log.getvalue(), not accepted)

    def test_guard_does_not_silence_stale_or_empty_sources(self):
        with redirect_stdout(io.StringIO()) as log:
            for row in (None, ("a", None, None, 1, 1, None), ("a", None, None, 0, 0, 1),
                        ("a", None, None, 40, 100, -1)):
                self.assertFalse(check_timetable("bus", row))
            self.assertTrue(check_timetable("bus", ("a", None, None, 40, 100, 8)))
        self.assertEqual(log.getvalue().count("::error::"), 4)
        self.assertIn("Germany Rural Bus H3", log.getvalue())
        self.assertIn("::warning::", log.getvalue())


if __name__ == "__main__":
    unittest.main()
