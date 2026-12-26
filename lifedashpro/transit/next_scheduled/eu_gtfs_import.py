#!/usr/bin/env python3
"""LifeDashPro NEXT - European rail (+ selected bus) GTFS -> "LifeDashPro Transit" Supabase project.

LDP_NEXT_FIX45. Writes the compact per-stop/per-day departure boards that the app already reads for the
Balkan feeds (transit_next.balkan_feed_meta_v1 / balkan_stops_v1 / balkan_departures_v1), so no new app build
is needed. Feed ids are "<country>:<name>" (e.g. de:rail-rv) and never touch the existing bg:/ba:/mk: feeds.

- Only feeds in FEEDS with license_ok=True are imported (each license checked by hand before enabling).
- mode="rail" keeps only train routes (GTFS route_type 2 and 100-117), which keeps the size small.
- Window: --days (default 3) starting today; run every 2nd day.
- Size guard: a feed is skipped if the database would grow above --max-db-mb (default 450).
- The database URL is read ONLY from the environment variable LDP_TRANSIT_PROJECT_DB_URL and never printed.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import html
import io
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
import zipfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

try:
    import psycopg
except Exception:
    print('Missing dependency: python -m pip install "psycopg[binary]"', file=sys.stderr)
    raise

# id, country, display name, download URLs (first that works), attribution, license note, mode filter
FEEDS = [
    {"id": "de:rail-fv", "cc": "DE", "name": "Germany long-distance rail (DB Fernverkehr)",
     "urls": ["https://download.gtfs.de/germany/fv_free/latest.zip"],
     "attribution": "GTFS.de / DELFI e.V.", "license": "CC BY 4.0", "mode": "rail", "license_ok": True},
    {"id": "de:rail-rv", "cc": "DE", "name": "Germany regional rail",
     "urls": ["https://download.gtfs.de/germany/rv_free/latest.zip"],
     "attribution": "GTFS.de / DELFI e.V.", "license": "CC BY 4.0", "mode": "rail", "license_ok": True},
    # Switzerland: opentransportdata.swiss (free use incl. commercial, attribution required). The yearly dataset
    # changes with the December timetable, so the next year's permalink is tried first.
    {"id": "ch:rail", "cc": "CH", "name": "Switzerland rail (SBB and others)",
     # FIX45b: the download link changes with every upload, so the newest ZIP is looked up in the CKAN catalogue.
     "ckan": ["https://data.opentransportdata.swiss/api/3/action/package_show?id=timetable-2027-gtfs2020",
              "https://data.opentransportdata.swiss/api/3/action/package_show?id=timetable-2026-gtfs2020"],
     "pages": ["https://data.opentransportdata.swiss/en/dataset/timetable-2027-gtfs2020",
               "https://data.opentransportdata.swiss/en/dataset/timetable-2026-gtfs2020"],
     "urls": [],
     "attribution": "opentransportdata.swiss", "license": "opendata.swiss terms BY (source must be named)", "mode": "rail",
     "license_ok": True},
    # --- licenses confirmed by the owner on 2026-12-10 (PL, RO, HR, RS rail; JSP Skopje buses) ---
    {"id": "pl:rail", "cc": "PL", "name": "Poland rail", "urls": ["https://files.mobilitydatabase.org/mdb-3191/latest.zip"],
     "attribution": "Polish trains (mkuran.pl) / PKP", "license": "allowed - confirmed by owner 2026-12-10", "mode": "rail", "license_ok": True},
    {"id": "ro:rail", "cc": "RO", "name": "Romania rail", "urls": ["https://files.mobilitydatabase.org/mdb-3236/latest.zip"],
     "attribution": "Informatică Feroviară", "license": "allowed - confirmed by owner 2026-12-10", "mode": "rail", "license_ok": True},
    {"id": "hr:rail", "cc": "HR", "name": "Croatia rail (HŽPP)", "urls": ["https://files.mobilitydatabase.org/mdb-3043/latest.zip"],
     "attribution": "HŽ Putnički prijevoz", "license": "allowed - confirmed by owner 2026-12-10", "mode": "rail", "license_ok": True},
    {"id": "rs:rail", "cc": "RS", "name": "Serbia rail (Srbijavoz)", "urls": ["https://files.mobilitydatabase.org/mdb-2927/latest.zip"],
     "attribution": "Srbijavoz", "license": "allowed - confirmed by owner 2026-12-10", "mode": "rail", "license_ok": True},
    # --- FIX45c (2026-12-10): open licenses checked ---
    {"id": "gr:athens-rail", "cc": "GR", "name": "Athens metro, tram and suburban rail (OASA)",
     "urls": ["https://files.mobilitydatabase.org/mdb-3221/latest.zip"],
     "attribution": "OASA S.A. (data.gov.gr)", "license": "CC BY 4.0", "mode": "fixed", "license_ok": True},
    {"id": "cz:prague-pid", "cc": "CZ", "name": "Prague PID (trains, metro, trams)",
     "urls": ["https://data.pid.cz/PID_GTFS.zip"],
     "attribution": "ROPID / Pražská integrovaná doprava", "license": "PID open data (CC BY 4.0)", "mode": "fixed", "license_ok": True},
    # --- need a free registration or an unclear license: prepared, NOT enabled ---
    {"id": "hu:budapest-bkk", "cc": "HU", "name": "Budapest BKK (metro, trams, HÉV)", "urls": ["https://files.mobilitydatabase.org/mdb-990/latest.zip"],
     "attribution": "BKK Budapesti Közlekedési Központ", "license": "pending check (opendata.bkk.hu terms)", "mode": "fixed", "license_ok": False},
    {"id": "al:tirana", "cc": "AL", "name": "Tirana buses", "urls": ["https://files.mobilitydatabase.org/mdb-2345/latest.zip"],
     "attribution": "Municipality of Tirana", "license": "pending check", "mode": "all", "license_ok": False},
    {"id": "mk:jsp-skopje", "cc": "MK", "name": "JSP Skopje buses", "urls": ["https://files.mobilitydatabase.org/mdb-3045/latest.zip"],
     "attribution": "JSP Skopje", "license": "allowed - confirmed by owner 2026-12-10", "mode": "all", "license_ok": True},
]

RAIL_TYPES = {2} | set(range(100, 118))
# "fixed": everything on rails (train, metro, tram, funicular) - city networks without the large bus part
FIXED_TYPES = RAIL_TYPES | {0, 1, 5, 7, 11, 12} | set(range(400, 500)) | set(range(900, 1000)) | {1400}
MODE_OF = {0: "tram", 1: "metro", 2: "train", 3: "bus", 4: "ferry", 5: "tram", 6: "other", 7: "other", 11: "bus", 12: "train"}
BYTES_PER_DEP = 65     # deliberately high; measured 2026-12-26: about 20-25 bytes per item on disk
BYTES_PER_STOP = 250
BYTES_PER_ARR = 35     # one item per trip and day in balkan_arrivals_v1 (measured 33 with index)


def route_mode(rt: int) -> str:
    if rt in MODE_OF:
        return MODE_OF[rt]
    if 100 <= rt < 200:
        return "train"
    if 200 <= rt < 300 or 700 <= rt < 800:
        return "bus"
    if 400 <= rt < 500:
        return "metro"
    if 900 <= rt < 1000:
        return "tram"
    if 1000 <= rt < 1100:
        return "ferry"
    return "other"


def gtfs_secs(v: str) -> int | None:
    try:
        h, m, s = (v or "").strip().split(":")
        return int(h) * 3600 + int(m) * 60 + int(s)
    except Exception:
        return None


def rows(zf: zipfile.ZipFile, name: str):
    member = next((n for n in zf.namelist() if n.split("/")[-1] == name), None)
    if not member:
        return
    with zf.open(member) as fh:
        yield from csv.DictReader(io.TextIOWrapper(fh, encoding="utf-8-sig", newline=""))


def page_zip(page: str) -> str | None:
    """FIX94: the catalogue API answers 403 without an account; the public dataset page names the same official ZIP."""
    req = urllib.request.Request(page, headers={"User-Agent": "LifeDashPro-GTFS/1.0 (+info@mkdigital.app)", "Accept": "text/html"})
    with urllib.request.urlopen(req, timeout=60) as r:
        body = r.read(4_000_000).decode("utf-8", "replace")
    base, found = urllib.parse.urlsplit(page), {}
    for link in re.findall(r"""(?:href|data-url)\s*=\s*["']([^"']+gtfs_fp\d{4}_\d{8}\.zip[^"']*)["']""", body, re.I):
        url = urllib.parse.urljoin(page, html.unescape(link))
        part = urllib.parse.urlsplit(url)
        if part.scheme == "https" and part.netloc == base.netloc and "/download/" in part.path:
            found[re.search(r"gtfs_fp\d{4}_(\d{8})", url, re.I).group(1)] = url
    return found[max(found)] if found else None


