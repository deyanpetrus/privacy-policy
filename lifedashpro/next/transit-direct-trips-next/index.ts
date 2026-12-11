// LDP_NEXT_FIX51: direct trains/buses between two points from LifeDashPro's own imported timetables
// (transit_next.balkan_* tables, licensed GTFS feeds). SCHEDULED only, never LIVE.
// LDP_NEXT_FIX58: action "board" = next intercity / regional departures near one point (rail + intercity bus feeds).
const CORS={"access-control-allow-origin":"*","access-control-allow-headers":"authorization,apikey,content-type,x-client-info","access-control-allow-methods":"POST,OPTIONS"};
const out=(v:unknown,s=200)=>Response.json(v,{status:s,headers:{...CORS,"cache-control":"no-store"}});
class Fault extends Error{constructor(public status:number,message:string){super(message)}}
const RPC="https://gnqtngtuzbxohgwgvmpb.supabase.co/rest/v1/rpc/transit_next_direct_trips_v1";
const RPC_BOARD="https://gnqtngtuzbxohgwgvmpb.supabase.co/rest/v1/rpc/transit_next_intercity_board_v1";
const TZ:Record<string,string>={RO:"Europe/Bucharest",BG:"Europe/Sofia",GR:"Europe/Athens",FI:"Europe/Helsinki",EE:"Europe/Tallinn",LV:"Europe/Riga",LT:"Europe/Vilnius",TR:"Europe/Istanbul",GB:"Europe/London",IE:"Europe/Dublin",PT:"Europe/Lisbon",
  MK:"Europe/Skopje",RS:"Europe/Belgrade",AL:"Europe/Tirane",ME:"Europe/Podgorica",BA:"Europe/Sarajevo",XK:"Europe/Belgrade",HR:"Europe/Zagreb",SI:"Europe/Ljubljana"};
