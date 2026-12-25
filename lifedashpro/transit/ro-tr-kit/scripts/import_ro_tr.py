#!/usr/bin/env python3
"""RO/TR feeds -> dedicated NEXT Transit project. Feed-scoped, transactional, never touches another feed.

Stops and feed status go to the existing transit_next.balkan_*_v1 contract; trips and shapes to gtfs_*_v1 (001 SQL).
--dry-run downloads, validates and plans only. Without it the target must be the dedicated project (or a local scratch DB).
"""
from __future__ import annotations
import argparse, csv, json, os, sys, tempfile, zipfile
from collections import defaultdict
from datetime import datetime, timedelta
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo
sys.path.insert(0, str(Path(__file__).resolve().parent))
from check_gtfs import ROOT, MIB, DAYS, download, resolve_url, validate_zip, sha256_file, gtfs_date, gtfs_seconds, rows

PROJECT = "gnqtngtuzbxohgwgvmpb"
# source id -> feed id of the existing contract, display name, mode when route_type is unknown
FEEDS = {
    "ro-tpbi-bucharest": ("ro:bucharest", "București–Ilfov (TPBI)", "bus"),
    "tr-konya": ("tr:konya", "Konya", "bus"),
    "tr-izmir-metro": ("tr:izmir-metro", "İzmir Metro", "metro"),
    "tr-izmir-tram": ("tr:izmir-tram", "İzmir Tram", "tram"),
}
WINDOW = 14               # service days, today included
RENEW_BELOW = 8           # an unchanged package is imported again only when fewer service days than this remain
MAX_DB_MIB = 455          # FIX94: one common limit for all importers (free plan: 500 MB)
MIN_KEEP = 0.6            # a new package with less than 60 % of the previous stops is refused
TABLES = ("gtfs_trips_v1", "gtfs_variants_v1", "gtfs_timings_v1", "gtfs_services_v1", "gtfs_shapes_v1", "balkan_stops_v1")

def mode_of(raw, hint):
    try: c = int(raw)
    except (TypeError, ValueError): return hint
    if c in (0, 5) or 900 <= c < 1000: return "tram"
    if c == 1 or 400 <= c < 500: return "metro"
    if c == 2 or 100 <= c < 200: return "train"
    if c in (3, 11) or 200 <= c < 300 or 700 <= c < 900: return "bus"
    if c == 4 or 1000 <= c < 1100 or c == 1200: return "ferry"
    return "other" if c in (6, 7, 12) or c >= 1100 else hint

def encode(points):
    out = []; last = [0, 0]
    for p in points:
        for k in (0, 1):
            v = round(p[k] * 1e5); d = v - last[k]; last[k] = v
            d = ~(d << 1) if d < 0 else d << 1
            while d >= 32: out.append(chr((32 | (d & 31)) + 63)); d >>= 5
            out.append(chr(d + 63))
    return "".join(out)

def thin(points, tolerance_m=4.0):
    """Douglas-Peucker: the line stays within 4 m of the published one."""
    if len(points) < 3: return points
    from math import cos, radians, hypot
    k = 111320 * cos(radians(points[0][0])); xy = [(p[1] * k, p[0] * 111320) for p in points]
    keep = {0, len(points) - 1}; stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop(); ax, ay = xy[a]; dx, dy = xy[b][0] - ax, xy[b][1] - ay; n = hypot(dx, dy); best, at = tolerance_m, None
        for i in range(a + 1, b):
            px, py = xy[i][0] - ax, xy[i][1] - ay
            if n == 0: d = hypot(px, py)
            else:
                t = max(0, min(1, (px * dx + py * dy) / (n * n))); d = hypot(px - t * dx, py - t * dy)
            if d > best: best, at = d, i
        if at is not None: keep.add(at); stack += [(a, at), (at, b)]
    return [points[i] for i in sorted(keep)]

def times_of(calls):
    """Seconds per stop; stops without a time are placed evenly between the timed neighbours (GTFS allows empty times)."""
    t = [c[1] for c in calls]
    if t[0] is None or t[-1] is None: raise ValueError("TRIP_ENDS_WITHOUT_TIME")
    i = 0
    while i < len(t):
        if t[i] is None:
            j = i
            while t[j] is None: j += 1
            a, b = t[i - 1], t[j]
            for n in range(i, j): t[n] = a + (b - a) * (n - i + 1) // (j - i + 1)
            i = j
        i += 1
    if any(b < a for a, b in zip(t, t[1:])): raise ValueError("TIMES_GO_BACK")
    return t

