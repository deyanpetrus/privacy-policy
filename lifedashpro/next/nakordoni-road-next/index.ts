import { acctKey, authorize, CAPKEY, geoKey, PAUSEKEY, providerHeaders, sha, svc } from "./auth.ts";
// LifeDashPro. Keep the existing user and short-lived diagnostic checks.
import {type Row, CODES, country, validId, adjacent, array, catalog, directions, queueReply, roadData, snapshot, reference} from "./info.ts";
import {ERC,GEO,GEO_CREDIT,HOUR,sameDay,readERC,coord,dist,locationRows,nkFuel,storable} from "./fuel.ts";
const CORS={"access-control-allow-origin":"*","access-control-allow-headers":"authorization,apikey,content-type,x-client-info,x-ldp-probe","access-control-allow-methods":"POST,OPTIONS"};
const reply=(x:unknown,status=200)=>Response.json(x,{status,headers:{...CORS,"Cache-Control":"no-store"}});
// Narrow the four configured markets further if the active account returns fewer approvals.
// LDP_NEXT_FIX94: the free plan gives 200 border calls and 1000 list calls a day. 150 here leaves room for the developer function.
// Other countries never reach upstream.
const DAILY_CAP=150;
const ALLOWED=(Deno.env.get("NAKORDONI_COUNTRIES")||"RS,MK,AL,BA").split(",").map(x=>x.trim().toUpperCase()).filter(x=>Object.hasOwn(CODES,x));
const MODES:Record<string,[string,number]>={
  "status":["v1/data/status",600],
  "road-overview":["local",0],
  "usage":["v2/account/usage",60],
  "checkpoints":["v1/data/checkpoints",21600],
  "search":["v1/data/search",86400],
  "queue":["v1/data/queue",600],
  "border":["v5/data/border",900],
  "alternatives":["v1/data/alternatives",900],
  "update-info":["v1/data/update-info",600],
  "road-conditions":["v2/data/road-conditions",600],
  "fuel":["v1/data/fuel",43200],
  "fuel-cities":["v1/data/fuel-cities",43200],
  "fuel-stations":["v2/data/fuel-stations",21600],
  "fuel-cheapest":["v2/data/fuel-cheapest",21600],
  "vignettes":["v2/data/vignettes",86400],
  "truck-bans":["v1/data/truck-bans",21600],
  "pois":["v1/data/pois",86400],
  "truck-parkings":["v2/data/truck-parkings",21600],
  "day-stats":["v1/data/day-stats",21600],
};
const PARAMS=["country","city","fuel_type","ppid","name","lat","lon","type","lang","crossing_type","origin_lat","origin_lon","dest"];
function env(n:string){return Deno.env.get(n)||""}
function round(v:unknown,step:number){const n=Number(v);return Number.isFinite(n)?(Math.round(n/step)*step).toFixed(3):undefined}