const tzFor=(cc:string)=>TZ[String(cc||"").toUpperCase()]||"Europe/Berlin";
const base=()=>Deno.env.get("SUPABASE_URL")||"";
function key(){const legacy=Deno.env.get("SUPABASE_ANON_KEY");if(legacy)return legacy;try{const o=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}");return String(o.default||Object.values(o)[0]||"")}catch{return ""}}
async function authorize(req:Request){
  const jwt=/^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization")||"")?.[1]||"",k=key();
  if(!jwt||jwt.startsWith("sb_")||!k||!base())throw new Fault(401,"Signed-in account required");
  const h={apikey:k,authorization:"Bearer "+jwt};
  const u=await fetch(base()+"/auth/v1/user",{headers:h,signal:AbortSignal.timeout(4500)});
  if(!u.ok||!(await u.json().catch(()=>null))?.id)throw new Fault(401,"Invalid user session");
  const l=await fetch(base()+"/rest/v1/rpc/consume_user_rate_limit",{method:"POST",headers:{...h,"content-type":"application/json"},body:JSON.stringify({p_bucket:"transit-direct-trips-next",p_limit:20,p_window_seconds:60}),signal:AbortSignal.timeout(4500)});
  if(!l.ok)throw new Fault(503,"Rate limiting unavailable");
  const r=await l.json().catch(()=>null);if((Array.isArray(r)?r[0]:r)?.allowed!==true)throw new Fault(429,"Too many requests");
}
/** offset (ms) of tz at instant t */
function offsetMs(t:number,tz:string){const p=Object.fromEntries(new Intl.DateTimeFormat("en-US",{timeZone:tz,hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"}).formatToParts(new Date(t)).map(x=>[x.type,x.value]));
  return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second)-t;}
function localParts(t:number,tz:string){const o=offsetMs(t,tz),l=new Date(t+o);return{date:l.toISOString().slice(0,10),secs:l.getUTCHours()*3600+l.getUTCMinutes()*60+l.getUTCSeconds()}}
/** service date + seconds after local midnight (GTFS, may exceed 24h) -> ISO UTC */
function toIso(date:string,secs:number,tz:string){const [y,m,d]=date.split("-").map(Number);const guess=Date.UTC(y,m-1,d,0,0,0)+secs*1000;let t=guess-offsetMs(guess,tz);t=guess-offsetMs(t,tz);return new Date(t).toISOString()}
const num=(v:unknown)=>Number.isFinite(Number(v))?Number(v):NaN;
function backendHeaders(){const s=Deno.env.get("LDP_DEDICATED_TRANSIT_SERVICE_ROLE_KEY")||"";if(!s)throw new Fault(503,"Transit backend not configured");
  const h:Record<string,string>={apikey:s,"content-type":"application/json"};if(s.startsWith("eyJ"))h.authorization="Bearer "+s;return h;}
const clip=(v:unknown,n:number)=>String(v??"").slice(0,n);
Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:CORS});
  try{
    if(req.method!=="POST")throw new Fault(405,"POST required");
    await authorize(req);
    const b=await req.json().catch(()=>null);
    if(b?.action==="board"){
      const lat=num(b?.at?.lat),lon=num(b?.at?.lon);
      if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)throw new Fault(400,"coordinates required");
      const tz=tzFor(b?.at?.countryCode);const lp=localParts(Date.now(),tz);
      const r=await fetch(RPC_BOARD,{method:"POST",headers:backendHeaders(),body:JSON.stringify({p_lat:lat,p_lon:lon,p_date:lp.date,p_after_secs:Math.max(0,lp.secs-60),p_radius_km:Math.min(15,Math.max(1,num(b?.radius_km)||6)),p_limit:Math.min(30,Math.max(1,num(b?.limit)||12))}),signal:AbortSignal.timeout(9000)});
      if(!r.ok)throw new Fault(502,"Timetable unavailable");
      const data=await r.json().catch(()=>null);const rows:any[]=Array.isArray(data?.departures)?data.departures:[];
      const departures=rows.map(x=>({feedId:clip(x.feedId,40),line:clip(x.line,80),mode:clip(x.mode,20),direction:clip(x.direction,120),stop:clip(x.stop,120),
        stopLat:num(x.stopLat),stopLon:num(x.stopLon),platform:x.platform?clip(x.platform,12):undefined,departure:toIso(String(x.serviceDate),Number(x.departureSecs),tzFor(x.country)),attribution:clip(x.attribution||x.feedId,200)}));
      return out({ok:true,scheduledOnly:true,departures});
    }
    const oLat=num(b?.from?.lat),oLon=num(b?.from?.lon),dLat=num(b?.to?.lat),dLon=num(b?.to?.lon);
    if(![oLat,oLon,dLat,dLon].every(Number.isFinite)||Math.abs(oLat)>90||Math.abs(dLat)>90)throw new Fault(400,"from/to coordinates required");
    const depMs=Date.parse(String(b?.departure||""))||Date.now();
    const tz=tzFor(b?.from?.countryCode);const lp=localParts(depMs,tz);
    const r=await fetch(RPC,{method:"POST",headers:backendHeaders(),body:JSON.stringify({o_lat:oLat,o_lon:oLon,d_lat:dLat,d_lon:dLon,p_date:lp.date,p_after_secs:Math.max(0,lp.secs-120),p_radius_km:Math.min(6,Math.max(1,num(b?.radius_km)||4)),p_limit:6}),signal:AbortSignal.timeout(9000)});
    if(!r.ok)throw new Fault(502,"Timetable unavailable");
    const data=await r.json().catch(()=>null);const rows:any[]=Array.isArray(data?.trips)?data.trips:[];
    const trips=rows.map(x=>{const ftz=tzFor(x.country);const dep=toIso(String(x.serviceDate),Number(x.departureSecs),ftz),arr=toIso(String(x.serviceDate),Number(x.arrivalSecs),ftz);
      return{feedId:String(x.feedId),line:String(x.line||"").slice(0,60),mode:String(x.mode||""),direction:String(x.direction||"").slice(0,120),fromStop:String(x.fromStop||"").slice(0,120),toStop:String(x.toStop||"").slice(0,120),
        platform:x.platform?String(x.platform).slice(0,12):undefined,departure:dep,arrival:arr,attribution:String(x.attribution||x.feedId).slice(0,200)}}).filter(x=>Date.parse(x.arrival)>Date.parse(x.departure));
    return out({ok:true,scheduledOnly:true,trips});
  }catch(e){return out({ok:false,error:e instanceof Fault?e.message:"Unavailable"},e instanceof Fault?e.status:503)}
});
export {};
