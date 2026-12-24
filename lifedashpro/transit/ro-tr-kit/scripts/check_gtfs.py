#!/usr/bin/env python3
"""Read-only GTFS download/preflight. Never writes to Supabase or production."""
from __future__ import annotations
import argparse, csv, hashlib, io, json, math, re, sys, tempfile, zipfile
from collections import Counter
from datetime import datetime, date, timedelta
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from zoneinfo import ZoneInfo
from shutil import copyfile

ROOT = Path(__file__).resolve().parents[1]
MIB = 1024 * 1024
DAYS = ("monday","tuesday","wednesday","thursday","friday","saturday","sunday")
REQUIRED = {
    "agency.txt": {"agency_name","agency_url","agency_timezone"},
    "stops.txt": {"stop_id","stop_name","stop_lat","stop_lon"},
    "routes.txt": {"route_id","route_type"},
    "trips.txt": {"route_id","service_id","trip_id"},
    "stop_times.txt": {"trip_id","stop_id","stop_sequence","arrival_time","departure_time"},
    "calendar.txt": {"service_id","start_date","end_date",*DAYS},
    "calendar_dates.txt": {"service_id","date","exception_type"},
    "shapes.txt": {"shape_id","shape_pt_lat","shape_pt_lon","shape_pt_sequence"},
    "frequencies.txt": {"trip_id","start_time","end_time","headway_secs"}
}
def verify_url(url, hosts):
    u = urlsplit(url)
    if u.scheme != "https" or u.hostname not in hosts or u.username or u.password or u.port not in (None,443):
        raise ValueError("URL_NOT_ALLOWLISTED")
    return url
class Redirects(HTTPRedirectHandler):
    def __init__(self, hosts): self.hosts = hosts
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        verify_url(newurl, self.hosts)
        return super().redirect_request(req, fp, code, msg, headers, newurl)
def download(url, hosts, target, max_bytes):
    verify_url(url, hosts)
    req = Request(url, headers={"User-Agent":"LifeDashPro-Transit-Preflight/1.0", "Accept-Encoding":"identity"})
    n = 0
    with build_opener(Redirects(hosts)).open(req, timeout=45) as r, target.open("wb") as w:
        verify_url(r.geturl(), hosts)
        while chunk := r.read(128 * 1024):
            n += len(chunk)
            if n > max_bytes: raise ValueError("DOWNLOAD_TOO_LARGE")
            w.write(chunk)
    if n == 0: raise ValueError("DOWNLOAD_EMPTY")
    return n
def resolve_url(source, tmp):
    if source["kind"] != "gtfs-ckan": return source["url"], "fixed"
    try:
        p = tmp / "catalog.json"
        download(source["catalogUrl"],source["allowedHosts"],p,2*MIB)
        obj = json.loads(p.read_bytes())
        if obj.get("success") is not True: raise ValueError("CKAN_FAILURE")
        candidates=[]
        for r in obj["result"]["resources"]:
            name = r.get("name","").lower()
            match = re.fullmatch(r"gtfs_(\d{1,2})_(\d{4})\.zip",name)
            if not match: continue
            month,year = map(int,match.groups())
            if not 1 <= month <= 12: continue
            url = verify_url(r["url"],source["allowedHosts"])
            candidates.append((year,month,url))
        if not candidates: raise ValueError("CKAN_NO_ZIP")
        return max(candidates)[2], "ckan"
    except (OSError,ValueError,KeyError,TypeError):
        return verify_url(source["fallbackUrl"],source["allowedHosts"]), "catalog_fallback_verify_freshness"
def gtfs_date(v):
    if not re.fullmatch(r"\d{8}",v): raise ValueError("INVALID_DATE")
    return datetime.strptime(v,"%Y%m%d").date()
def gtfs_seconds(v):
    if not v: return None
    m=re.fullmatch(r"(\d{1,3}):(\d{2}):(\d{2})",v)
    if not m: raise ValueError("INVALID_GTFS_TIME")
    h,mi,s=map(int,m.groups())
    if mi>59 or s>59: raise ValueError("INVALID_GTFS_TIME")
    return h*3600+mi*60+s
