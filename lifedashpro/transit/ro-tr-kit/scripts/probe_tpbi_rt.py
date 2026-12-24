#!/usr/bin/env python3
"""Read-only one-shot RT verification. No raw feed output, no polling loop."""
import argparse, json, sys, tempfile, time
from pathlib import Path
from check_gtfs import ROOT, MIB, download
try:
    from google.transit import gtfs_realtime_pb2 as pb
except ImportError:
    print("Install requirements-rt.txt before this optional probe.",file=sys.stderr)
    sys.exit(2)
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--report",type=Path,default=Path("tpbi-rt-report.json"))
    args=parser.parse_args()
    source=next(s for s in json.loads((ROOT/"sources.json").read_text())["sources"] if s["id"]=="ro-tpbi-bucharest")
    types={"vehiclePositions":"vehicle","tripUpdates":"trip_update","serviceAlerts":"alert"}
    out=[]
    for kind,url in source["realtime"].items():
        result={"endpoint":kind,"ok":False,"fresh":False}
        try:
            with tempfile.TemporaryDirectory() as d:
                p=Path(d)/"feed.pb"
                result["bytes"]=download(url,source["allowedHosts"],p,12*MIB)
                msg=pb.FeedMessage(); msg.ParseFromString(p.read_bytes())
                if not msg.IsInitialized(): raise ValueError("UNINITIALIZED_PROTOBUF")
                if msg.header.incrementality!=pb.FeedHeader.FULL_DATASET:
                    raise ValueError("DIFFERENTIAL_REQUIRES_STATEFUL_MERGE")
                stamp=msg.header.timestamp if msg.header.HasField("timestamp") else None
                now=int(time.time())
                age=now-stamp if stamp else None
                limit=600 if kind=="serviceAlerts" else 180
                entities=sum(e.HasField(types[kind]) and not e.is_deleted for e in msg.entity)
                result.update(ok=True,source_timestamp=stamp,age_seconds=age,entities=entities,
                              fresh=age is not None and -30<=age<=limit)
        except Exception as e:
            result["error"]=str(e)[:120] if isinstance(e,ValueError) else type(e).__name__
        out.append(result)
        print(kind,"FRESH" if result["fresh"] else "NOT_LIVE")
    args.report.parent.mkdir(parents=True,exist_ok=True)
    args.report.write_text(json.dumps({"source":source["id"],"results":out},indent=2)+"\n")
    return 0 if all(x["ok"] and x["fresh"] for x in out) else 1
if __name__=="__main__": sys.exit(main())