def plan(source, path, today=None):
    feed_id, name, hint = FEEDS[source["id"]]
    tz = ZoneInfo(source["timezone"]); today = today or datetime.now(tz).date()
    # Yesterday's service is included: trips after midnight (24:xx, 25:xx) still run today.
    days = [today + timedelta(days=i) for i in range(-1, WINDOW)]
    with zipfile.ZipFile(path) as z:
        members = {PurePosixPath(i.filename).name: i for i in z.infolist() if not i.is_dir()}
        read = lambda n: rows(z, members, n)
        active = defaultdict(set); until = None
        for r in read("calendar.txt"):
            a, b = gtfs_date(r["start_date"]), gtfs_date(r["end_date"]); until = max(until or b, b)
            for d in days:
                if a <= d <= b and r[DAYS[d.weekday()]] == "1": active[r["service_id"]].add(d)
        for r in read("calendar_dates.txt"):
            d = gtfs_date(r["date"])
            if r["exception_type"] == "1": until = max(until or d, d)
            if d in days: (active[r["service_id"]].add if r["exception_type"] == "1" else active[r["service_id"]].discard)(d)
        routes = {}
        for r in read("routes.txt"):
            label = (r.get("route_short_name") or r.get("route_long_name") or r["route_id"]).strip()[:80]
            routes[r["route_id"]] = (label, mode_of(r["route_type"], hint), (r.get("route_long_name") or "").strip()[:200], int(r["route_type"]))
        stops = {}
        for r in read("stops.txt"):
            if (r.get("location_type") or "0") != "0" or not r["stop_lat"]: continue
            stops[r["stop_id"]] = ((r["stop_name"] or r["stop_id"]).strip()[:180], float(r["stop_lat"]), float(r["stop_lon"]), (r.get("platform_code") or "").strip()[:40] or None)
        trips = {}
        for r in read("trips.txt"):
            if active.get(r["service_id"]): trips[r["trip_id"]] = (r["route_id"], r["service_id"], (r.get("trip_headsign") or "").strip()[:140], r.get("shape_id") or None)
        calls = defaultdict(list); no_board = set()
        for r in read("stop_times.txt"):
            t = r["trip_id"]
            if t not in trips or r["stop_id"] not in stops: continue
            calls[t].append((int(r["stop_sequence"]), gtfs_seconds(r["departure_time"] or r["arrival_time"]), r["stop_id"]))
            if r.get("pickup_type") == "1": no_board.add((t, int(r["stop_sequence"])))
        freq = defaultdict(list)
        for r in read("frequencies.txt"):
            if r["trip_id"] in trips: freq[r["trip_id"]].append((gtfs_seconds(r["start_time"]), gtfs_seconds(r["end_time"]), int(r["headway_secs"]), r.get("exact_times") == "1"))
        services, variants, timings, out_trips = {}, {}, {}, []
        lines_at, modes_at = defaultdict(set), defaultdict(set)
        used_shapes, estimated, skipped, per_day = set(), 0, 0, defaultdict(int)
        for tid, (rid, sid, head, shape) in trips.items():
            c = sorted(calls.get(tid, []))
            if len(c) < 2: skipped += 1; continue
            secs = times_of(c); line, mode, _, _ = routes[rid]; start = secs[0]
            if secs[-1] >= 172800: raise ValueError("TRIP_TIME_OUT_OF_RANGE")
            head = head or stops[c[-1][2]][0][:140]
            closed = tuple(x[0] for x in c if (tid, x[0]) in no_board)
            variant = variants.setdefault((rid, line, mode, head, shape, tuple(x[2] for x in c), tuple(x[0] for x in c), closed), len(variants) + 1)
            timing = timings.setdefault(tuple(t - start for t in secs), len(timings) + 1)
            service = services.setdefault(tuple(sorted(active[sid])), len(services) + 1)
            # A frequency trip is only a template: its real runs come from the headway, marked as estimated unless exact_times=1.
            runs = [(f"{tid}@{t}", t, not exact) for a, b, h, exact in freq[tid] for t in range(a, b, h)] if tid in freq else [(tid, start, False)]
            for run, first, est in runs:
                if len(run) > 100: raise ValueError("TRIP_ID_TOO_LONG")
                out_trips.append((feed_id, run, variant, timing, service, first, est)); estimated += est
            for d in active[sid]: per_day[d] += len(runs)
            for _, _, stop in c: lines_at[stop].add(line); modes_at[stop].add(mode)
            if shape: used_shapes.add(shape)
        raw = defaultdict(list)
        for r in read("shapes.txt"):
            if r["shape_id"] in used_shapes: raw[r["shape_id"]].append((int(r["shape_pt_sequence"]), float(r["shape_pt_lat"]), float(r["shape_pt_lon"])))
    shapes = [(feed_id, s, encode(thin([(p[1], p[2]) for p in sorted(pts)]))) for s, pts in raw.items() if len(pts) > 1]
    have = {s[1] for s in shapes}
    order = ["metro", "train", "tram", "bus", "ferry", "other"]
    out_stops = [(feed_id, s, *stops[s][:3], min(modes_at[s], key=order.index), sorted(lines_at[s])[:80], stops[s][3]) for s in lines_at]
    if not out_trips or not per_day.get(today, 0) + per_day.get(days[2], 0): raise ValueError("NO_ACTIVE_SERVICE")
    last = min(until, days[-1])
    if last < today: raise ValueError("EXPIRED")
    return {"feed_id": feed_id, "name": name, "hint": hint, "source": source, "stops": out_stops, "trips": out_trips, "shapes": shapes,
            "variants": [(feed_id, n, *k[:4], k[4] if k[4] in have else None, list(k[5]), list(k[6]), list(k[7])) for k, n in variants.items()],
            "timings": [(feed_id, n, list(k)) for k, n in timings.items()], "services": [(feed_id, n, list(k)) for k, n in services.items()],
            "routes": [(feed_id, r, v[0], v[2], v[3], feed_id) for r, v in routes.items()], "valid_from": today, "valid_until": last, "sha": sha256_file(path),
            "report": {"feed_id": feed_id, "stops": len(out_stops), "trips": len(out_trips), "variants": len(variants), "timings": len(timings), "services": len(services),
                       "shapes": len(shapes), "estimated_trips": estimated, "skipped_trips": skipped, "trips_per_day": {str(d): per_day.get(d, 0) for d in days[1:]},
                       "window": [str(today), str(last)], "calendar_until": str(until)}}

