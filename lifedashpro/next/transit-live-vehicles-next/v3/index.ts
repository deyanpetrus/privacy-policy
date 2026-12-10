import GtfsRealtimeBindings from "npm:gtfs-realtime-bindings@1.1.1";
// LDP_NEXT_FIX49: generic live vehicles near a point, from keyless GTFS-RT feeds discovered via Mobility Database.
// Only feeds with an open licence (or explicitly verified ones) are served. Payloads are cached 30 s per feed.
const CORS={"access-control-allow-origin":"*","access-control-allow-headers":"authorization,apikey,content-type,x-client-info","access-control-allow-methods":"POST,OPTIONS"};
const out=(v:unknown,s=200)=>Response.json(v,{status:s,headers:{...CORS,"cache-control":"no-store"}});
class Fault extends Error{constructor(public status:number,message:string){super(message)}}
const RPC="https://gnqtngtuzbxohgwgvmpb.supabase.co/rest/v1/rpc/transit_next_rt_vehicle_feeds_near_v1";
const OPEN_LICENSE=/^(etalab-2\.0|ODbL-1\.0|NLOD-2\.0|CC0-1\.0|CC-BY-4\.0|CC-BY-SA-4\.0|DL-DE-BY-2\.0|DL-DE-ZERO-2\.0)$/i;
// Verified manually (licence published by the operator):
const VERIFIED:Record<string,string>={"mdb-2847":"© Sofia Municipality / Sofia Traffic, CC BY 4.0","mdb-3229":"© Helsinki Region Transport (HSL), CC BY 4.0"};
const base=()=>Deno.env.get("SUPABASE_URL")||"";
function key(kind:"public"|"secret"){const legacy=Deno.env.get(kind==="public"?"SUPABASE_ANON_KEY":"SUPABASE_SERVICE_ROLE_KEY");if(legacy)return legacy;try{const o=JSON.parse(Deno.env.get(kind==="public"?"SUPABASE_PUBLISHABLE_KEYS":"SUPABASE_SECRET_KEYS")||"{}");return String(o.default||Object.values(o)[0]||"")}catch{return ""}}
const num=(v:unknown)=>v===undefined||v===null?null:Number.isFinite(Number(v))?Number(v):null;
const txt=(v:unknown,k=100)=>typeof v==="string"?v.slice(0,k):"";
async function authorize(req:Request){
  const jwt=/^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization")||"")?.[1]||"",k=key("public");
  if(!jwt||jwt.startsWith("sb_")||!k||!base())throw new Fault(401,"Signed-in account required");
  const h={apikey:k,authorization:"Bearer "+jwt};
  const u=await fetch(base()+"/auth/v1/user",{headers:h,signal:AbortSignal.timeout(4500)});
  if(!u.ok||!(await u.json().catch(()=>null))?.id)throw new Fault(401,"Invalid user session");
  const l=await fetch(base()+"/rest/v1/rpc/consume_user_rate_limit",{method:"POST",headers:{...h,"content-type":"application/json"},body:JSON.stringify({p_bucket:"transit-live-vehicles-next",p_limit:12,p_window_seconds:60}),signal:AbortSignal.timeout(4500)});
  if(!l.ok)throw new Fault(503,"Rate limiting unavailable");
  const r=await l.json().catch(()=>null);if((Array.isArray(r)?r[0]:r)?.allowed!==true)throw new Fault(429,"Too many requests");
}
async function feedsNear(lat:number,lon:number){
  const s=Deno.env.get("LDP_DEDICATED_TRANSIT_SERVICE_ROLE_KEY")||"";if(!s)throw new Fault(503,"Transit backend not configured");
  const h:Record<string,string>={apikey:s,"content-type":"application/json"};if(s.startsWith("eyJ"))h.authorization="Bearer "+s;
  const r=await fetch(RPC,{method:"POST",headers:h,body:JSON.stringify({p_lat:lat,p_lon:lon,p_limit:3}),signal:AbortSignal.timeout(6000)});
  if(!r.ok)throw new Fault(503,"Catalogue unavailable");const rows=await r.json().catch(()=>null);return Array.isArray(rows)?rows:[];
}
async function cacheRead(k:string){const s=key("secret");const r=await fetch(base()+"/rest/v1/next_transit_regional_cache_v1?select=payload,expires_at&cache_key=eq."+encodeURIComponent(k),{headers:{apikey:s,authorization:"Bearer "+s},signal:AbortSignal.timeout(3000)}).catch(()=>null);if(!r?.ok)return null;const x=(await r.json().catch(()=>[]))?.[0];return x&&Date.parse(x.expires_at)>Date.now()?x.payload:null}
async function cacheWrite(k:string,country:string,src:string,payload:unknown){const s=key("secret"),now=Date.now();await fetch(base()+"/rest/v1/next_transit_regional_cache_v1?on_conflict=cache_key",{method:"POST",headers:{apikey:s,authorization:"Bearer "+s,"content-type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({cache_key:k,country,source_id:src,payload,fetched_at:new Date(now).toISOString(),expires_at:new Date(now+12000).toISOString()}),signal:AbortSignal.timeout(3000)}).catch(()=>null)}
// LDP_NEXT_FIX52: public line number + route name from routes.txt (weekly GitHub job -> transit_next.rt_route_names_v1)
async function attachNames(feedId:string,vs:any[]){
  const ids=[...new Set(vs.map(v=>v.route_id).filter(Boolean))].slice(0,300);if(!ids.length)return;
  const s=Deno.env.get("LDP_DEDICATED_TRANSIT_SERVICE_ROLE_KEY")||"";if(!s)return;
  const h:Record<string,string>={apikey:s,"content-type":"application/json"};if(s.startsWith("eyJ"))h.authorization="Bearer "+s;
  try{const r=await fetch("https://gnqtngtuzbxohgwgvmpb.supabase.co/rest/v1/rpc/transit_next_rt_route_names_v1",{method:"POST",headers:h,body:JSON.stringify({p_feed:feedId,p_routes:ids}),signal:AbortSignal.timeout(4000)});
    if(!r.ok)return;const rows=await r.json().catch(()=>[]);if(!Array.isArray(rows))return;
    const m=new Map(rows.map((x:any)=>[String(x.route_id),x]));
    for(const v of vs){const x:any=m.get(String(v.route_id));if(x){v.route_short=x.short_name||undefined;v.route_long=x.long_name||undefined;v.route_type=typeof x.route_type==="number"?x.route_type:null}}
  }catch{}
}
function dist(a:number,b:number,c:number,d:number){const R=6371,x=(c-a)*Math.PI/180,y=(d-b)*Math.PI/180;const h=Math.sin(x/2)**2+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)**2;return 2*R*Math.asin(Math.sqrt(h))}
async function loadFeed(f:any){
  const ck="LIVEVP49:"+f.feed_id;const hit=await cacheRead(ck);if(hit)return hit;
  const r=await fetch(f.producer_url,{headers:{accept:"application/x-protobuf","user-agent":"LifeDashPro-NEXT/1.0"},signal:AbortSignal.timeout(9000)});
  if(!r.ok)throw new Error("HTTP "+r.status);
  if(Number(r.headers.get("content-length")||0)>12e6)throw new Error("too large");
  const b=new Uint8Array(await r.arrayBuffer());if(b.length>12e6)throw new Error("too large");
  const pb:any=GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(b);
  const stamp=num(pb.header?.timestamp),age=stamp===null?null:Math.floor(Date.now()/1000)-stamp;
  if(age===null||age>900||age<-300)throw new Error("stale");
  const v:any[]=[];
  for(const e of pb.entity||[]){const x=e.vehicle;if(!x?.position)continue;const lat=num(x.position.latitude),lon=num(x.position.longitude);if(lat===null||lon===null||(lat===0&&lon===0))continue;
    v.push({id:txt(x.vehicle?.id||e.id,80),label:txt(x.vehicle?.label,40),route_id:txt(x.trip?.routeId,80),trip_id:txt(x.trip?.tripId,100),lat,lon,bearing:num(x.position.bearing),speed_mps:num(x.position.speed),timestamp_epoch:num(x.timestamp)});
    if(v.length>=6000)break}
  const payload={feed_timestamp_epoch:stamp,vehicles:v};await cacheWrite(ck,f.country_code,f.feed_id,payload);return payload;
}
Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:CORS});
  try{
    if(req.method!=="POST")throw new Fault(405,"POST required");
    await authorize(req);
    const q=await req.json().catch(()=>null);const lat=Number(q?.lat),lon=Number(q?.lon);
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)throw new Fault(400,"lat/lon required");
    const radius=Math.max(0.5,Math.min(8,Number(q?.radius_km)||3)),limit=Math.max(10,Math.min(200,Math.trunc(Number(q?.limit)||120)));
    const feeds=await feedsNear(lat,lon);const sources:any[]=[];let vehicles:any[]=[];
    for(const f of feeds){
      const lic=String(f.license_id||""),verified=VERIFIED[f.feed_id];
      const src={feed_id:f.feed_id,provider:txt(f.provider,140),country:f.country_code,license:verified?"verified":lic||null,attribution:verified||(txt(f.provider,140)+(lic?" — "+lic:"")),status:"ok"};
      if(!verified&&!OPEN_LICENSE.test(lic)){src.status="license_unverified";sources.push(src);continue}
      try{const p:any=await loadFeed(f);
        const near=p.vehicles.map((v:any)=>({...v,distance_km:Math.round(dist(lat,lon,v.lat,v.lon)*100)/100,feed_id:f.feed_id})).filter((v:any)=>v.distance_km<=radius);
        await attachNames(f.feed_id,near);
        vehicles=vehicles.concat(near);(src as any).feed_timestamp_epoch=p.feed_timestamp_epoch;(src as any).count=near.length;
      }catch(e){src.status="unavailable";(src as any).reason=e instanceof Error?e.message.slice(0,60):"error"}
      sources.push(src);
    }
    vehicles.sort((a,b)=>a.distance_km-b.distance_km);
    return out({ok:true,lat,lon,radius_km:radius,count:Math.min(vehicles.length,limit),vehicles:vehicles.slice(0,limit),sources,
      notice:sources.length?"Positions from official open GTFS-RT feeds; may lag up to a few minutes.":"No open live-vehicle feed covers this area."});
  }catch(e){return out({ok:false,error:e instanceof Fault?e.message:"Live vehicles unavailable"},e instanceof Fault?e.status:503)}
});
export {};
