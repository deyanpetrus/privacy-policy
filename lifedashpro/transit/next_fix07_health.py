"""Read-only freshness check; optional bounded standard vacuum, dedicated project only."""
import argparse
import os
import sys
import psycopg
from dedicated_gtfs_import import verify_target
from next_compact_slot_refresh import MAX_DB_BYTES

MIB = 1024 * 1024
WARN_DB_BYTES = 390 * MIB
TARGET="gnqtngtuzbxohgwgvmpb"
SOURCES=("rail","sofia","bus","de_regional_bus")
SOURCE_JOBS={
    "bus":"Germany Rural Bus H3",
    "de_regional_bus":"Germany regional GTFS bus pilot",
    "sofia":"Sofia and German regional rail compact cache",
    "rail":"Sofia and German regional rail compact cache",
}

def check_capacity(size_bytes):
    """Share the importer's hard limit. Each import still reserves its own payload."""
    used = size_bytes / MIB
    limit = MAX_DB_BYTES / MIB
    print(f"DEDICATED_DB_MIB {used:.2f}")
    print(f"REFRESH_CAP_MIB {limit:g}")
    if size_bytes >= MAX_DB_BYTES:
        print(f"::error::Transit DB at or above the {limit:g} MiB refresh cap ({used:.2f} MiB)")
        return False
    if size_bytes >= WARN_DB_BYTES:
        print(f"::warning::Transit DB uses {used:.2f} of {limit:g} MiB. "
              "Large imports may need more space.")
    return True


def check_timetable(source, row):
    """Keep failures visible and identify the importer that owns this cache."""
    if not row:
        reason="missing metadata"
    elif row[5] is None:
        reason="missing expiry"
    elif not row[3] or not row[4]:
        reason="empty"
    elif row[5]<=0:
        reason=f"expired {abs(float(row[5])):.1f}h ago"
    else:
        hours=float(row[5])
        print(f"{source}: {row[3]} stops, {row[4]} events, valid {hours:.1f}h")
        if hours<=12:
            print("::warning::"+source+" timetable expires within 12 hours")
        return True
    print(f"::error::{source} timetable {reason}. Check {SOURCE_JOBS[source]}.")
    return False

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--vacuum",action="store_true")
    parser.add_argument("--confirm-project-ref",required=True)
    args=parser.parse_args()
    if args.confirm_project_ref!=TARGET:
        raise SystemExit("WRONG_PROJECT")
    dsn=os.environ.get("LDP_DEDICATED_TRANSIT_DB_URL","")
    verify_target(dsn)
    with psycopg.connect(dsn,connect_timeout=20,sslmode="require",autocommit=True) as db:
        with db.cursor() as cur:
            cur.execute("select current_database(),current_user")
            if cur.fetchone()!=("postgres","postgres"):
                raise SystemExit("WRONG_DATABASE_ROLE")
            cur.execute("set lock_timeout='2s'")
            cur.execute("set statement_timeout='90s'")
            if args.vacuum:
                cur.execute("select pg_database_size(current_database())")
                print("VACUUM_BEFORE_MIB",round(cur.fetchone()[0]/1048576,2))
                # Normal VACUUM only: no row deletion, table rewrite or active-slot truncation.
                for table in ("transit_data.shapes","transit_data.stop_times","transit_data.trips"):
                    try:
                        cur.execute("vacuum (analyze, truncate false) "+table)
                        print("VACUUM_ANALYZE_OK",table)
                    except psycopg.Error as exc:
                        print("::warning::Maintenance skipped "+table+" ("+str(exc.sqlstate)+")")
                cur.execute("select pg_database_size(current_database())")
                print("VACUUM_AFTER_MIB",round(cur.fetchone()[0]/1048576,2))
                return
            cur.execute("set default_transaction_read_only=on")
            cur.execute("select pg_database_size(current_database())")
            fail = not check_capacity(cur.fetchone()[0])
            for source in SOURCES:
                cur.execute("select active_slot,loaded_at,expires_at,stops,departures,extract(epoch from (expires_at-now()))/3600 from transit_next."+source+"_meta where id=1")
                if not check_timetable(source,cur.fetchone()):
                    fail=True
            cur.execute("select selected_until-(now() at time zone 'Europe/Berlin')::date from transit_data.feeds where feed_source='de-national' and active")
            row=cur.fetchone()
            if not row or row[0] is None or row[0]<0:
                print("::error::German national timetable expired or missing")
                fail=True
            elif row[0]<=2:
                print(f"::warning::German national timetable expires in {row[0]} calendar day(s) (Europe/Berlin)")
            if fail:
                raise SystemExit(1)

if __name__=="__main__":
    try:
        main()
    except psycopg.Error as exc:
        print("::error::Transit health DB check failed ("+str(exc.sqlstate)+")",file=sys.stderr)
        raise SystemExit(1)
