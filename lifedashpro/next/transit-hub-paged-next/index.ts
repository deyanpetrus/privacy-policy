import { authorize, dbHeaders, Fault } from "./auth.ts";
// LifeDashPro NEXT Transit Hub paged nearby. Additive: does not modify existing endpoints.
// LDP_NEXT_FIX45: generic "<country>:<feed>" ids (Balkan + European rail feeds from scripts\transit\eu_gtfs_import.py),
// merged into source "all" nearby results.
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization,apikey,content-type,x-client-info",
  "access-control-allow-methods": "POST,OPTIONS"
};
const OUT = (v: unknown, status=200) => Response.json(v,{
  status, headers:{...CORS,"cache-control":"private, no-store"}
});
const ROOT = "https://gnqtngtuzbxohgwgvmpb.supabase.co/rest/v1/rpc/transit_hub_nearby_page";
function boundedInt(v:unknown,def:number,lo:number,hi:number){
  const n=Number(v);
  return Number.isFinite(n)?Math.max(lo,Math.min(hi,Math.trunc(n))):def;
}
async function getRows(p:object) {
  const headers=dbHeaders();
  const res=await fetch(ROOT,{method:"POST",headers,body:JSON.stringify(p),signal:AbortSignal.timeout(8000)});
  if(!res.ok)throw new Fault(503,"Transit backend unavailable");
  const rows=await res.json().catch(()=>null);
  if(!Array.isArray(rows))throw new Fault(503,"Invalid timetable response");
  return rows;
}

const RPC_BASE="https://gnqtngtuzbxohgwgvmpb.supabase.co/rest/v1/rpc/";
async function getProtectedBoard(fn:string,payload:object):Promise<any[]>{
  const headers=dbHeaders();
  const res=await fetch(RPC_BASE+fn,{method:"POST",headers,body:JSON.stringify(payload),signal:AbortSignal.timeout(8000)});
  if(!res.ok)throw new Fault(503,"Transit schedule temporarily unavailable");
  const rows=await res.json().catch(()=>null);
  if(!Array.isArray(rows))throw new Fault(503,"Invalid schedule response");
  return rows;
}

// Generic GTFS feeds (Balkan + Europe); all calls use protected, service-role-only dedicated RPCs.
function balkanId(s:string){return /^[a-z]{2}:[a-z0-9-]{2,60}$/.test(s)}
const FEED_TZ:Record<string,string>={bg:"Europe/Sofia",ba:"Europe/Sarajevo",mk:"Europe/Skopje",rs:"Europe/Belgrade",me:"Europe/Podgorica",
 al:"Europe/Tirane",xk:"Europe/Belgrade",hr:"Europe/Zagreb",si:"Europe/Ljubljana",ro:"Europe/Bucharest",gr:"Europe/Athens",hu:"Europe/Budapest",
 at:"Europe/Vienna",de:"Europe/Berlin",ch:"Europe/Zurich",li:"Europe/Vaduz",it:"Europe/Rome",fr:"Europe/Paris",be:"Europe/Brussels",
 nl:"Europe/Amsterdam",lu:"Europe/Luxembourg",pl:"Europe/Warsaw",cz:"Europe/Prague",sk:"Europe/Bratislava",dk:"Europe/Copenhagen",
 se:"Europe/Stockholm",no:"Europe/Oslo",fi:"Europe/Helsinki",es:"Europe/Madrid",pt:"Europe/Lisbon",ie:"Europe/Dublin",gb:"Europe/London",
 ee:"Europe/Tallinn",lv:"Europe/Riga",lt:"Europe/Vilnius",tr:"Europe/Istanbul"};