const source="https://nakordoni.eu",attribution="Data by nakordoni.eu";
const db=env("SUPABASE_URL")+"/rest/v1/";
const api=source+"/api/";
type Cache={mode:string,cache_key:string,payload:Row,fetched_at:string,expires_at:string};
type Result={status:number;value:Row};
const result=(value:Row,status=200):Result=>({value,status});
function err(error:string,status=400,more:Row={}):Result{return result({ok:false,error,...more},status)}
const daily=()=>err("Daily data budget reached",429,{budget:true,reason:"daily_budget_reached",reset_at:new Date((Math.floor(Date.now()/86400000)+1)*86400000).toISOString()});
const valid=(hit?:Cache|null)=>!!hit&&Date.parse(hit.expires_at)>Date.now();
const requests=new Map<string,Promise<Result>>();
async function single(key:string,fn:()=>Promise<Result>){
 const prev=requests.get(key);if(prev)return prev;
 const p=fn();requests.set(key,p);
 try{return await p}finally{requests.delete(key)}
}
async function rest(path:string,headers={},extra:RequestInit={}){
 return await fetch(db+path,{...extra,headers:{...svc(),...headers},signal:AbortSignal.timeout(4800)});
}
async function read(path:string):Promise<Row[]>{
 const r=await rest(path);if(!r.ok)throw Error("storage");return array(await r.json());
}
const select="nakordoni_cache_v1?select=cache_key,mode,fetched_at,expires_at,payload&";
async function get(k:string):Promise<Cache|undefined>{
 return (await read(select+"cache_key=eq."+encodeURIComponent(k)+"&limit=1"))[0] as Cache|undefined;
}
async function put(k:string,mode:string,payload:unknown,fetched:number,until:number){
 if(until<=fetched||!Number.isFinite(until)||JSON.stringify(payload).length>1800000)return;
 const body=JSON.stringify({cache_key:k,mode,payload,fetched_at:new Date(fetched).toISOString(),expires_at:new Date(until).toISOString()});
 await rest("nakordoni_cache_v1?on_conflict=cache_key",{Prefer:"resolution=merge-duplicates,return=minimal"},
  {method:"POST",body}).catch(()=>null);
}
async function active(kinds:string[],limit=45){
 const rows=await read(select+"mode=in.("+kinds.join(",")+")&expires_at=gt."+encodeURIComponent(new Date().toISOString())+
  "&order=fetched_at.desc&limit="+limit);
 return (rows as Cache[]).filter(valid);
}
async function quota(){
 const day=new Date().toISOString().slice(0,10);
 const row=(await read("nakordoni_budget_v1?select=calls&day=eq."+day+"&limit=1"))[0];
 return Number(row?.calls||0);
}
function langOf(b:Row){const l=String(b.lang??"en").toLowerCase();if(!/^[a-z]{2}$/.test(l))throw Error("invalid_language");return l}
function build(mode:string,b:Row,cc:string,lang:string){
 const url=new URL(api+MODES[mode][0]);
 const p:Record<string,string>={};
 for(const k of PARAMS){const v=b[k];if(v===undefined||v===null||v==="")continue;
   if(!["string","number"].includes(typeof v)||String(v).length>120)throw Error("invalid_parameter");p[k]=String(v)}
 if(b.lng!=null&&!p.lon)p.lon=String(b.lng);
 const type=({car:4,bus:6,pedestrian:7,truck:9,"4":4,"6":6,"7":7,"8":9,"9":9} as Record<string,number>)[String(b.vehicle??b.crossing_type??"car").toLowerCase()];
 const dest=country(b.destination??b.dest);
 if(mode==="border"){
  if(!adjacent(cc,dest)||!Number.isInteger(type))throw Error("invalid_border_or_vehicle");
  url.pathname+="/"+CODES[cc]+"/"+CODES[dest]+"/"+type;
  url.searchParams.set("lang",lang);
 }else if(mode==="checkpoints"){
  url.searchParams.set("country",String(CODES[cc]));url.searchParams.set("lang",lang);
 }else if(["queue","road-conditions","update-info"].includes(mode)&&b.ppid){
  url.searchParams.set("lang",lang);url.searchParams.set("ppid",String(b.ppid));
 }else if(mode!=="usage"&&mode!=="status"){
  if(cc)p.country=cc;
  if(mode==="road-conditions"||["fuel-stations","fuel-cheapest","pois","truck-parkings"].includes(mode)){
   if(p.lat!==undefined||p.lon!==undefined){
    if(!p.lat||!p.lon||!Number.isFinite(+p.lat)||!Number.isFinite(+p.lon)||Math.abs(+p.lat)>90||Math.abs(+p.lon)>180)throw Error("invalid_coordinates");
    p.lat=round(p.lat,0.02)!;p.lon=round(p.lon,0.02)!;
    const r=Math.max(1,Math.min(25,Math.round(Number(b.radius_km??b.radius??10))||10));
    p[mode.startsWith("fuel-")?"radius_km":"radius"]=String(r);
    if(mode==="road-conditions"){p.lng=p.lon;delete p.lon}
   }else if(mode!=="road-conditions"&&!p.city)throw Error("city_or_coordinates_required");
   else if(p.city&&mode!=="road-conditions")p[mode.startsWith("fuel-")?"radius_km":"radius"]=String(Math.max(1,Math.min(25,Math.round(Number(b.radius_km??10))||10)));
  }
  if(mode==="fuel-stations"){
    p.limit="20";
    if(p.lat&&p.lon)delete p.city;
  }
  for(const [k,v] of Object.entries(p).sort())url.searchParams.set(k,v);
 }
 url.searchParams.sort();
 const k=mode+"|"+url.pathname+url.search;
 return {url,k,type,dest};
}
function allowedBy(raw:unknown){
 return ALLOWED.filter(c=>Array.isArray(raw)&&raw.map(x=>String(x).toUpperCase()).includes(c));
}
function retry(r:Response){
 const v=r.headers.get("retry-after")??"";
 const seconds=/^\d+$/.test(v)?Number(v):Math.ceil((Date.parse(v)-Date.now())/1000);
 return Math.max(60,Number.isFinite(seconds)?seconds:60)
}
async function provider(url:URL){
 const auth=providerHeaders();if(!auth)return err("not_configured",503);
 const r=await fetch(url,{headers:auth,redirect:"error",signal:AbortSignal.timeout(15000)});
 const j=await r.json().catch(()=>null);
 if(!r.ok||!j||j.ok===false){
  const code=typeof j?.error?.code==="string"?j.error.code:"upstream_unavailable";
  if(r.status===429){
    const sec=retry(r),now=Date.now();
    await put(PAUSEKEY,"balkan-pause",{code:code==="quota_exceeded"?code:"rate_limited"},now,now+sec*1000);
    return err(code==="quota_exceeded"?code:"rate_limited",429,{upstream_status:429,retry_after:sec});
  }
  return err(code,r.status===404?404:r.status===403?403:502,{upstream_status:r.status});
 }
 return result({ok:true,data:j.data??j,snapshot:j.snapshot??null});
}
function paused(p:Cache){
 return err(p.payload?.code==="quota_exceeded"?"quota_exceeded":"rate_limited",429,{retry_after:Math.ceil((Date.parse(p.expires_at)-Date.now())/1000)});
}
async function account(){
 return await single(acctKey,async()=>{
  const existing=await get(acctKey);
  if(existing&&valid(existing)&&Array.isArray(existing.payload?.markets?.approved))return result({ok:true,mode:"usage",cached:true,source,attribution,data:existing.payload,fetched_at:existing.fetched_at,expires_at:existing.expires_at});
  const pause=await get(PAUSEKEY);if(pause&&valid(pause))return paused(pause);
  const a=await provider(new URL(api+"v2/account/usage"));if(!a.value.ok)return a;
  const data=a.value.data,approved=data?.markets?.approved,now=Date.now();
  if(!Array.isArray(approved))return err("market_check_unavailable",503);
  await Promise.all([put(acctKey,"usage",data,now,now+60000),put(CAPKEY,"balkan-market-approval",approved,now,now+900000)]);
  return result({ok:true,mode:"usage",source,attribution,cached:false,fetched_at:new Date(now).toISOString(),expires_at:new Date(now+60000).toISOString(),data});
 });
}
function directory(list:Cache[],cc:string,lang:string,allowed:string[]){
 const matching=list.filter(t=>{
  const q=new URLSearchParams(t.cache_key.split("?")[1]||"");
  return country(q.get("country"))===cc;
 });
 const chosen=matching.find(t=>new URLSearchParams(t.cache_key.split("?")[1]).get("lang")===lang)??matching[0];
 return {chosen,rows:chosen?catalog(chosen.payload,cc,allowed).checkpoints:[]}
}
async function bulgaria(){
 // Existing LDP feed. Never send these queries to the border provider.
 try{
  const ts=encodeURIComponent(new Date().toISOString());
  const rows=await read("road_eu_v2_events?select=source_id,event_id,country,road_id,service,title,subtitle,latitude,longitude,last_seen_at,expires_at&country=eq.BG&source_id=eq.roads_bg&event_future=eq.false&expires_at=gt."+ts+"&order=last_seen_at.desc&limit=200");
  const latest=new Map<string,Row>();
  for(const p of rows){
   if(p.country!=="BG"||p.source_id!=="roads_bg"||!p.event_id||!(Date.parse(p.expires_at)>Date.now())||
     !(Date.parse(p.last_seen_at)<=Date.now())||latest.has(p.event_id))continue;
   latest.set(p.event_id,p);
  }
  return {country:"BG",label:"Road Infrastructure Agency Bulgaria — LIMA",source_url:"https://datasheet.api.bg/",
    scope:"country",state:latest.size?"available":"no_current_reports",events:[...latest.values()],partial:rows.length===200};
 }catch{return {country:"BG",state:"unavailable",events:[]}}
}