def download(feed: dict, work: Path) -> Path:
    dest = work / (feed["id"].replace(":", "_") + ".zip")
    if dest.exists() and time.time() - dest.stat().st_mtime < 20 * 3600:
        try:
            if zipfile.ZipFile(dest).testzip() is None:
                return dest
        except Exception:
            pass
    last = None
    urls = list(feed.get("urls") or [])
    for api in feed.get("ckan") or []:
        try:
            req = urllib.request.Request(api, headers={"User-Agent": "LifeDashPro-GTFS/1.0 (+info@mkdigital.app)"})
            with urllib.request.urlopen(req, timeout=60) as r:
                res = (json.loads(r.read().decode("utf-8")).get("result") or {}).get("resources") or []
            zips = [x for x in res if str(x.get("url", "")).lower().endswith(".zip")]
            zips.sort(key=lambda x: str(x.get("created") or x.get("last_modified") or ""), reverse=True)
            if zips:
                urls.append(zips[0]["url"])
        except Exception as e:
            print(f"   catalogue lookup failed ({api.rsplit('=', 1)[-1]}): {e}", flush=True)
    for page in ([] if urls else feed.get("pages") or []):
        try:
            url = page_zip(page)
            if url:
                urls.append(url)
                break
        except Exception as e:
            print(f"   dataset page failed ({page.rsplit('/', 1)[-1]}): {e}", flush=True)
    for url in urls:
        try:
            print(f"   download {url}", flush=True)
            req = urllib.request.Request(url, headers={"User-Agent": "LifeDashPro-GTFS/1.0 (+info@mkdigital.app)"})
            with urllib.request.urlopen(req, timeout=600) as r, open(dest, "wb") as out:
                while True:
                    chunk = r.read(1 << 20)
                    if not chunk:
                        break
                    out.write(chunk)
            zipfile.ZipFile(dest).testzip()
            feed["used_url"] = url
            return dest
        except Exception as e:  # try next URL
            last = e
            print(f"   failed: {e}", flush=True)
    raise RuntimeError(f"download failed: {last}")