const feedTz=(source:string)=>FEED_TZ[source.slice(0,2)]||"Europe/Berlin";
const normStop=(v:unknown)=>String(v||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/hauptbahnhof/g,"hbf").replace(/[^a-z0-9]+/g,"");
function mergeNearby(primary:any[],extra:any[],limit:number){
  // Keep every primary stop; add generic-feed stops unless the same station (same name) is already listed within 200 m.
  const close=(a:any,b:any)=>Math.hypot((a.lat-b.lat)*111320,(a.lon-b.lon)*111320*Math.cos(a.lat*Math.PI/180))<200;
  const add=extra.filter(e=>!primary.some(p=>normStop(p.name)===normStop(e.name)&&close(p,e)));
  return [...primary,...add].sort((a,b)=>Number(a.distance_m)-Number(b.distance_m)).slice(0,limit);
}
async function balkanPage(lat:number,lon:number,radius:number,limit:number,offset:number){
 const rows=await getProtectedBoard("transit_next_balkan_nearby_page_v2",{
  p_lat:lat,p_lon:lon,p_radius_m:radius,p_limit:limit,p_offset:offset,p_country:"all",p_mode:"all"});
 return rows.map((r:any)=>({
  source:String(r.feed_id||""),stop_id:String(r.stop_id||"").slice(0,160),
  name:String(r.stop_name||"").slice(0,180),lat:Number(r.lat),lon:Number(r.lon),
  distance_m:Math.round(Number(r.distance_m)),platform:r.platform||null,
  mode:r.mode==="metro"?"subway":String(r.mode||"bus"),
  lines:Array.isArray(r.lines)?r.lines.slice(0,80).map((x:any)=>String(x).slice(0,80)):[],
  provider:String(r.attribution||r.source||"GTFS").slice(0,180),
  attribution:String(r.attribution||"").slice(0,180),
  license:String(r.license_note||"").slice(0,100)
 })).filter((r:any)=>balkanId(r.source)&&r.stop_id&&r.name&&Number.isFinite(r.lat)&&Number.isFinite(r.lon));
}
// LDP_NEXT_FIX94: German trains come from the station feeds (de:rail-rv regional, de:rail-fv long distance): one card per station,
// with the destination and the trip id. The old per-platform table has no destinations; it stays as the fallback.
const DE_RAIL=/^de:rail-(?:rv|fv):[A-Za-z0-9_.\-]{1,60}$/;
async function deRailPage(lat:number,lon:number,radius:number,limit:number,offset:number){
 const rows=await getProtectedBoard("transit_next_balkan_nearby_page_v2",{
  p_lat:lat,p_lon:lon,p_radius_m:radius,p_limit:100,p_offset:0,p_country:"DE",p_mode:"train"});
 const byStation=new Map<string,any>();
 for(const r of rows){
  const feed=String(r.feed_id||""),id=String(r.stop_id||""),name=String(r.stop_name||"").slice(0,180),y=Number(r.lat),x=Number(r.lon);
  if(!DE_RAIL.test(feed+":"+id)||!name||!Number.isFinite(y)||!Number.isFinite(x))continue;
  const key=normStop(name),old=byStation.get(key),lines=(Array.isArray(r.lines)?r.lines:[]).map((v:any)=>String(v).slice(0,80));
  if(old){old.ids.push(feed+":"+id);old.lines=[...new Set([...old.lines,...lines])].slice(0,80);continue}
  byStation.set(key,{ids:[feed+":"+id],source:"de-rail",name,lat:y,lon:x,distance_m:Math.round(Number(r.distance_m)),
   platform:null,mode:"train",lines,provider:"GTFS.de / DELFI e.V.",attribution:"GTFS.de / DELFI e.V.",license:"CC BY 4.0"});
 }
 return [...byStation.values()].slice(offset,offset+limit).map(({ids,...x})=>({...x,stop_id:ids.slice(0,3).join("~")}));
}
async function deRailBoard(d:any,ids:string[]){
 const offset=boundedInt(d.offset,0,0,10000),limit=boundedInt(d.pageSize,100,1,100);
 const boards=await Promise.all(ids.map(id=>{const cut=id.lastIndexOf(":");return balkanBoard({source:id.slice(0,cut),stopId:id.slice(cut+1),offset:0,pageSize:100})}));
 const all=boards.flatMap(b=>b.departures).sort((a:any,b:any)=>a.delta-b.delta);
 return {ok:true,source:"de-rail",quality:"scheduled",
  departures:all.slice(offset,offset+limit).map((x:any)=>({...x,providerId:"de-rail-h2b",provider:"GTFS.de official rail GTFS"})),
  offset,pageSize:limit,nextOffset:all.length>offset+limit?offset+limit:null,generatedAt:new Date().toISOString()};
}
async function balkanBoard(d:any){
 const source=String(d.source||""),stopId=String(d.stopId||"");
 if(!balkanId(source)||!stopId||stopId.length>160||/[\u0000-\u001f]/.test(stopId))throw new Fault(400,"Invalid stop");
 const offset=boundedInt(d.offset,0,0,10000),limit=boundedInt(d.pageSize,100,1,100);
 const tz=feedTz(source);
 const clock=localServiceClock(tz),today=clock.date;
 const yesterday=new Date(Date.parse(today+"T00:00:00Z")-86400000).toISOString().slice(0,10);
 const tomorrow=new Date(Date.parse(today+"T00:00:00Z")+86400000).toISOString().slice(0,10);
 const boards=await getProtectedBoard("transit_next_balkan_departures_v1",{
  p_feed_id:source,p_stop_id:stopId,p_from:yesterday,p_until:tomorrow});
 const ranked:{delta:number;value:any}[]=[];
 for(const board of boards){
  const bd=String(board.service_date||"");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(bd))continue;
  const diff=dayDiff(today,bd);if(Math.abs(diff)>2)continue;
  for(const item of Array.isArray(board.payload)?board.payload:[]){
   const sec=Number(item?.departureSecs);
   if(!Number.isFinite(sec)||sec<0||sec>172800)continue;
   const delta=sec-(diff*86400+clock.seconds);
   if(delta< -120||delta>10800)continue;
   const trip=String(item.tripId||"").slice(0,100),time=minutesOf(sec);
   ranked.push({delta,value:{id:source+":"+stopId+":"+trip+":"+bd+":"+sec,delta,
    tripId:trip||undefined,serviceDate:bd,scheduledTime:new Date(Math.round((Date.now()+delta*1000)/60000)*60000).toISOString(),
    stopId,source,feedSource:source,line:String(item.line||"—").slice(0,80),
    direction:String(item.direction||"—").slice(0,140),
    mode:String(item.mode||"bus").slice(0,20),localTime:time,plannedLocalTime:time,
    platform:item.platform?String(item.platform).slice(0,16):undefined,
    realtime:false,cancelled:false,quality:"scheduled",status:"scheduled",
    providerId:source,provider:"LifeDashPro GTFS · "+source}});
  }
 }
 ranked.sort((a,b)=>a.delta-b.delta||a.value.id.localeCompare(b.value.id));
 return {ok:true,source,quality:"scheduled",departures:ranked.slice(offset,offset+limit).map(x=>x.value),
  offset,pageSize:limit,nextOffset:ranked.length>offset+limit?offset+limit:null,generatedAt:new Date().toISOString()};
}

