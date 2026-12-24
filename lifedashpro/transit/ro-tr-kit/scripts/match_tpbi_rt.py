#!/usr/bin/env python3
"""One request per TPBI realtime endpoint: are they fresh and do their trip/route/stop ids exist in the static package? Counts only."""
import argparse, collections, json, sys, tempfile, time, zipfile
from pathlib import Path
from google.transit import gtfs_realtime_pb2 as pb
from check_gtfs import ROOT, MIB, download, rows
ap = argparse.ArgumentParser(); ap.add_argument("zip", type=Path); ap.add_argument("--report", type=Path, default=Path("tpbi-rt-report.json")); a = ap.parse_args()
src = next(s for s in json.loads((ROOT / "sources.json").read_text())["sources"] if s["id"] == "ro-tpbi-bucharest")
with zipfile.ZipFile(a.zip) as z:
    m = {i.filename.split("/")[-1]: i for i in z.infolist()}
    trips = {r["trip_id"]: r["route_id"] for r in rows(z, m, "trips.txt")}; routes = {r["route_id"] for r in rows(z, m, "routes.txt")}; stops = {r["stop_id"] for r in rows(z, m, "stops.txt")}
out = {}
for kind, url in src["realtime"].items():
    r = out[kind] = {}
    try:
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "f.pb"; r["bytes"] = download(url, src["allowedHosts"], p, 12 * MIB); f = pb.FeedMessage(); f.ParseFromString(p.read_bytes())
        now = int(time.time()); c = collections.Counter(); r.update(age=now - f.header.timestamp, incrementality=f.header.incrementality, entities=len(f.entity)); ages = []
        for e in f.entity:
            for k in ("vehicle", "trip_update"):
                if not e.HasField(k): continue
                x = getattr(e, k); t = x.trip
                c["trip_id"] += bool(t.trip_id); c["trip_match"] += t.trip_id in trips; c["route_id"] += bool(t.route_id); c["route_match"] += t.route_id in routes
                c["start_date"] += bool(t.start_date); c["start_time"] += bool(t.start_time); c["rel_%d" % t.schedule_relationship] += 1; c["with_timestamp"] += bool(x.timestamp)
                if x.timestamp: ages.append(now - x.timestamp)
                if k == "vehicle": c["bearing"] += x.position.HasField("bearing"); c["label"] += bool(x.vehicle.label); c["speed"] += x.position.HasField("speed")
                else:
                    c["stu"] += len(x.stop_time_update); c["trip_delay"] += x.HasField("delay")
                    for u in x.stop_time_update:
                        c["stu_stop"] += bool(u.stop_id); c["stu_stop_match"] += u.stop_id in stops; c["stu_seq"] += u.HasField("stop_sequence"); c["stu_time"] += bool(u.arrival.time or u.departure.time)
                        c["stu_delay"] += u.arrival.HasField("delay") or u.departure.HasField("delay"); c["stu_rel_%d" % u.schedule_relationship] += 1
            if e.HasField("alert"): c["alerts"] += 1; c["alert_lang_" + (e.alert.header_text.translation[0].language if e.alert.header_text.translation else "-")] += 1; c["alert_entities"] += len(e.alert.informed_entity)
        ages.sort(); r["entity_age"] = [ages[int(len(ages) * q)] for q in (0, .5, .9)] if ages else None; r["counts"] = dict(c)
        if len(f.entity): r["sample_trip_ids"] = [getattr(e, k).trip.trip_id for e in list(f.entity)[:3] for k in ("vehicle", "trip_update") if e.HasField(k)]
    except Exception as e: r["error"] = type(e).__name__
print("TPBI_RT", json.dumps(out, ensure_ascii=False)); a.report.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n")
sys.exit(0 if all("error" not in r for r in out.values()) else 1)
