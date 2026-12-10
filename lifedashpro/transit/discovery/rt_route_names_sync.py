#!/usr/bin/env python3
"""LifeDashPro NEXT FIX52: human line numbers for live-vehicle feeds.

For each keyless GTFS-RT vehicle-position feed with an open (or manually verified) licence
(view transit_next.rt_route_name_targets_v1), download the referenced static GTFS ZIP from the
Mobility Database hosted copy, read ONLY routes.txt and store route_id -> short/long name in
transit_next.rt_route_names_v1. Nothing else from the ZIP is kept; no other table is touched.
"""
from __future__ import annotations
import csv,io,json,os,sys,tempfile,time,zipfile
from pathlib import Path
from urllib.request import Request,urlopen

sys.path.insert(0,str(Path(__file__).resolve().parent))
from mobility_database_sync import api,SECRET  # same auth + retry policy as the discovery job

MAX_ZIP=260*1048576
DB_GUARD_BYTES=375*1048576

def download(url:str,dest:str):
    req=Request(url,headers={"user-agent":"LifeDashPro-RouteNames/1.0"})
    with urlopen(req,timeout=120) as res, open(dest,"wb") as out:
        total=0
        while True:
            chunk=res.read(1048576)
            if not chunk:break
            total+=len(chunk)
            if total>MAX_ZIP:raise RuntimeError("ZIP_TOO_LARGE")
            out.write(chunk)

def routes_from_zip(path:str):
    with zipfile.ZipFile(path) as z:
        name=next((n for n in z.namelist() if n.rsplit("/",1)[-1].lower()=="routes.txt"),None)
        if not name:return []
        info=z.getinfo(name)
        if info.file_size>40*1048576:raise RuntimeError("ROUTES_TOO_LARGE")
        text=z.read(name).decode("utf-8-sig",errors="replace")
    rows=[]
    for r in csv.DictReader(io.StringIO(text)):
        rid=(r.get("route_id") or "").strip()[:120]
        if not rid:continue
        try:rt=int((r.get("route_type") or "").strip())
        except ValueError:rt=None
        rows.append((rid,(r.get("route_short_name") or "").strip()[:40] or None,(r.get("route_long_name") or "").strip()[:160] or None,rt))
        if len(rows)>=20000:break
    return rows

def main():
    import psycopg
    key=os.environ.get(SECRET,"").strip()
    if not key:raise RuntimeError("MOBILITY_REFRESH_TOKEN_MISSING")
    access=api("/tokens",body={"refresh_token":key}).get("access_token")
    if not isinstance(access,str) or len(access)<25:raise RuntimeError("MOBILITY_REFRESH_TOKEN_INVALID")
    dsn=os.environ.get("LDP_DEDICATED_TRANSIT_DB_URL","")
    if not dsn or "gnqtngtuzbxohgwgvmpb" not in dsn:raise RuntimeError("DEDICATED_DATABASE_SECRET_MISSING")
    with psycopg.connect(dsn,sslmode="require",connect_timeout=20) as db:
        with db.cursor() as cur:
            cur.execute("select pg_database_size(current_database())")
            if cur.fetchone()[0]>DB_GUARD_BYTES:raise RuntimeError("DEDICATED_FREE_DB_SAFETY_STOP")
            cur.execute("select rt_feed_id,static_feed_id from transit_next.rt_route_name_targets_v1 order by zipped_mb nulls last")
            targets=cur.fetchall()
        print(f"targets={len(targets)}")
        done=failed=total=0;cache={}
        for rt_id,static_id in targets:
            try:
                if static_id not in cache:
                    meta=api("/gtfs_feeds/"+static_id,token=access)
                    url=((meta or {}).get("latest_dataset") or {}).get("hosted_url") or ""
                    if not url.startswith("https://"):raise RuntimeError("NO_HOSTED_URL")
                    with tempfile.TemporaryDirectory() as td:
                        p=os.path.join(td,"feed.zip");download(url,p);cache[static_id]=routes_from_zip(p)
                    time.sleep(0.5)
                rows=cache[static_id]
                if not rows:raise RuntimeError("NO_ROUTES")
                with db.transaction():
                    with db.cursor() as cur:
                        cur.execute("delete from transit_next.rt_route_names_v1 where rt_feed_id=%s",(rt_id,))
                        cur.executemany("insert into transit_next.rt_route_names_v1(rt_feed_id,route_id,short_name,long_name,route_type,static_feed_id) values(%s,%s,%s,%s,%s,%s) on conflict do nothing",
                                        [(rt_id,a,b,c,d,static_id) for a,b,c,d in rows])
                done+=1;total+=len(rows);print(f"OK {rt_id} <- {static_id}: {len(rows)} routes")
            except Exception as e:
                failed+=1;print(f"SKIP {rt_id} <- {static_id}: {str(e)[:80]}")
    summary=os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary,"a") as f:f.write(f"### Live-vehicle route names\nfeeds ok={done} skipped={failed} routes={total}\n")
    print(f"ROUTE_NAMES_DONE ok={done} skipped={failed} routes={total}")
    if done==0 and targets:sys.exit(1)

if __name__=="__main__":
    main()