def coordinates(row, lat_key, lon_key):
    lat,lon=float(row[lat_key]),float(row[lon_key])
    if not (math.isfinite(lat) and math.isfinite(lon) and -90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError("INVALID_COORDINATES")
def rows(z, members, name):
    if name not in members: return
    with z.open(members[name]) as f, io.TextIOWrapper(f,encoding="utf-8-sig",newline="") as t:
        reader=csv.DictReader(t)
        if not reader.fieldnames or len(set(reader.fieldnames)) != len(reader.fieldnames):
            raise ValueError("INVALID_HEADER:"+name)
        if not REQUIRED.get(name,set()).issubset(reader.fieldnames):
            raise ValueError("MISSING_COLUMNS:"+name)
        for row in reader:
            if None in row or any(v is None for v in row.values()): raise ValueError("BAD_CSV_ROW:"+name)
            yield row
def validate_zip(path,source,start,window=14):
    counts=Counter(); warnings=[]
    with zipfile.ZipFile(path) as z:
        infos=[x for x in z.infolist() if not x.is_dir()]
        if len(infos)>100 or sum(x.file_size for x in infos)>source["maxExpandedMiB"]*MIB:
            raise ValueError("EXPANDED_ZIP_LIMIT")
        members={}
        for i in infos:
            p=PurePosixPath(i.filename)
            if p.is_absolute() or ".." in p.parts or "\\" in i.filename or i.flag_bits & 1:
                raise ValueError("UNSAFE_ZIP_ENTRY")
            if p.name in members: raise ValueError("DUPLICATE_ZIP_MEMBER")
            members[p.name]=i
        for name in ("agency.txt","stops.txt","routes.txt","trips.txt","stop_times.txt"):
            if name not in members: raise ValueError("MISSING_FILE:"+name)
        if not ({"calendar.txt","calendar_dates.txt"} & members.keys()): raise ValueError("MISSING_CALENDAR")
        calendars={}; exceptions={}; service_ids=set()
        for row in rows(z,members,"calendar.txt"):
            sid=row["service_id"]; a,b=gtfs_date(row["start_date"]),gtfs_date(row["end_date"])
            if not sid or sid in calendars or b<a or any(row[d] not in ("0","1") for d in DAYS):
                raise ValueError("BAD_CALENDAR")
            calendars[sid]=(a,b,[row[d]=="1" for d in DAYS]); service_ids.add(sid)
        for row in rows(z,members,"calendar_dates.txt"):
            sid=row["service_id"]; day=gtfs_date(row["date"]); typ=row["exception_type"]
            k=(sid,day)
            if not sid or typ not in ("1","2") or k in exceptions: raise ValueError("BAD_CALENDAR_EXCEPTION")
            exceptions[k]=typ; service_ids.add(sid)
        counts["calendar"]=len(calendars); counts["calendar_dates"]=len(exceptions)
        zones=set()
        for row in rows(z,members,"agency.txt"):
            if not row["agency_name"]: raise ValueError("EMPTY_AGENCY_NAME")
            zones.add(row["agency_timezone"]); counts["agencies"]+=1
        if not counts["agencies"] or zones!={source["timezone"]}: raise ValueError("UNEXPECTED_AGENCY_TIMEZONE")
        stops={}; parents={}
        for row in rows(z,members,"stops.txt"):
            sid=row["stop_id"]
            if not sid or sid in stops: raise ValueError("DUPLICATE_STOP")
            typ=row.get("location_type") or "0"; stops[sid]=typ
            if row["stop_lat"] or row["stop_lon"] or typ in ("0","1","2"):
                coordinates(row,"stop_lat","stop_lon")
            if row.get("parent_station"): parents[sid]=row["parent_station"]
        if any(p not in stops for p in parents.values()): raise ValueError("MISSING_PARENT_STOP")
        counts["stops"]=len(stops)
        routes={}; modes=Counter()
        for row in rows(z,members,"routes.txt"):
            rid=row["route_id"]
            if not rid or rid in routes: raise ValueError("DUPLICATE_ROUTE")
            mode=int(row["route_type"])
            if mode<0: raise ValueError("BAD_ROUTE_TYPE")
            routes[rid]=mode; modes[str(mode)]+=1
        counts["routes"]=len(routes)
        shapes=set()
        for row in rows(z,members,"shapes.txt"):
            if not row["shape_id"] or int(row["shape_pt_sequence"])<0: raise ValueError("BAD_SHAPE")
            coordinates(row,"shape_pt_lat","shape_pt_lon")
            shapes.add(row["shape_id"]); counts["shape_points"]+=1
        counts["shapes"]=len(shapes)
        trips={}; trips_by_service=Counter(); missing_shapes=0
        for row in rows(z,members,"trips.txt"):
            tid,sid,rid=row["trip_id"],row["service_id"],row["route_id"]
            if not tid or tid in trips or rid not in routes or sid not in service_ids:
                raise ValueError("BAD_TRIP_REFERENCE")
            trips[tid]=sid; trips_by_service[sid]+=1
            shape=row.get("shape_id","")
            if not shape or shape not in shapes: missing_shapes+=1
        counts["trips"]=len(trips)
        seen_trips=set(); max_seconds=0
        for row in rows(z,members,"stop_times.txt"):
            tid,sid=row["trip_id"],row["stop_id"]
            if tid not in trips or sid not in stops or int(row["stop_sequence"])<0:
                raise ValueError("BAD_STOP_TIME_REFERENCE")
            a,b=gtfs_seconds(row["arrival_time"]),gtfs_seconds(row["departure_time"])
            if a is not None and b is not None and a>b: raise ValueError("ARRIVAL_AFTER_DEPARTURE")
            max_seconds=max(max_seconds,a or 0,b or 0)
            seen_trips.add(tid); counts["stop_times"]+=1
        if seen_trips!=set(trips): raise ValueError("TRIPS_WITHOUT_STOP_TIMES")
        for row in rows(z,members,"frequencies.txt"):
            a,b=gtfs_seconds(row["start_time"]),gtfs_seconds(row["end_time"])
            if row["trip_id"] not in trips or a is None or b is None or b<=a or int(row["headway_secs"])<=0:
                raise ValueError("BAD_FREQUENCY")
            counts["frequency_rows"]+=1
        if not counts["stops"] or not counts["routes"] or not counts["trips"] or not counts["stop_times"]:
            raise ValueError("EMPTY_CORE")
        def active(sid,day):
            typ=exceptions.get((sid,day))
            if typ is not None: return typ=="1"
            c=calendars.get(sid)
            return bool(c and c[0]<=day<=c[1] and c[2][day.weekday()])
        coverage=[]
        for offset in range(window):
            day=start+timedelta(days=offset)
            coverage.append({"date":day.isoformat(),"scheduled_trips":sum(n for sid,n in trips_by_service.items() if active(sid,day))})
        days_with_service=sum(x["scheduled_trips"]>0 for x in coverage)
        if days_with_service==0: raise ValueError("EXPIRED_OR_NO_SERVICE_IN_WINDOW")
        if days_with_service<min(7,window): raise ValueError("INSUFFICIENT_SERVICE_DAYS")
        if days_with_service<window: warnings.append("Some rolling-window dates have no active service; do not extend dates.")
        if missing_shapes: warnings.append("Trips without usable shape_id: "+str(missing_shapes)+"; mark stop-to-stop lines approximate.")
        if counts["frequency_rows"]: warnings.append("Frequency-based services present; do not interpret template times as actual departures.")
        if "transfers.txt" in members: warnings.append("Transfers present; retain/handle in importer.")
        if "pathways.txt" in members: warnings.append("Pathways present; preserve if supported.")
        return {"counts":dict(counts),"route_types":dict(modes),"service_window":coverage,
                "days_with_service":days_with_service,"max_gtfs_seconds":max_seconds,
                "trips_without_shape":missing_shapes,"warnings":warnings}
def sha256_file(p):
    h=hashlib.sha256()
    with p.open("rb") as f:
        while chunk:=f.read(256*1024): h.update(chunk)
    return h.hexdigest()
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--source",action="append",help="Repeat source IDs; default all four")
    parser.add_argument("--date",type=date.fromisoformat,help="Explicit service date, normally source-local today")
    parser.add_argument("--local-zip",type=Path,help="Validate already-downloaded ZIP; requires exactly one --source")
    parser.add_argument("--report",type=Path,default=Path("gtfs-preflight.json"))
    parser.add_argument("--keep-zip",type=Path,help="Optional PRIVATE local staging directory, never publish raw data")
    args=parser.parse_args()
    sources=json.loads((ROOT/"sources.json").read_text())["sources"]
    all_ids={s["id"] for s in sources}
    if args.source and not set(args.source)<=all_ids: parser.error("Unknown source")
    selected=[s for s in sources if not args.source or s["id"] in args.source]
    if args.local_zip and len(selected)!=1: parser.error("--local-zip requires a single source")
    reports=[]
    for source in selected:
        report={"source_id":source["id"],"country":source["country"],"timezone":source["timezone"],"ok":False}
        try:
            with tempfile.TemporaryDirectory() as d:
                tmp=Path(d); p=tmp/"source.zip"
                if args.local_zip:
                    p=args.local_zip; origin="local"; resolved=None
                    if p.stat().st_size>source["maxZipMiB"]*MIB: raise ValueError("ZIP_TOO_LARGE")
                else:
                    resolved,origin=resolve_url(source,tmp)
                    download(resolved,source["allowedHosts"],p,source["maxZipMiB"]*MIB)
                day=args.date or datetime.now(ZoneInfo(source["timezone"])).date()
                result=validate_zip(p,source,day)
                report.update(result,ok=True,origin=origin,url=resolved,bytes=p.stat().st_size,sha256=sha256_file(p))
                if args.keep_zip:
                    args.keep_zip.mkdir(parents=True,exist_ok=True)
                    dest=args.keep_zip/(source["id"]+"-"+report["sha256"][:12]+".zip")
                    if not dest.exists(): copyfile(p,dest)
        except Exception as e:
            # No credentials or response body included in reports.
            report["error"]=str(e)[:160] if isinstance(e,ValueError) else type(e).__name__
        reports.append(report)
        print(source["id"], "VALIDATED" if report["ok"] else "BLOCKED", report.get("error",""))
    payload={"checked_at":datetime.now(ZoneInfo("UTC")).isoformat(),"sources":reports}
    args.report.parent.mkdir(parents=True,exist_ok=True)
    args.report.write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    return 0 if all(r["ok"] for r in reports) else 1
if __name__=="__main__": sys.exit(main())
