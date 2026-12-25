// Sign-in, per-user limit and the headers for the database and the provider. No key is returned or logged.
function env(n:string){return Deno.env.get(n)||""}
function keyOf(kind:"public"|"secret"){const legacy=env(kind==="public"?"SUPABASE_ANON_KEY":"SUPABASE_SERVICE_ROLE_KEY");if(legacy)return legacy;try{const o=JSON.parse(env(kind==="public"?"SUPABASE_PUBLISHABLE_KEYS":"SUPABASE_SECRET_KEYS")||"{}");return String(o.default||Object.values(o)[0]||"")}catch{return ""}}
export const svc=()=>{const s=keyOf("secret");const h:Record<string,string>={apikey:s,"content-type":"application/json"};if(s.startsWith("eyJ"))h.authorization="Bearer "+s;return h};
export async function sha(t:string){const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t));return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,"0")).join("")}
export async function authorize(req:Request,base:string){
  const probe=req.headers.get("x-ldp-probe")||"";
  if(probe){const r=await fetch(base+"/rest/v1/nakordoni_probe_v1?select=expires_at&token_sha=eq."+(await sha(probe)),{headers:svc(),signal:AbortSignal.timeout(4000)}).catch(()=>null);
    const row=r?.ok?(await r.json().catch(()=>[]))?.[0]:null;if(row&&Date.parse(row.expires_at)>Date.now())return "probe";return "denied";}
  const jwt=/^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization")||"")?.[1]||"",k=keyOf("public");
  if(!jwt||jwt.startsWith("sb_")||!k)return "denied";
  const h={apikey:k,authorization:"Bearer "+jwt};
  const u=await fetch(base+"/auth/v1/user",{headers:h,signal:AbortSignal.timeout(4500)}).catch(()=>null);
  if(!u?.ok||!(await u.json().catch(()=>null))?.id)return "denied";
  const l=await fetch(base+"/rest/v1/rpc/consume_user_rate_limit",{method:"POST",headers:{...h,"content-type":"application/json"},body:JSON.stringify({p_bucket:"nakordoni-road-next",p_limit:40,p_window_seconds:60}),signal:AbortSignal.timeout(4500)}).catch(()=>null);
  if(!l?.ok)return "limit-unavailable";const j=await l.json().catch(()=>null);return (Array.isArray(j)?j[0]:j)?.allowed===true?"user":"limited";
}
export function providerHeaders():Record<string,string>|null{const key=env("NAKORDONI_API_KEY");return key?{Authorization:"Bearer "+key,Accept:"application/json"}:null}
// Names of rows in the shared cache table (not secrets).
export const CAPKEY="ldp-balkan-v2|approved-markets",PAUSEKEY="ldp-balkan-v2|rate-pause",acctKey="usage|/api/v2/account/usage";
export const geoKey=()=>env("GEOAPIFY_API_KEY");