def verify_db(url):
    p = urlsplit(url); host, user = p.hostname or "", p.username or ""
    if host in ("127.0.0.1", "localhost") and p.path == "/ldp_gtfs_scratch": return False
    ok = (host == f"db.{PROJECT}.supabase.co" and user == "postgres") or (host.endswith(".pooler.supabase.com") and user == f"postgres.{PROJECT}")
    if p.scheme not in ("postgres", "postgresql") or not ok or not p.password: raise RuntimeError("SAFE_STOP_WRONG_DB_TARGET")
    return True

def save(p, conn, fail=False, force=False):
    f, src = p["feed_id"], p["source"]
    with conn.transaction(), conn.cursor() as cur:
        size = lambda: cur.execute("select pg_database_size(current_database())").fetchone()[0] / MIB
        cur.execute("set local lock_timeout='60s'"); cur.execute("set local statement_timeout='10min'")
        cur.execute("select pg_advisory_xact_lock(20261119,4701)")  # the same lock as the Balkan importer: one writer at a time
        old = cur.execute("select stops,source_hash,valid_until from transit_next.balkan_feed_meta_v1 where feed_id=%s and active and valid_until>=current_date", (f,)).fetchone()
        if old and not force and old[1] == p["sha"] and (old[2] >= p["valid_until"] or (old[2] - p["valid_from"]).days >= RENEW_BELOW): return "unchanged"
        if size() > MAX_DB_MIB: raise RuntimeError("FREE_TIER_QUOTA_GUARD")
        if old and old[0] and len(p["stops"]) < MIN_KEEP * old[0]: raise RuntimeError("COVERAGE_DROP")
        cur.execute("""insert into transit_next.balkan_feed_meta_v1(feed_id,country_code,display_name,source_url,license_note,attribution,mode_hint,active,published)
          values(%s,%s,%s,%s,%s,%s,%s,false,false) on conflict(feed_id) do update set display_name=excluded.display_name,source_url=excluded.source_url,
          license_note=excluded.license_note,attribution=excluded.attribution,mode_hint=excluded.mode_hint""",
          (f, src["country"], p["name"], src.get("resourceUrl") or src["licenseUrl"], (src["terms"] + " Adapted: rolling subset of service days.")[:400], src["attribution"], p["hint"]))
        for t in TABLES:
            cur.execute(f"delete from transit_next.{t} where feed_id=%s", (f,))
        def put(table, cols, data):
            with cur.copy(f"copy transit_next.{table}({cols}) from stdin") as cp:
                for r in data: cp.write_row(r)
        put("balkan_stops_v1", "feed_id,stop_id,name,lat,lon,mode,lines,platform", p["stops"])
        put("gtfs_shapes_v1", "feed_id,shape_id,path", p["shapes"])
        put("gtfs_services_v1", "feed_id,service_no,dates", p["services"])
        put("gtfs_variants_v1", "feed_id,variant_no,route_id,line,mode,direction,shape_id,stop_ids,seqs,no_board", p["variants"])
        put("gtfs_timings_v1", "feed_id,timing_no,offsets", p["timings"])
        put("gtfs_trips_v1", "feed_id,trip_id,variant_no,timing_no,service_no,start_secs,estimated", p["trips"])
        cur.execute("delete from transit_next.rt_route_names_v1 where rt_feed_id=%s", (f,))
        cur.executemany("insert into transit_next.rt_route_names_v1(rt_feed_id,route_id,short_name,long_name,route_type,static_feed_id) values(%s,%s,%s,%s,%s,%s)", p["routes"])
        cur.execute("""update transit_next.balkan_feed_meta_v1 set active=true,published=true,loaded_at=now(),valid_from=%s,valid_until=%s,stops=%s,departures=%s,source_hash=%s
          where feed_id=%s""", (p["valid_from"], p["valid_until"], len(p["stops"]), len(p["trips"]), p["sha"], f))
        if fail: raise RuntimeError("EXPECTED_TEST_ROLLBACK")
        if size() > MAX_DB_MIB: raise RuntimeError("POSTIMPORT_FREE_TIER_QUOTA_GUARD")
        return round(size(), 1)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", action="append"); ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--confirm-project-ref", default=""); ap.add_argument("--report", type=Path, default=Path("ro-tr-import-report.json"))
    ap.add_argument("--keep-zip", type=Path, help="private folder with already downloaded packages, never published")
    a = ap.parse_args()
    sources = [s for s in json.loads((ROOT / "sources.json").read_text())["sources"] if not a.source or s["id"] in a.source]
    if not sources: ap.error("unknown source")
    url = os.environ.get("LDP_DEDICATED_TRANSIT_DB_URL", "")
    if not a.dry_run:
        if verify_db(url) and a.confirm_project_ref != PROJECT: raise RuntimeError("SAFE_STOP_UNEXPECTED_PROJECT")
        import psycopg
    out = []
    for s in sources:
        rep = {"source": s["id"], "ok": False}
        try:
            with tempfile.TemporaryDirectory() as d:
                z = Path(d) / "feed.zip"
                if a.keep_zip and (a.keep_zip / (s["id"] + ".zip")).exists(): z = a.keep_zip / (s["id"] + ".zip")
                else:
                    u, rep["origin"] = resolve_url(s, Path(d)); download(u, s["allowedHosts"], z, s["maxZipMiB"] * MIB)
                    if a.keep_zip: a.keep_zip.mkdir(parents=True, exist_ok=True); (a.keep_zip / (s["id"] + ".zip")).write_bytes(z.read_bytes())
                validate_zip(z, s, datetime.now(ZoneInfo(s["timezone"])).date())
                p = plan(s, z); rep.update(p["report"], sha256=p["sha"])
            if not a.dry_run:
                with psycopg.connect(url, connect_timeout=20, autocommit=True) as conn: rep["db_mib_after"] = save(p, conn)
            rep["ok"] = True
        except Exception as e: rep["error"] = (str(e) if isinstance(e, (ValueError, RuntimeError)) else type(e).__name__)[:160]
        out.append(rep); print("RO_TR_FEED", json.dumps(rep, ensure_ascii=False), flush=True)
    a.report.write_text(json.dumps({"checked_at": datetime.now(ZoneInfo("UTC")).isoformat(), "writes": not a.dry_run, "feeds": out}, ensure_ascii=False, indent=2) + "\n")
    return 0 if all(r["ok"] for r in out) else 1
if __name__ == "__main__":
    csv.field_size_limit(10 * MIB); sys.exit(main())