// LDP_NEXT_FIX94: the overview only read what was already saved and nobody asked for the waits, so it stayed empty.
// Now it loads the lists of crossings (6 h) and one reading per approved direction (15 min, later 40 min to keep the daily quota).
// One refresh at a time for all users (saved lease), calls one after another because the plan allows 2 per second.
// Any failure leaves the old answer.
const PAIRS=[["MK","RS"],["RS","MK"],["MK","AL"],["AL","MK"],["RS","BA"],["BA","RS"]];
const LEASE="ldp-balkan-v2|refresh";
const nap=(ms:number)=>new Promise(f=>setTimeout(f,ms));
let checkedAt=0,running:Promise<boolean>|null=null;
const single2=(f:()=>Promise<boolean>)=>running??(running=f().catch(()=>false).finally(()=>{running=null}));
async function leaseTaken(){
 const now=Date.now(),row={cache_key:LEASE,mode:"balkan-lease",payload:{},fetched_at:new Date(now).toISOString(),expires_at:new Date(now+25000).toISOString()};
 await rest("nakordoni_cache_v1?cache_key=eq."+encodeURIComponent(LEASE)+"&expires_at=lt."+encodeURIComponent(new Date(now).toISOString()),{Prefer:"return=minimal"},{method:"DELETE"});
 const r=await rest("nakordoni_cache_v1?on_conflict=cache_key",{Prefer:"resolution=ignore-duplicates,return=representation"},{method:"POST",body:JSON.stringify(row)});
 return !(r.ok&&array(await r.json().catch(()=>null)).length===1);
}
async function freshen(allowed:string[]):Promise<boolean>{
 if(Date.now()-checkedAt<60000)return false;
 const pause=await get(PAUSEKEY);if(pause&&valid(pause))return false;
 const saved=await read("nakordoni_cache_v1?select=cache_key,expires_at&mode=in.(checkpoints,border)&expires_at=gt."+encodeURIComponent(new Date().toISOString()));
 const have=new Set(saved.map(x=>String(x.cache_key)));
 const jobs:Row[]=[
  ...["MK","RS","AL","BA"].filter(c=>allowed.includes(c)).map(c=>({mode:"checkpoints",country:c,lang:"en"})),
  ...PAIRS.filter(p=>p.every(c=>allowed.includes(c))).map(([a,b])=>({mode:"border",country:a,destination:b,vehicle:"car",lang:"en"})),
 ].filter(j=>!have.has(build(j.mode,j,j.country,"en").k));
 if(!jobs.length){checkedAt=Date.now();return false;}
 if(await quota()>=DAILY_CAP)return false;
 if(await leaseTaken()){
  for(let i=0;i<8;i++){await nap(1200);if(!valid(await get(LEASE)))break;}
  return true;
 }
 try{
  for(const j of jobs){
   const r=await handle(j);
   if(r.status===429||r.status===503)break;
   if(r.value.cached===false)await nap(550);
  }
  checkedAt=Date.now();
 }finally{
  await rest("nakordoni_cache_v1?cache_key=eq."+encodeURIComponent(LEASE),{Prefer:"return=minimal"},{method:"DELETE"}).catch(()=>null);
 }
 return true;
}
async function localOverview(cc:string,dest:string,lang:string,allowed:string[],dirs:Cache[]){
 const refs=reference(cc,dest);
 const {rows,chosen}=directory(dirs,cc,lang,allowed);
 const exits=rows.filter((x:Row)=>country(x.origin)===cc&&Number(x.crossing_type)===4&&(!dest||country(x.destination)===dest));
 const departures=exits.map((x:Row)=>({key:x.ppid,name:x.name,from:cc,to:country(x.destination),
   status:Number(x.status),wait_min:null as number|null,reading:null as Row|null,source:"nakordoni.eu"}));
 const events=new Map<string,Row>();
 const seen=departures.length?await active(["queue","road-conditions","balkan-road-conditions","border","balkan-border"],80):[];
 const now=Date.now();
 for(const hit of seen){
   const q=new URLSearchParams(hit.cache_key.split("?")[1]||""),id=q.get("ppid")||"";
   const matches=departures.filter(d=>d.key===id);
   if(hit.mode==="queue"&&matches.length===1&&matches[0].status===1){
     const x=matches[0],value=snapshot(hit.payload?.snapshot,hit.fetched_at,now);
     if(value&&!x.reading){x.reading=value;x.wait_min=value.wait_min}
   }else if(hit.mode.endsWith("border")){
     const m=hit.cache_key.match(/\/data\/border\/(\d+)\/(\d+)\/4\?/);
     if(!m||country(m[1])!==cc)continue;
     const target=country(m[2]);if(!adjacent(cc,target))continue;
     const answer=directions(array(hit.payload?.checkpoints),cc,target,4,exits,now,hit.fetched_at);
     for(const p of answer.checkpoints){
       const x=departures.find(d=>d.key===p.ppid&&d.to===target);
       const value=snapshot(p,hit.fetched_at,now);
       if(x&&x.status===1&&value&&(!x.reading||Date.parse(x.reading.observed_at)<Date.parse(value.observed_at))){x.reading=value;x.wait_min=value.wait_min}
     }
   }else if(hit.mode.endsWith("road-conditions")){
     if(id&&!matches.length||!id&&country(q.get("country"))!==cc)continue;
     const d=roadData(hit.payload,cc,allowed,now,id);
     for(const e of [...d.conditions,...d.unconfirmed]){
       if(dest&&!departures.some(p=>p.key===(e.corridor_ppid||id)&&p.to===dest))continue;
       const k=e.reported_country+"|"+(e.external_id??e.id);
       if(!events.has(k))events.set(k,e);
     }
   }
 }
 const list=[...events.values()];
 const bg=cc==="BG"||cc==="MK"&&dest==="BG"?await bulgaria():null;
 return result({ok:true,mode:"road-overview",country:cc,destination:dest||null,upstream_calls:0,
   generated_at:new Date().toISOString(),data:{departures,reference_crossings:refs.crossings,
   notices:refs.notices,official_links:refs.links,approach_reports:list.filter(p=>p.eligible_for_alert),
   unconfirmed:list.filter(p=>!p.eligible_for_alert),bulgaria:bg,
   directory_fetched_at:chosen?.fetched_at??null,directory_expires_at:chosen?.expires_at??null,
   direction_coverage:[...new Set([...(dest?[dest]:[]),...departures.map(x=>x.to),...refs.crossings.map(x=>x.to)])].map(to=>({
      from:cc,to,configured:ALLOWED.includes(cc)&&ALLOWED.includes(to)&&adjacent(cc,to),
      directory_count:departures.filter(d=>d.to===to).length,reading_count:departures.filter(d=>d.to===to&&d.wait_min!==null).length,
      reference_count:refs.crossings.filter(d=>d.to===to).length,
      wait_source:!adjacent(cc,to)?"outside_configured_markets":!allowed.includes(to)||!allowed.includes(cc)?"not_approved":!chosen?"directory_unavailable":"directory"
   })),
   scope:"country_not_route",coverage:"partial",attribution:departures.length||list.length?attribution:null}});
}
function render(mode:string,cc:string,dest:string,type:number,id:string,known:Row[],allowed:string[],hit:Cache,cached:boolean,b:Row){
 const data=hit.payload;const now=Date.now();
 const point=id?known.find(p=>p.ppid===id):null;
 const meta={ok:true,source,attribution,mode,country:cc,ppid:id||undefined,
   direction:point?{from:country(point.origin),to:country(point.destination),crossing_type:point.crossing_type}:undefined,cached,fetched_at:hit.fetched_at,expires_at:hit.expires_at};
 if(mode==="checkpoints"){
  const clean=catalog(data,cc,allowed),refs=reference(cc);
  return result({...meta,data:{...clean,reference_crossings:refs.crossings,notices:refs.notices,official_links:refs.links}});
 }
 if(mode==="queue"){
   const value=queueReply(data,hit.fetched_at,now,b.section==="history");
   return result({...meta,...value});
 }
 if(mode==="border"){
  if(data?.origin!=null&&country(data.origin)!==cc||data?.destinations!=null&&(!Array.isArray(data.destinations)||data.destinations.length!==1||country(data.destinations[0])!==dest)||
     data?.crossing_type!=null&&Number(data.crossing_type)!==type)return err("direction_mismatch",502);
  return result({...meta,destination:dest,data:directions(array(data?.checkpoints??data),cc,dest,type,known,now,hit.fetched_at)});
 }
 if(mode==="road-conditions"){
   const d=roadData(data,cc,allowed,now,id);
   const p=known.find(t=>t.ppid===id);
   const refs=reference(p?country(p.origin):cc,p?country(p.destination):"");
   return result({...meta,data:{...d,scope:id?"border_approach":b.lat!=null?"radius_near_border":"country_approaches",
     official_links:refs.links,notices:id?[]:refs.notices}});
 }
 if(mode==="fuel-stations"||mode==="fuel-cheapest"){
   return result({...meta,data:nkFuel(data,cc,hit.fetched_at,now)});
 }
 if(mode==="fuel"){
   const permitted=(item:Row)=>{const a=country(item.country_code??item.country??item.iso2??item.code);return !!a&&allowed.includes(a)&&(!cc||cc===a)};
   if(Array.isArray(data))return result({...meta,data:array(data).filter(permitted)});
   if(Array.isArray(data?.data)){const a=array(data.data).filter(permitted);return result({...meta,data:{...data,data:a,count:a.length}})}
 }
 return result({...meta,data});
}
async function handle(b:Row):Promise<Result>{
 const mode=String(b?.mode??"");
 if(!Object.hasOwn(MODES,mode))return err("Unknown mode");
 if(mode==="usage")return await account();
 const inCountry=String(b.country||b.origin||"").toUpperCase(),destRaw=String(b.destination||b.dest||"").toUpperCase();
 const id=b.ppid==null?"":String(b.ppid);
 const lang=langOf(b);
 if(id&&!validId(id))return err("invalid_ppid");
 if(mode==="road-overview"&&(![...ALLOWED,"GR","BG"].includes(inCountry)||
    destRaw&&!adjacent(inCountry,destRaw)&&!(inCountry==="MK"&&["BG","GR"].includes(destRaw)||destRaw==="MK"&&["BG","GR"].includes(inCountry))))return err("unsupported_scope");
 if(mode!=="road-overview"&&inCountry&&!ALLOWED.includes(inCountry))return err("country_not_in_plan",200);
 if(b.country&&b.origin&&String(b.country).toUpperCase()!==String(b.origin).toUpperCase())return err("conflicting_origin");
 if(mode!=="road-overview"&&destRaw&&!ALLOWED.includes(country(destRaw)))return err("unsupported_destination");
 if(!inCountry&&!id&&!["status","fuel"].includes(mode))return err("country_required");
 if(["queue","day-stats","alternatives"].includes(mode)&&!id)return err("ppid_required");
 if(id&&!["queue","road-conditions","update-info","day-stats","alternatives","fuel-stations","fuel-cheapest","truck-parkings","pois","search"].includes(mode))return err("unexpected_ppid");
 if(mode==="fuel"&&!inCountry)return result({ok:true,mode,live:false,data:{info:"Избери држава и вид гориво",data:[],count:0,scope:"selection_required"}});
 if(mode==="road-conditions"&&b.area==="country"&&(id||b.lat!=null||b.lng!=null||b.lon!=null))return err("ambiguous_area");
 if(mode==="border"&&(!inCountry||!destRaw||!adjacent(inCountry,country(destRaw))))return err("select_one_destination");
 const approvals=await get(CAPKEY);
 let allowed=approvals&&valid(approvals)?allowedBy(approvals.payload):ALLOWED;
 const needsDirectory=!!id||mode==="road-overview"||mode==="update-info";
 const dirs=needsDirectory?await active(["checkpoints","balkan-checkpoints"],30):[];
 if(mode==="road-overview"){
  const changed=await single2(()=>freshen(allowed));
  return await localOverview(inCountry,destRaw,lang,allowed,changed?await active(["checkpoints","balkan-checkpoints"],30):dirs);
 }
 const known=dirs.flatMap(t=>{
    const focus=country(new URLSearchParams(t.cache_key.split("?")[1]||"").get("country"));
    return catalog(t.payload,focus,allowed).checkpoints;
 });
 const cp=id?known.find((p:Row)=>p.ppid===id):null;
 if(id&&!cp)return err("checkpoint_not_in_active_directory",200,{action:"checkpoints"});
 if(cp&&mode==="queue"&&Number(cp.status)!==1)return err("checkpoint_closed",200);
 const cc=inCountry||country(cp?.origin);
 if(cc&&!allowed.includes(cc)||destRaw&&!allowed.includes(country(destRaw)))return err("market_not_approved",200);
 if(cp&&cc!==country(cp.origin)&&cc!==country(cp.destination))return err("checkpoint_country_mismatch");
 if(cp&&destRaw&&(country(cp.origin)!==cc||country(cp.destination)!==country(destRaw)))return err("checkpoint_direction_mismatch");
 if(mode==="update-info"&&!id){
   // A country is not a ppid. Return a labelled directory report without billing a malformed request.
   const {chosen,rows}=directory(dirs,cc,lang,allowed);
   if(!chosen)return err("directory_unavailable",200,{action:"checkpoints"});
   const list=rows.filter(p=>country(p.origin)===cc&&Number(p.crossing_type)===4).map((p:Row)=>({
     name:p.name,ppid:p.ppid,from:cc,to:country(p.destination),last_observation:p.last_observation??null,
     data_quality:p.data_quality??null,status:p.status}));
   return result({ok:true,source,attribution,mode,country:cc,cached:true,fetched_at:chosen.fetched_at,expires_at:chosen.expires_at,
     data:{scope:"directory_only",info:"Список на излезни премини. За свежина на поединечен премин избери ppid.",count:list.length,checkpoints:list,live:false}});
 }
 const {url,k,type,dest}=build(mode,b,cc,lang);
 let hit=await get(k);
 if(!valid(hit)&&mode==="checkpoints"){
   const old=await get("checkpoints|/api/v1/data/checkpoints?country="+cc+"&lang="+lang);
   if(valid(old))hit=old;
 }
 if(mode==="fuel-stations"&&!valid(hit)){
   const oldURL=new URL(url);oldURL.searchParams.delete("limit");
   const old=await get(mode+"|"+oldURL.pathname+oldURL.search);
   if(old&&valid(old))hit=old;
 }
 if(hit&&valid(hit))return render(mode,cc,dest,type,id,known,allowed,hit,true,b);
 if(!Number.isInteger(DAILY_CAP)||DAILY_CAP<1)return err("invalid_budget",503);
 if(mode!=="status"&&await quota()>=DAILY_CAP){
   if(mode==="road-conditions"){
     // Expired upstream results never re-enter conditions, including during a quota pause.
     const matching=cp&&/^(tabanovce|табановце|pre[šs]evo|прешево)$/iu.test(String(cp.name));
     const ref=reference(matching?"MK":cc,matching?"RS":"");
     const notices=id&&!matching?[]:ref.notices;
     if(notices.length){
       return result({ok:true,mode,country:cc,ppid:id||undefined,source:"public_reference",cached:false,
         live:false,coverage:"notices_only",reason:"daily_budget_reached",budget:true,
         data:{info:("Објава · "+notices[0].published+" · "+notices[0].label_mk),conditions:[],
            total:0,notices,official_links:ref.links,live:false,conditions_available:false}});
     }
   }
   return daily();
 }
 const pause=await get(PAUSEKEY);if(pause&&valid(pause))return paused(pause);
 if((!approvals||!valid(approvals))&&mode!=="status"){
   const fresh=await account();
   if(!fresh.value.ok)return fresh;
   allowed=allowedBy(fresh.value.data.markets.approved);
 }
 if(mode!=="status"&&(!allowed.length||cc&&!allowed.includes(cc)||dest&&!allowed.includes(dest)||
   cp&&(!allowed.includes(country(cp.origin))||!allowed.includes(country(cp.destination)))))return err("market_not_approved",200);
 
 const answer=await single("load|"+k,async()=>{
  const existing=await get(k);
  if(existing&&valid(existing))return result({ok:true,hit:existing,cached:true});
  if(mode!=="status"){
   const g=await rest("rpc/nakordoni_budget_take",{},{method:"POST",body:JSON.stringify({p_cap:DAILY_CAP})});
   if(!g.ok)return err("budget_service_unavailable",503);
   if(await g.json()!==true)return daily();
  }
  const r=await provider(url);if(!r.value.ok)return r;
  if(r.value.data==null)return err("missing_payload",502);
  const now=Date.now();
  let payload=r.value.data;
  if(mode==="queue")payload={snapshot:r.value.snapshot,series:array(payload).filter(row=>{
    const stamp=Number(row.time)*1000;return Number(row.type_of_data)===1&&stamp<=now&&stamp>now-86400000;
  })};
  if(mode==="checkpoints")payload=catalog(payload,cc,allowed);
  let until=now+MODES[mode][1]*1000;
  if(mode==="border"&&await quota().catch(()=>0)>=90)until=now+2400000;
  if(mode==="fuel-stations"||mode==="fuel-cheapest"){
    payload=nkFuel(payload,cc,new Date(now).toISOString(),now);
    until=storable(payload,until);
  }
  if(mode==="queue"){
    // Keep only history whose source-age window includes this cache lifetime.
    payload.series=payload.series.filter((p:Row)=>Number(p.time)*1000+86400000>until);
    if(!snapshot(payload.snapshot,new Date(now).toISOString(),now))payload.snapshot=null;
  }
  const cacheable=mode!=="road-conditions"||!array(payload?.conditions).length||
    array(payload?.conditions).every(p=>/(Z|[+-]\d\d:?\d\d)$/.test(p.created_at||"")&&Date.parse(p.created_at)+86400000>until);
  if(cacheable)await put(k,mode,payload,now,until);
  return result({ok:true,cached:false,hit:{cache_key:k,mode,payload,fetched_at:new Date(now).toISOString(),expires_at:new Date(cacheable?until:now).toISOString()}});
 });
 if(!answer.value.ok)return answer;
 return render(mode,cc,dest,type,id,known,allowed,answer.value.hit,answer.value.cached,b);
}