function localServiceClock(tz:string){
  const parts=new Intl.DateTimeFormat("en-GB",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(new Date());
  const v=(t:string)=>parts.find(x=>x.type===t)?.value||"00";
  return {date:v("year")+"-"+v("month")+"-"+v("day"),seconds:Number(v("hour"))*3600+Number(v("minute"))*60+Number(v("second"))};
}
function dayDiff(a:string,b:string){return Math.round((Date.parse(a+"T00:00:00Z")-Date.parse(b+"T00:00:00Z"))/86400000)}
function minutesOf(secs:number){const t=((secs%86400)+86400)%86400;return String(Math.floor(t/3600)).padStart(2,"0")+":"+String(Math.floor(t%3600/60)).padStart(2,"0")}
async function getScheduledDepartures(d:any){
  const source=String(d.source||"");
  if(balkanId(source))return balkanBoard(d);
  if(!["bg-sofia","de-rail","mk-rail"].includes(source))throw new Fault(400,"Invalid timetable source");
  const stopId=String(d.stopId||"");
  if(source==="de-rail"){const ids=stopId.split("~");if(ids.length<=3&&ids.every(x=>DE_RAIL.test(x)))return deRailBoard(d,ids);}
  if(!stopId||stopId.length>160||!(/^[\p{L}\p{N}_.:\-]+$/u.test(stopId)))throw new Fault(400,"Invalid stop");
  const offset=boundedInt(d.offset,0,0,10000),limit=boundedInt(d.pageSize,100,1,100);
  const tz=source==="bg-sofia"?"Europe/Sofia":source==="de-rail"?"Europe/Berlin":"Europe/Skopje";
  const clock=localServiceClock(tz),today=clock.date;
  const providerId=source==="bg-sofia"?"sofia-official":source==="de-rail"?"de-rail-h2b":"mk-rail-next";
  const ranked:{delta:number;value:any}[]=[];
  if(source==="mk-rail"){
    const tomorrow=new Date(Date.parse(today+"T00:00:00Z")+86400000).toISOString().slice(0,10);
    const boards=await Promise.all([today,tomorrow].map(date=>getProtectedBoard("transit_next_mk_rail_stop_departures",{p_stop_id:stopId,p_date:date,p_limit:100})));
    const now=Date.now();
    for(const x of boards.flat()){
      const ms=Date.parse(String(x.depart_at||"")),delta=Math.round((ms-now)/1000);
      if(!Number.isFinite(delta)||delta< -120||delta>10800)continue;
      const time=new Intl.DateTimeFormat("en-GB",{timeZone:tz,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(ms));
      ranked.push({delta,value:{id:"mk:"+stopId+":"+String(x.trip_id||"").slice(0,100)+":"+ms,
        line:String(x.train_number||x.line||"—").slice(0,80),direction:String(x.direction||"—").slice(0,140),mode:"train",
        localTime:time,plannedLocalTime:time,realtime:false,cancelled:false,
        quality:"scheduled",status:"scheduled",providerId,provider:"MŽ community railway timetable (not LIVE)"}});
    }
  }else{
    const name=source==="bg-sofia"?"transit_next_sofia_departures":"transit_next_rail_departures";
    const boards=await getProtectedBoard(name,{p_stop_id:stopId,p_date:today});
    for(const board of boards){
      const bd=String(board.service_date||"");
      if(!/^\d{4}-\d{2}-\d{2}$/.test(bd))continue;
      const diff=dayDiff(today,bd);
      if(Math.abs(diff)>2)continue;
      for(const item of Array.isArray(board.payload)?board.payload:[]){
        const sec=Number(item?.departureSecs);
        if(!Number.isFinite(sec)||sec<0||sec>172800)continue;
        const delta=sec-(diff*86400+clock.seconds);
        if(delta< -120||delta>10800)continue;
        const t=minutesOf(sec);
        ranked.push({delta,value:{id:source+":"+stopId+":"+String(item.tripId||"").slice(0,100)+":"+bd+":"+sec,
          line:String(item.line||"—").slice(0,80),direction:String(item.direction||"—").slice(0,140),
          mode:String(item.mode||(source==="de-rail"?"train":"bus")).slice(0,20),
          localTime:t,plannedLocalTime:t,realtime:false,cancelled:false,
          quality:"scheduled",status:"scheduled",providerId,
          provider:source==="bg-sofia"?"Sofia Traffic official GTFS":"GTFS.de official rail GTFS"}});
      }
    }
  }
  ranked.sort((a,b)=>a.delta-b.delta||a.value.id.localeCompare(b.value.id));
  return {ok:true,source,quality:"scheduled",departures:ranked.slice(offset,offset+limit).map(x=>x.value),
    offset,pageSize:limit,nextOffset:ranked.length>offset+limit?offset+limit:null,generatedAt:new Date().toISOString()};
}

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:CORS});
  if(req.method!=="POST")return OUT({ok:false,error:"Method not allowed"},405);
  try {
    await authorize(req);
    const d=await req.json().catch(()=>null);
    if(d?.action==="departures")return OUT(await getScheduledDepartures(d));
    if(d?.action!=="nearby")throw new Fault(400,"Unsupported action");
    const lat=Number(d.lat),lon=Number(d.lon);
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat < -90||lat > 90||lon < -180||lon > 180)
      throw new Fault(400,"Invalid coordinates");
    const source=String(d.source??"all");
    if(!["all","mk-rail","bg-sofia","de-rail","balkan"].includes(source))throw new Fault(400,"Unsupported transit source");
    const limit=boundedInt(d.pageSize,100,1,100);
    const offset=boundedInt(d.offset,0,0,50000);
    const radius=boundedInt(d.radiusM,10000,500,25000);
    if(source==="de-rail"){
      // Empty (feed expired) or failed: the old platform table answers as before.
      const stations=await deRailPage(lat,lon,radius,limit,offset).catch(()=>[] as any[]);
      if(stations.length)return OUT({ok:true,source,quality:"scheduled",stops:stations,pageSize:limit,offset,
        nextOffset:stations.length===limit?offset+limit:null,generatedAt:new Date().toISOString()});
    }
    let rows=source==="balkan"?await balkanPage(lat,lon,radius,limit,offset)
    :await getRows({p_lat:lat,p_lon:lon,p_radius_m:radius,p_limit:limit,p_offset:offset,p_source:source});
    if(source==="all"){
      // FIX45: generic feeds (European rail, Balkan) are merged in, not only used when the main source is empty.
      try{const extra=await balkanPage(lat,lon,radius,limit,offset);rows=rows.length?mergeNearby(rows,extra,limit):extra}catch(_ignored){/* Old result stays usable */ }
    }
    return OUT({ok:true,source,quality:"scheduled",stops:rows,pageSize:limit,offset,
      nextOffset:rows.length===limit?offset+limit:null,generatedAt:new Date().toISOString()});
  } catch(e) {
    return OUT({ok:false,error:e instanceof Fault?e.message:"Transit temporarily unavailable"},
      e instanceof Fault?e.status:503);
  }
});