def active_services(zf, dates: list[date]) -> dict[str, set[date]]:
    act: dict[str, set[date]] = {}
    wd = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
    for r in rows(zf, "calendar.txt") or []:
        try:
            s = datetime.strptime(r["start_date"], "%Y%m%d").date()
            e = datetime.strptime(r["end_date"], "%Y%m%d").date()
        except Exception:
            continue
        for d in dates:
            if s <= d <= e and r.get(wd[d.weekday()], "0") == "1":
                act.setdefault(r["service_id"], set()).add(d)
    for r in rows(zf, "calendar_dates.txt") or []:
        try:
            d = datetime.strptime(r["date"], "%Y%m%d").date()
        except Exception:
            continue
        if d not in dates:
            continue
        if r.get("exception_type") == "1":
            act.setdefault(r["service_id"], set()).add(d)
        elif r.get("exception_type") == "2" and r["service_id"] in act:
            act[r["service_id"]].discard(d)
    return act


def build(feed: dict, path: Path, dates: list[date]):
    zf = zipfile.ZipFile(path)
    act = active_services(zf, dates)
    routes = {}
    for r in rows(zf, "routes.txt"):
        try:
            rt = int(r.get("route_type") or 3)
        except ValueError:
            rt = 3
        if feed["mode"] == "rail" and rt not in RAIL_TYPES:
            continue
        if feed["mode"] == "fixed" and rt not in FIXED_TYPES:
            continue
        line = (r.get("route_short_name") or "").strip() or (r.get("route_long_name") or "").strip()[:20] or "—"
        routes[r["route_id"]] = (line[:40], route_mode(rt))
    trips = {}
    for r in rows(zf, "trips.txt"):
        if r.get("route_id") in routes and act.get(r.get("service_id")):
            trips[r["trip_id"]] = (r["route_id"], r["service_id"], (r.get("trip_headsign") or "").strip()[:80])
    print(f"   routes {len(routes):,}, active trips {len(trips):,}", flush=True)
    stops_raw = {}
    for r in rows(zf, "stops.txt"):
        try:
            stops_raw[r["stop_id"]] = (r.get("stop_name", "").strip()[:120], float(r["stop_lat"]), float(r["stop_lon"]),
                                       (r.get("parent_station") or "").strip(), (r.get("platform_code") or "").strip()[:16])
        except Exception:
            continue

    def station(sid: str) -> str:
        p = stops_raw.get(sid, (None, 0, 0, "", ""))[3]
        return p if p and p in stops_raw else sid

    paths: dict[str, list] = {}
    for r in rows(zf, "stop_times.txt"):
        tid = r.get("trip_id")
        if tid not in trips:
            continue
        secs = gtfs_secs(r.get("departure_time") or r.get("arrival_time") or "")
        if secs is None:
            continue
        try:
            seq = int(r.get("stop_sequence") or 0)
        except ValueError:
            seq = 0
        arr = gtfs_secs(r.get("arrival_time") or "")
        paths.setdefault(tid, []).append((seq, r["stop_id"], secs, r.get("pickup_type") == "1", secs if arr is None else arr))
    boards: dict[tuple[str, date], list] = {}
    ends: list[tuple[str, str, int, str]] = []       # LDP_NEXT_FIX102: last station of each trip
    lines: dict[str, set] = {}
    modes: dict[str, str] = {}
    for tid, pts in paths.items():
        pts.sort()
        route_id, service_id, head = trips[tid]
        line, mode = routes[route_id]
        if not head and pts:
            head = stops_raw.get(station(pts[-1][1]), ("",))[0]
        for seq, sid, secs, no_pickup, _ in pts[:-1]:          # the last stop has no departure
            if no_pickup:
                continue
            st = station(sid)
            plat = stops_raw.get(sid, ("", 0, 0, "", ""))[4]
            item = {"line": line, "mode": mode, "tripId": tid[:100], "direction": head, "departureSecs": secs}
            if plat:
                item["platform"] = plat
            for d in act[service_id]:
                boards.setdefault((st, d), []).append(item)
            lines.setdefault(st, set()).add(line)
            modes.setdefault(st, mode)
        if len(pts) > 1:
            ends.append((station(pts[-1][1]), tid[:100], pts[-1][4], service_id))
    stops = []
    for st, ls in lines.items():
        name, lat, lon, _, _ = stops_raw.get(st, ("", 0, 0, "", ""))
        if not name or not (-90 <= lat <= 90 and -180 <= lon <= 180):
            continue
        stops.append((st[:160], name, lat, lon, modes.get(st, "train"), sorted(ls)[:80]))
    keep = {s[0] for s in stops}
    deps = [(st, d, sorted(items, key=lambda x: x["departureSecs"])) for (st, d), items in boards.items() if st[:160] in keep]
    n = sum(len(x[2]) for x in deps)
    # Arrivals at the last station go to their own table, so departure boards never show them as departures.
    # A platform without any departure is not a stored stop: use the stored stop with the same name instead.
    by_name: dict[str, list] = {}
    for s in stops:
        by_name.setdefault(s[1], []).append(s)
    arrive: dict[tuple[str, date], list] = {}
    for st, tid, secs, service_id in ends:
        key = st[:160]
        if key not in keep:
            name, lat, lon, _, _ = stops_raw.get(st, ("", 0, 0, "", ""))
            near = [s for s in by_name.get(name, []) if abs(s[2] - lat) < 0.01 and abs(s[3] - lon) < 0.015]
            if not near:
                continue
            key = near[0][0]
        for d in act[service_id]:
            arrive.setdefault((key, d), []).append({"tripId": tid, "arrivalSecs": secs})
    arrs = [(st, d, sorted(items, key=lambda x: x["arrivalSecs"])) for (st, d), items in arrive.items()]
    print(f"   stations {len(stops):,}, departures {n:,} over {len(dates)} days, last-station arrivals {sum(len(x[2]) for x in arrs):,}", flush=True)
    return stops, deps, n, arrs


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=3)
    ap.add_argument("--max-db-mb", type=int, default=450)
    ap.add_argument("--only", default="", help="comma-separated feed ids")
    ap.add_argument("--work", default=os.path.join(os.environ.get("TEMP", "/tmp"), "ldp_eu_gtfs"))
    ap.add_argument("--db-url-env", default="LDP_TRANSIT_PROJECT_DB_URL")
    ap.add_argument("--check-only", action="store_true")
    a = ap.parse_args()
    if not 2 <= a.days <= 7:
        raise SystemExit("--days must be 2..7")
    url = os.environ.get(a.db_url_env, "").strip()
    if not url:
        raise SystemExit(f"Environment variable {a.db_url_env} is not set")
    work = Path(a.work); work.mkdir(parents=True, exist_ok=True)
    today = date.today(); dates = [today + timedelta(days=i) for i in range(a.days)]
    wanted = {x.strip() for x in a.only.split(",") if x.strip()}
    feeds = [f for f in FEEDS if f["license_ok"] and (not wanted or f["id"] in wanted)]
    # small Balkan feeds first, the big German regional feed last, so the size guard never blocks the small ones
    order = ["mk:jsp-skopje", "al:tirana", "rs:rail", "hr:rail", "gr:athens-rail", "ro:rail", "hu:budapest-bkk", "cz:prague-pid", "pl:rail", "de:rail-fv", "ch:rail", "de:rail-rv"]
    feeds.sort(key=lambda f: order.index(f["id"]) if f["id"] in order else 99)
    ok = 0
    for f in feeds:
        print(f"== {f['id']} ({f['name']})", flush=True)
        try:
            zp = download(f, work)
            stops, deps, n, arrs = build(f, zp, dates)
            if not stops or not n:
                print("   nothing to import (feed empty for this window) - kept old data", flush=True)
                continue
            est = n * BYTES_PER_DEP + len(stops) * BYTES_PER_STOP + sum(len(x[2]) for x in arrs) * BYTES_PER_ARR
            h = hashlib.sha256(zp.read_bytes()).hexdigest()
            with psycopg.connect(url) as conn:
                cur = conn.cursor()
                cur.execute("select to_regclass('transit_next.balkan_feed_meta_v1') is not null")
                if not cur.fetchone()[0]:
                    raise SystemExit("Safety stop: LDP_TRANSIT_PROJECT_DB_URL is not the 'LifeDashPro Transit' project")
                cur.execute("select pg_database_size(current_database())")
                db_now = cur.fetchone()[0]
                cur.execute("""select coalesce(sum(pg_column_size(d.*)),0) from transit_next.balkan_departures_v1 d where feed_id=%s""", (f["id"],))
                old = cur.fetchone()[0]
                predicted = db_now - old + est
                print(f"   DB now {db_now >> 20} MB, this feed old ~{old >> 20} MB, new ~{est >> 20} MB -> ~{predicted >> 20} MB (limit {a.max_db_mb})", flush=True)
                if predicted > a.max_db_mb * 1048576:
                    print("   Size guard: skipped (old data kept)", flush=True)
                    continue
                if a.check_only:
                    continue
                cur.execute("set local statement_timeout = 0")
                cur.execute("delete from transit_next.balkan_feed_meta_v1 where feed_id=%s", (f["id"],))
                cur.execute("""insert into transit_next.balkan_feed_meta_v1 (feed_id,country_code,display_name,source_url,attribution,
                               license_note,mode_hint,valid_from,valid_until,loaded_at,stops,departures,source_hash,active,published)
                               values (%s,%s,%s,%s,%s,%s,%s,%s,%s,now(),%s,%s,%s,true,true)""",
                            (f["id"], f["cc"], f["name"], f.get("used_url") or (f.get("urls") or [""])[0], f["attribution"], f["license"],
                             "train" if f["mode"] in ("rail", "fixed") else "bus", dates[0], dates[-1], len(stops), min(n, 2_000_000_000), h))
                with cur.copy("copy transit_next.balkan_stops_v1 (feed_id,stop_id,name,lat,lon,mode,lines) from stdin") as cp:
                    for sid, name, lat, lon, mode, ls in stops:
                        cp.write_row((f["id"], sid, name, lat, lon, mode, ls))
                with cur.copy("copy transit_next.balkan_departures_v1 (feed_id,stop_id,service_date,payload) from stdin") as cp:
                    for sid, d, items in deps:
                        cp.write_row((f["id"], sid, d, json.dumps(items, ensure_ascii=False, separators=(",", ":"))))
                cur.execute("select to_regclass('transit_next.balkan_arrivals_v1') is not null")
                if cur.fetchone()[0]:           # removed together with the old stops (foreign key, on delete cascade)
                    with cur.copy("copy transit_next.balkan_arrivals_v1 (feed_id,stop_id,service_date,payload) from stdin") as cp:
                        for sid, d, items in arrs:
                            cp.write_row((f["id"], sid, d, json.dumps(items, ensure_ascii=False, separators=(",", ":"))))
                conn.commit()
            ok += 1
            print(f"   DONE {f['id']}: {len(stops):,} stations, {n:,} departures, valid {dates[0]}..{dates[-1]}", flush=True)
        except SystemExit:
            raise
        except Exception as e:
            print(f"   ERROR {f['id']}: {e} (old data kept)", flush=True)
    with psycopg.connect(url, autocommit=True) as conn:
        cur = conn.cursor()
        cur.execute("analyze transit_next.balkan_stops_v1"); cur.execute("analyze transit_next.balkan_departures_v1")
        cur.execute("select pg_size_pretty(pg_database_size(current_database()))")
        print(f"SUMMARY: {ok}/{len(feeds)} feeds imported; DB size {cur.fetchone()[0]}", flush=True)
    return 0 if ok or not feeds else 1


if __name__ == "__main__":
    raise SystemExit(main())
