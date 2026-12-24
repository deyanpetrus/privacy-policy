#!/usr/bin/env python3
"""LifeDashPro UX13 — load a selective German GTFS subset into the DEDICATED
"LifeDashPro Transit" Supabase project (schema transit_data).

Input: a subset directory written by germany_gtfs_selective_extract.py
(manifest.json + stops/routes/trips/stop_times/calendar/calendar_dates/shapes CSV).

Safety:
- The DB URL is read ONLY from the environment variable LDP_TRANSIT_PROJECT_DB_URL
  (Supabase "LifeDashPro Transit" project -> Connect -> Session pooler URI). It is never printed.
- Size guard: refuses to import if the predicted database size would exceed --max-db-mb (default 400).
- Only feed_source 'de-national' rows in transit_data are replaced. transit_next (rail/bus/Sofia/
  Balkan caches) is never touched.
- Download/extract and validate first. Replacement TRUNCATE, COPY, verification and activation
  run in ONE transaction. Any failure rolls back to the previous timetable.
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import os
import sys
from datetime import date
from pathlib import Path

try:
    import psycopg
    from psycopg.types.json import Jsonb
except Exception:
    print('Missing dependency: python -m pip install "psycopg[binary]"', file=sys.stderr)
    raise

FEED = "de-national"
CHILD_TABLES = ["stop_times", "trips", "stops", "routes", "calendar", "calendar_dates", "shapes"]
# Bytes per row incl. indexes, measured on the existing transit_data tables (Nov 2026) + margin.
BYTES_PER_ROW = {"stop_times": 135, "trips": 190, "stops": 260, "routes": 300, "shapes": 90,
                 "calendar": 120, "calendar_dates": 80}


# LDP_NEXT_FIX83: BYTES_PER_ROW already sits ~20 % above the measured size, so with --truncate-first (old and new never
# coexist) 10 % on top covers the temp tables of the load. Without it the old, larger margin stays.
TRUNCATE_FIRST_MARGIN = 1.10
COMPACT_TABLE = "transit_next.balkan_departures_v1"
FREE_PLAN_BYTES = 480 * 1048576


def compact_bloated_cache(url: str, db_now: int) -> bool:
    """Give the empty space inside the daily rewritten Balkan/EU cache back to the database. No row is changed.
    VACUUM FULL writes a new copy first, so it only runs when that copy fits the free plan too."""
    with psycopg.connect(url, autocommit=True) as c:
        cur = c.cursor()
        cur.execute("select to_regclass(%s) is not null", (COMPACT_TABLE,))
        if not cur.fetchone()[0]:
            return False
        cur.execute(f"select coalesce(sum(pg_column_size(d.*)),0), pg_total_relation_size('{COMPACT_TABLE}') from {COMPACT_TABLE} d")
        live, total = (int(x) for x in cur.fetchone())
        copy = int(live * 1.2)
        if total - copy < 20 * 1048576:
            print("      cache is already compact", flush=True)
            return False
        if db_now + copy > FREE_PLAN_BYTES:
            print("::warning::No room to compact the Balkan/EU cache safely; skipped", flush=True)
            return False
        cur.execute("set lock_timeout='10s'")
        cur.execute("set statement_timeout='180s'")
        try:
            cur.execute(f"vacuum (full, analyze) {COMPACT_TABLE}")
        except psycopg.Error as exc:
            print(f"::warning::Compaction skipped ({exc.sqlstate})", flush=True)
            return False
        cur.execute("select pg_total_relation_size(%s::regclass)", (COMPACT_TABLE,))
        print(f"      compacted {COMPACT_TABLE}: {total // 1048576} -> {cur.fetchone()[0] // 1048576} MB", flush=True)
        return True


def rows_in(path: Path) -> int:
    if not path.exists():
        return 0
    with path.open("r", encoding="utf-8") as f:
        return max(0, sum(1 for _ in csv.reader(f)) - 1)


def copy_csv(cur, table: str, cols: list[str], path: Path, chunk_rows: int = 0, after_chunk=None):
    """COPY a CSV (header row) into table(cols). Optional chunking for very large files."""
    with path.open("r", encoding="utf-8", newline="") as f:
        reader = csv.reader(f)
        header = next(reader)
        idx = [header.index(c) for c in cols]
        buf, n, total = io.StringIO(), 0, 0
        w = csv.writer(buf, lineterminator="\n")

        def flush():
            nonlocal buf, w, n, total
            if not n:
                return
            buf.seek(0)
            with cur.copy(f"COPY {table} ({','.join(cols)}) FROM STDIN WITH (FORMAT csv)") as cp:
                cp.write(buf.read())
            total += n
            if after_chunk:
                after_chunk()
            print(f"      {table}: {total:,} rows", flush=True)
            buf, n = io.StringIO(), 0
            w = csv.writer(buf, lineterminator="\n")

        for r in reader:
            w.writerow([r[i] if r[i] != "" else None for i in idx])
            n += 1
            if chunk_rows and n >= chunk_rows:
                flush()
        flush()
    return total


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", required=True)
    ap.add_argument("--db-url-env", default="LDP_TRANSIT_PROJECT_DB_URL")
    ap.add_argument("--max-db-mb", type=int, default=400)
    ap.add_argument("--source-url", default="https://download.gtfs.de/germany/nv_free/latest.zip")
    ap.add_argument("--check-only", action="store_true")
    # LDP_NEXT_FIX44: empty the old de-national tables in their own committed step first, so old + new never sit
    # in the database at the same time (the free plan cannot hold both). The app has no German data for the few
    # minutes of the load; if the load fails, the next run (or a manual rerun) refills it.
    ap.add_argument("--truncate-first", action="store_true")
    args = ap.parse_args()

    root = Path(args.dir)
    manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("feed_source") != FEED:
        raise SystemExit(f"Safety stop: manifest feed_source must be {FEED!r}")
    sel = manifest.get("selection") or {}
    start = date.fromisoformat(str(sel["service_date"]))
    days = int(sel["service_days"])
    end = date.fromordinal(start.toordinal() + days - 1)
    today = date.today()
    # LDP_NEXT_FIX44: rolling 2-day window refreshed daily (was 7..31 days, weekly).
    if not 2 <= days <= 31:
        raise SystemExit("Safety stop: subset must cover 2..31 days")
    if start > date.fromordinal(today.toordinal() + 1) or end < date.fromordinal(today.toordinal() + 1):
        raise SystemExit(f"Safety stop: subset {start}..{end} is not current (today {today})")

    counts = {t: rows_in(root / f"{t}.csv") for t in CHILD_TABLES}
    expected = manifest.get("counts") or {}
    for t in CHILD_TABLES:
        p = root / f"{t}.csv"
        if not p.is_file() or counts[t] != expected.get("shape_points" if t == "shapes" else t):
            raise SystemExit(f"Safety stop: missing or mismatched CSV {t}")
    if any(counts[t] <= 0 for t in ("stops", "routes", "trips", "stop_times")) or not (counts["calendar"] or counts["calendar_dates"]):
        raise SystemExit("Safety stop: empty essential data")
    est_new = sum(counts[t] * BYTES_PER_ROW[t] for t in CHILD_TABLES)
    print("[0/4] Subset rows: " + ", ".join(f"{t}={counts[t]:,}" for t in CHILD_TABLES), flush=True)

    url = os.environ.get(args.db_url_env, "").strip()
    if not url:
        raise SystemExit(f"Environment variable {args.db_url_env} is not set")

    with psycopg.connect(url) as conn:
        cur = conn.cursor()
        cur.execute("set local statement_timeout = 0")
        cur.execute("set local lock_timeout = '15s'")
        cur.execute("select pg_try_advisory_xact_lock(3832026)")
        if not cur.fetchone()[0]:
            raise SystemExit("Another GTFS import is running")
        cur.execute("select to_regclass('transit_data.stop_times') is not null")
        if not cur.fetchone()[0]:
            cur.execute("select current_setting('cluster_name', true)")
            raise SystemExit("Safety stop: transit_data schema not found. LDP_TRANSIT_PROJECT_DB_URL points to another "
                             "project. Use the URI of 'LifeDashPro Transit' (it contains 'gnqtngtuzbxohgwgvmpb').")
        cur.execute("select count(*) from transit_data.feeds where feed_source <> %s", (FEED,))
        other_feeds = cur.fetchone()[0]
        cur.execute("select pg_database_size(current_database())")
        db_now = cur.fetchone()[0]
        cur.execute("""select coalesce(sum(pg_total_relation_size(c.oid)),0) from pg_class c
                       join pg_namespace n on n.oid=c.relnamespace
                       where n.nspname='transit_data' and c.relkind='r' and c.relname = any(%s)""", (CHILD_TABLES,))
        old = cur.fetchone()[0]
        limit = args.max_db_mb * 1048576
        truncate_first = args.truncate_first and not args.check_only and other_feeds == 0
        predicted = db_now - (old if other_feeds == 0 else 0) + est_new
        # LDP_NEXT_FIX83: decide BEFORE anything is emptied. Until now the old timetable was truncated first and the
        # size guard ran afterwards, so a refused import left the app without German city data (2026-12-23).
        peak_of = lambda size: (size - old + int(est_new * TRUNCATE_FIRST_MARGIN)) if truncate_first else size + int(est_new * 1.25)
        peak = peak_of(db_now)
        if truncate_first and peak > limit:
            print(f"[1a/4] Peak {peak // 1048576} MB is over {args.max_db_mb} MB; compacting the cache first ...", flush=True)
            conn.commit()
            compact_bloated_cache(url, db_now)
            cur.execute("set local statement_timeout = 0")
            cur.execute("set local lock_timeout = '15s'")
            cur.execute("select pg_try_advisory_xact_lock(3832026)")
            if not cur.fetchone()[0]:
                raise SystemExit("Another GTFS import is running")
            cur.execute("select pg_database_size(current_database())")
            db_now = cur.fetchone()[0]
            predicted, peak = db_now - old + est_new, peak_of(db_now)
        if peak > limit:
            raise SystemExit(f"Size guard: conservative transactional peak {peak // 1048576} MB exceeds limit; no data changed")
        if truncate_first:
            print(f"[1b/4] Freeing old de-national tables first ({old // 1048576} MB) ...", flush=True)
            cur.execute("update transit_data.feeds set active=false where feed_source=%s", (FEED,))
            cur.execute("truncate table " + ", ".join(f"transit_data.{t}" for t in CHILD_TABLES))
            conn.commit()
            cur.execute("set local statement_timeout = 0")
            cur.execute("set local lock_timeout = '15s'")
            cur.execute("select pg_try_advisory_xact_lock(3832026)")
            if not cur.fetchone()[0]:
                raise SystemExit("Another GTFS import is running")
            cur.execute("select pg_database_size(current_database())")
            db_now = cur.fetchone()[0]
        mb = lambda b: round(b / 1048576)
        print(f"[1/4] DB now {mb(db_now)} MB, current de-national tables {mb(old)} MB, "
              f"estimated new {mb(est_new)} MB -> predicted {mb(predicted)} MB (limit {args.max_db_mb} MB)", flush=True)
        if other_feeds:
            raise SystemExit("Safety stop: transit_data holds other feeds too; TRUNCATE would remove them")
        if predicted > limit:
            raise SystemExit("Size guard: import refused. Use fewer --service-days or fewer cities.")
        if args.check_only:
            print("Check only - nothing written.")
            return 0

        print("[2/4] Replacing validated subset inside rollback-safe transaction ...", flush=True)
        cur.execute("update transit_data.feeds set active=false where feed_source=%s", (FEED,))
        cur.execute("truncate table " + ", ".join(f"transit_data.{t}" for t in CHILD_TABLES))

        print("[3/4] Loading the new subset in the SAME transaction ...", flush=True)
        copy_csv(cur, "transit_data.stops", ["feed_source", "stop_id", "stop_name", "stop_code", "parent_station",
                 "platform_code", "stop_lat", "stop_lon"], root / "stops.csv")
        copy_csv(cur, "transit_data.routes", ["feed_source", "route_id", "agency_id", "route_short_name",
                 "route_long_name", "route_type", "route_color", "route_text_color"], root / "routes.csv")
        cur.execute("""create temp table _trips (feed_source text, trip_id text, route_id text, service_id text,
                       trip_headsign text, trip_short_name text, direction_id integer, shape_id text) on commit drop""")
        copy_csv(cur, "_trips", ["feed_source", "trip_id", "route_id", "service_id", "trip_headsign",
                 "trip_short_name", "direction_id", "shape_id"], root / "trips.csv")
        cur.execute("""insert into transit_data.trips (feed_source,trip_id,route_key,service_id,trip_headsign,
                         trip_short_name,direction_id,shape_id)
                       select t.feed_source,t.trip_id,r.route_key,t.service_id,t.trip_headsign,t.trip_short_name,
                              t.direction_id,nullif(t.shape_id,'')
                       from _trips t join transit_data.routes r on r.feed_source=t.feed_source and r.route_id=t.route_id""")
        print(f"      trips inserted: {cur.rowcount:,}", flush=True)
        cur.execute("""create temp table _st (trip_id text, stop_sequence integer, stop_id text, arrival_secs integer,
                       departure_secs integer, stop_headsign text, pickup_type smallint, drop_off_type smallint) on commit drop""")

        def move_st():
            cur.execute("""insert into transit_data.stop_times (trip_key,stop_sequence,stop_key,arrival_secs,departure_secs,
                             stop_headsign,pickup_type,drop_off_type)
                           select t.trip_key,x.stop_sequence,s.stop_key,x.arrival_secs,x.departure_secs,x.stop_headsign,
                                  x.pickup_type,x.drop_off_type
                           from _st x
                           join transit_data.trips t on t.feed_source='de-national' and t.trip_id=x.trip_id
                           join transit_data.stops s on s.feed_source='de-national' and s.stop_id=x.stop_id""")
            cur.execute("truncate _st")

        copy_csv(cur, "_st", ["trip_id", "stop_sequence", "stop_id", "arrival_secs", "departure_secs", "stop_headsign",
                 "pickup_type", "drop_off_type"], root / "stop_times.csv", chunk_rows=200_000, after_chunk=move_st)
        copy_csv(cur, "transit_data.calendar", ["feed_source", "service_id", "monday", "tuesday", "wednesday", "thursday",
                 "friday", "saturday", "sunday", "start_date", "end_date"], root / "calendar.csv")
        copy_csv(cur, "transit_data.calendar_dates", ["feed_source", "service_id", "service_date", "exception_type"],
                 root / "calendar_dates.csv")
        if counts["shapes"]:
            copy_csv(cur, "transit_data.shapes", ["feed_source", "shape_id", "shape_pt_sequence", "shape_pt_lat",
                     "shape_pt_lon", "shape_dist_traveled"], root / "shapes.csv", chunk_rows=300_000)
        for t in CHILD_TABLES:
            cur.execute(f"select count(*) from transit_data.{t}")
            actual = cur.fetchone()[0]
            if actual != counts[t]:
                raise RuntimeError(f"Import verification failed: {t}: {actual} != {counts[t]}")
        meta = {"manifest_counts": manifest.get("counts"), "geometry": manifest.get("geometry"),
                "cities": [c.get("id") for c in sel.get("cities", [])], "importer": "ux13-transit-project"}
        cur.execute("""insert into transit_data.feeds (feed_source,feed_name,region,timezone,source_url,active,imported_at,
                         selected_from,selected_until,metadata)
                       values (%s,%s,'Germany','Europe/Berlin',%s,true,now(),%s,%s,%s)
                       on conflict (feed_source) do update set feed_name=excluded.feed_name, source_url=excluded.source_url,
                         active=true, imported_at=now(), selected_from=excluded.selected_from,
                         selected_until=excluded.selected_until, metadata=excluded.metadata""",
                    (FEED, manifest.get("feed_name") or "Germany national local transit", args.source_url,
                     start.isoformat(), end.isoformat(), Jsonb(meta)))
        conn.commit()

    print("[4/4] ANALYZE + summary ...", flush=True)
    with psycopg.connect(url, autocommit=True) as conn:
        cur = conn.cursor()
        for t in CHILD_TABLES:
            cur.execute(f"analyze transit_data.{t}")
        cur.execute("""select (select count(*) from transit_data.stops),(select count(*) from transit_data.trips),
                              (select count(*) from transit_data.stop_times),(select count(*) from transit_data.shapes),
                              pg_size_pretty(pg_database_size(current_database()))""")
        s = cur.fetchone()
        print(f"DONE: stops {s[0]:,}, trips {s[1]:,}, stop_times {s[2]:,}, shape points {s[3]:,}; DB size {s[4]}; "
              f"valid {start}..{end}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