// Separate sources. The public ERC table is a national maximum, never a station quote.
async function mkReference(){
 const key="ldp|mk-erc|v1";
 return single(key,async()=>{
  const existing=await get(key),now=Date.now();
  function response(row:Cache,cached:boolean){
   const prices=array(row.payload?.prices);
   const at=row.fetched_at;
   return result({ok:prices.length===3,country:"MK",mode:"fuel-reference",source:ERC,
    attribution:"РКЕ · Северна Македонија",fetched_at:at,expires_at:row.expires_at,cached,
    live:false,nakordoni_calls:0,data:{kind:"maximum",country:"MK",scope:"country",
     prices,verified_at:at,source_url:ERC,station_price:false,info:"Максимални цени според РКЕ"}});
  }
  if(existing&&valid(existing)&&sameDay(Date.parse(existing.fetched_at),now))return response(existing,true);
  const retryKey=key+"|pause",pause=await get(retryKey);
  const unavailable=()=>err("erc_unavailable",200,{mode:"fuel-reference",country:"MK",source:ERC,live:false,nakordoni_calls:0});
  if(valid(pause))return unavailable();
  try{
   const r=await fetch(ERC,{headers:{Accept:"text/html"},redirect:"error",signal:AbortSignal.timeout(6000)});
   if(!r.ok||!r.headers.get("content-type")?.includes("text/html")||Number(r.headers.get("content-length"))>1500000)throw Error();
   const raw=await r.text();
   const prices=raw.length<=1500000?readERC(raw):null;
   if(!prices)throw Error();
   const stamp=Date.now();
   const wall=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Skopje",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).format(new Date(stamp)).split(":").map(Number);
   const seconds=wall[0]*3600+wall[1]*60+wall[2];
   const end=stamp+Math.min(3*HOUR,1000*(seconds<300?300-seconds:86400-seconds));
   const payload={prices};
   await put(key,"ldp-erc-mk",payload,stamp,end);
   return response({mode:"ldp-erc-mk",cache_key:key,payload,fetched_at:new Date(stamp).toISOString(),
     expires_at:new Date(end).toISOString()},false);
  }catch{
   await put(retryKey,"ldp-erc-pause",{},now,now+900000);
   return unavailable();
  }
 });
}
async function geoQuery(path:"v1/geocode/search"|"v2/places",q:Record<string,string>){
 const apiKey=geoKey();
 if(!apiKey)return err("locations_provider_unavailable",200);
 const reserve=await rest("rpc/ldp_geoapify_take_next",{},{method:"POST",body:JSON.stringify({p_credits:1})});
 if(!reserve.ok||await reserve.json()!==true)return err("locations_budget_unavailable",200);
 try{
  const params=new URLSearchParams({...q,apiKey});
  const r=await fetch("https://api.geoapify.com/"+path+"?"+params,{redirect:"error",signal:AbortSignal.timeout(5300)});
  if(!r.ok)return err(r.status===429?"locations_rate_limited":"locations_unavailable",200);
  const d=await r.json();
  if(!d||typeof d!=="object")throw Error();
  return result({ok:true,data:d});
 }catch{return err("locations_unavailable",200)}
}
// No precise GPS, usernames or route shapes in the shared keys. Validate a city only when no GPS was provided.
async function mkLocations(b:Row){
 const radius=Number(b.radius_km??b.radiusKm??b.radius??10);
 if(!Number.isFinite(radius)||radius<0.25||radius>25)return err("invalid_radius",400);
 const byPoint=b.lat!=null||b.lon!=null||b.lng!=null;
 let center=coord(b.lat,b.lon??b.lng);
 if(byPoint&&!center)return err("invalid_coordinates",400);
 if(!byPoint){
  const city=typeof b.city==="string"?b.city.trim().normalize("NFC").replace(/\s+/g," "):"";
  if(!/^[\p{L}][\p{L}\p{M} .'-]{1,69}$/u.test(city))return err("city_or_coordinates_required");
  const key="ldp|mk-city|"+await sha(city.toLowerCase());
  const resolved=await single(key,async()=>{
   const saved=await get(key);
   if(saved&&valid(saved))return result({ok:true,center:saved.payload});
   const r=await geoQuery("v1/geocode/search",{text:city,type:"city",limit:"3",filter:"countrycode:mk",bias:"countrycode:none",format:"json",lang:"mk"});
   if(!r.value.ok)return r;
   const x=array(r.value.data.results).find(p=>String(p.country_code).toUpperCase()==="MK"&&p.result_type==="city"&&coord(p.lat,p.lon));
   const point=x&&coord(x.lat,x.lon);
   if(!point)return err("city_not_resolved",200);
   const t=Date.now();
   await put(key,"ldp-mk-city",point,t,t+24*HOUR);
   return result({ok:true,center:point});
  });
  if(!resolved.value.ok)return resolved;
  center=coord(resolved.value.center?.lat,resolved.value.center?.lon);
 }
 if(!center)return err("invalid_coordinates");
 const normalized={lat:Number(center.lat.toFixed(2)),lon:Number(center.lon.toFixed(2))};
 const meters=Math.min(26000,Math.ceil(radius)*1000+800);
 const key=["ldp","mk-location-v1",normalized.lat,normalized.lon,meters].join("|");
 const found=await single(key,async()=>{
  const hit=await get(key);
  if(hit&&valid(hit))return result({ok:true,cached:true,payload:hit.payload,fetched_at:hit.fetched_at,expires_at:hit.expires_at});
  const r=await geoQuery("v2/places",{categories:"service.vehicle.fuel",lang:"mk",limit:"20",
    filter:"circle:"+normalized.lon+","+normalized.lat+","+meters,
    bias:"proximity:"+normalized.lon+","+normalized.lat});
  if(!r.value.ok)return r;
  if(!Array.isArray(r.value.data.features))return err("invalid_locations_response",200);
  const stations=locationRows(r.value.data);
  const payload={stations,partial:r.value.data.features.length>=20};
  const t=Date.now(),end=t+(stations.length?6*HOUR:900000);
  await put(key,"ldp-mk-locations",payload,t,end);
  return result({ok:true,cached:false,payload,fetched_at:new Date(t).toISOString(),expires_at:new Date(end).toISOString()});
 });
 if(!found.value.ok)return found;
 const {cached,payload,fetched_at,expires_at}=found.value;
 const stations=array(payload.stations).flatMap(s=>{
   const p=coord(s.lat,s.lng);
   if(!p||s.country!=="MK")return [];
   const km=dist(center!,p);
   return km<=radius?[{...s,distance_km:Number(km.toFixed(3)),distance_basis:"straight_line"}]:[];
 }).sort((a,b)=>a.distance_km-b.distance_km);
 return result({ok:true,mode:"fuel-nearby",country:"MK",cached,fetched_at,expires_at,
   source:GEO,attribution:GEO_CREDIT,live:false,locations_only:true,
   data:{count:stations.length,stations,partial:payload.partial===true,radius_km:radius,
    center_type:byPoint?"coordinates":"city",grade_verified:false,prices_available:false,
    info:"Локации на пумпи · без поединечно потврдени цени"}});
}
async function withMKFallback(b:Row){
 const mode=String(b.mode??"");
 const mk=String(b.country??"").toUpperCase()==="MK";
 if(mode==="fuel-reference"||mode==="fuel-nearby"){
  if(!mk||b.ppid||b.origin&&String(b.origin).toUpperCase()!=="MK"||b.dest||b.destination)return err("invalid_mk_scope");
  return mode==="fuel-reference"?mkReference():mkLocations(b);
 }
 // Preserve the legacy result shape. Only label a reference as national, never as the provider's average.
 if(mode==="fuel"&&!b.ppid&&!b.origin&&!b.destination&&!b.dest&&(mk||!b.country)&&b.lat==null&&b.lon==null&&b.lng==null&&b.source!=="nakordoni"){
   const ref=await mkReference();
   if(!ref.value.ok)return ref;
   const d=ref.value.data,info="MK · РКЕ · "+d.prices.map((x:Row)=>x.label+" "+x.display).join(" · ");
   return result({...ref.value,mode,data:{info,scope:"MK_maximum",country:"MK",kind:"maximum",
     source_url:ERC,verified_at:d.verified_at,prices:d.prices,data:[],count:0}});
 }
 const nk=await handle(b);
 if(mode!=="fuel-stations"||!mk||b.ppid||b.destination||b.dest||b.origin&&String(b.origin).toUpperCase()!=="MK"||
    b.source==="nakordoni"||b.fallback===false||b.truck_friendly)return nk;
 const why=nk.value.reason??nk.value.error;
 const empty=nk.value.ok===true&&nk.value.data?.stations?.length===0;
 if(!empty&&!["daily_budget_reached","rate_limited","quota_exceeded","market_check_unavailable","upstream_unavailable"].includes(why))return nk;
 // Never change a rejected country or grade into a successful price lookup.
 if(!b.city&&b.lat==null)return nk;
 const local=await mkLocations(b).catch(()=>null);
 if(!local?.value.ok)return result({...nk.value,locations_error:local?.value.error||"locations_unavailable"},nk.status);
 return result({...local.value,mode,provider:"geoapify",fallback_reason:empty?"no_local_quotes":why,
   data:{...local.value.data,requested_grade:b.fuel_type??null}});
}

Deno.serve(async (req:Request)=>{
 try{
  if(req.method==="OPTIONS")return new Response("ok",{headers:CORS});
  if(req.method!=="POST")return reply({ok:false,error:"Use POST"},405);
  const base=env("SUPABASE_URL");if(!base)return reply({ok:false,error:"Not configured"},503);
  const who=await authorize(req,base);
  if(who==="denied")return reply({ok:false,error:"Signed-in account required"},401);
  if(who==="limited")return reply({ok:false,error:"Too many requests"},429);
  if(who==="limit-unavailable")return reply({ok:false,error:"Rate limiting unavailable"},503);
  let b:any;try{b=await req.json()}catch{return reply({ok:false,error:"Invalid JSON"},400)}
  if(!b||Array.isArray(b)||typeof b!=="object")return reply({ok:false,error:"Invalid body"},400);
  const out=await withMKFallback(b);
  return reply(out.value,out.status);
 }catch(e){
   const code=e instanceof Error?e.message:"";
   if(/^(invalid_language|invalid_parameter|invalid_border_or_vehicle|invalid_coordinates|city_or_coordinates_required)$/.test(code))
     return reply({ok:false,error:code},400);
   return reply({ok:false,error:"service_unavailable"},503);
 }
});

