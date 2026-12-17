// lifedashpro-nakordoni-dev · LDP_NEXT_FIX62
// Developer-only proxy to the Nakordoni API for the in-app Road Explorer.
// Copy of lifedashpro-nakordoni-test (admin function stays unchanged); ONLY the auth differs:
//  - caller must send a real user session JWT; it is verified server-side (auth/v1/user with the anon key)
//  - the verified user id must be in the server secret NAKORDONI_DEV_USER_IDS (comma separated UUIDs)
//  - client-supplied user ids are never trusted
//  - persistent per-user limits (consume_user_rate_limit): 20/min and 300/day, under the 1,000/day Explorer plan
// NAKORDONI_API_KEY stays a server secret. Data by nakordoni.eu.
const modes={"usage":"v2/account/usage","status":"v1/data/status","checkpoints":"v1/data/checkpoints","search":"v1/data/search","queue":"v1/data/queue","forecast":"v1/data/forecast","alternatives":"v1/data/alternatives","update-info":"v1/data/update-info","road-conditions":"v1/data/road-conditions","fuel":"v1/data/fuel","fuel-cities":"v1/data/fuel-cities","fuel-stations":"v2/data/fuel-stations","fuel-cheapest":"v2/data/fuel-cheapest","truck-parkings":"v2/data/truck-parkings","pois":"v1/data/pois","vignettes":"v2/data/vignettes","truck-bans":"v1/data/truck-bans","weather":"v1/data/weather","internet-points":"v2/data/internet-points","travel-matrix":"v1/data/travel-matrix"};
const CORS={"access-control-allow-origin":"*","access-control-allow-headers":"authorization,apikey,content-type,x-client-info","access-control-allow-methods":"POST,OPTIONS"};
const reply=(x:unknown,status=200)=>Response.json(x,{status,headers:{...CORS,"Cache-Control":"no-store"}});
function anonKey(){const legacy=Deno.env.get("SUPABASE_ANON_KEY");if(legacy)return legacy;try{const o=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}");return String(o.default||Object.values(o)[0]||"")}catch{return ""}}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function limit(base:string,h:Record<string,string>,bucket:string,n:number,win:number){
  const r=await fetch(base+"/rest/v1/rpc/consume_user_rate_limit",{method:"POST",headers:{...h,"content-type":"application/json"},body:JSON.stringify({p_bucket:bucket,p_limit:n,p_window_seconds:win}),signal:AbortSignal.timeout(4500)});
  if(!r.ok)return "unavailable";const j=await r.json().catch(()=>null);return (Array.isArray(j)?j[0]:j)?.allowed===true?"ok":"limited";
}
Deno.serve(async(req)=>{
if(req.method==="OPTIONS")return new Response("ok",{headers:CORS});
if(req.method!=="POST")return reply({error:"Use POST"},405);
// ── auth: verified user session + exact allowlist, BEFORE any upstream request ──
const token=/^Bearer\s+(\S+)$/i.exec(req.headers.get("Authorization")||"")?.[1]||"";
const base=Deno.env.get("SUPABASE_URL")||"",k=anonKey();
if(!token||token.startsWith("sb_")||!base||!k)return reply({error:"Signed-in developer session required"},401);
const h={apikey:k,authorization:"Bearer "+token};
let uid="";
try{const u=await fetch(base+"/auth/v1/user",{headers:h,signal:AbortSignal.timeout(4500)});if(u.ok)uid=String((await u.json())?.id||"")}catch{/* invalid */}
if(!UUID.test(uid))return reply({error:"Invalid user session"},401);
const allow=(Deno.env.get("NAKORDONI_DEV_USER_IDS")||"").split(",").map(s=>s.trim().toLowerCase()).filter(s=>UUID.test(s));
if(!allow.length)return reply({error:"Developer allowlist not configured (NAKORDONI_DEV_USER_IDS)"},403);
if(!allow.includes(uid.toLowerCase()))return reply({error:"Developer access only"},403);
const m1=await limit(base,h,"nakordoni-dev-min",20,60);if(m1!=="ok")return reply({error:m1==="limited"?"Too many requests (20/min)":"Rate limiting unavailable"},m1==="limited"?429:503);
const key=Deno.env.get("NAKORDONI_API_KEY");
if(!key)return reply({error:"Missing NAKORDONI_API_KEY"},503);
try{
const b=await req.json(); const mode=String(b.mode??"usage");
if(!Object.hasOwn(modes,mode))return reply({error:"Unknown mode",modes:Object.keys(modes)},400);
// the account usage endpoint is not metered upstream, so it does not count against the daily cap
if(mode!=="usage"){const d=await limit(base,h,"nakordoni-dev-day",300,86400);if(d!=="ok")return reply({error:d==="limited"?"Daily developer cap reached (300/day)":"Rate limiting unavailable"},d==="limited"?429:503);}
const url=new URL("https://nakordoni.eu/api/"+modes[mode as keyof typeof modes]);
const allowed=["country","city","fuel_type","ppid","name","lat","lon","lng","type","lang","prediction_steps","crossing_type","origin_lat","origin_lon","dest","radius","radius_km","mode"];
for(const p of allowed){if(p==="mode")continue;const v=b[p];if(v!==undefined&&v!==null){if(!["string","number"].includes(typeof v)||String(v).length>200)return reply({error:"Invalid "+p},400);url.searchParams.set(p,String(v));}}
if(["fuel-stations","fuel-cheapest","truck-parkings","pois","internet-points"].includes(mode)){const r=Number(b.radius_km??b.radius??20);if(!Number.isFinite(r)||r<1||r>25)return reply({error:"Radius 1–25 km"},400);url.searchParams.delete("radius");url.searchParams.delete("radius_km");url.searchParams.set(["fuel-stations","fuel-cheapest"].includes(mode)?"radius_km":"radius",String(r));}
if(mode==="forecast"&&!url.searchParams.has("prediction_steps"))url.searchParams.set("prediction_steps","24");
const t0=Date.now();
const res=await fetch(url,{headers:{Authorization:"Bearer "+key,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)});
const raw=await res.text();let data;try{data=JSON.parse(raw)}catch{data={error:"Non-JSON upstream response"}}
return reply({source:"https://nakordoni.eu",attribution:"Data by nakordoni.eu",mode,upstream_status:res.status,ms:Date.now()-t0,data},res.ok?200:res.status);
}catch{return reply({error:"Request failed or invalid JSON"},502);}
});
