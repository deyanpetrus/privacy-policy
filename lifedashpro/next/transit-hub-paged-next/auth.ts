// Sign-in, per-user limit and the header for the timetable database. No key is returned or logged.
export class Fault extends Error { status:number; constructor(status:number,message:string){super(message);this.status=status;} }
function publicKey():string {
  const old=Deno.env.get("SUPABASE_ANON_KEY");
  if(old)return old;
  try {
    const v=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}");
    return String(v.default||"");
  } catch{return "";}
}
export async function authorize(req:Request){
  const jwt=/^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization")||"")?.[1]||"";
  const origin=Deno.env.get("SUPABASE_URL")||"", key=publicKey();
  if(!origin||!key||!jwt||jwt.startsWith("sb_"))throw new Fault(401,"Signed-in account required");
  const headers={apikey:key,authorization:"Bearer "+jwt,accept:"application/json"};
  const u=await fetch(origin+"/auth/v1/user",{headers,signal:AbortSignal.timeout(4500)});
  if(!u.ok||!(await u.json().catch(()=>null))?.id)throw new Fault(401,"Invalid user session");
  const l=await fetch(origin+"/rest/v1/rpc/consume_user_rate_limit",{
    method:"POST",headers:{...headers,"content-type":"application/json"},
    body:JSON.stringify({p_bucket:"transit-hub-paged-20261114",p_limit:40,p_window_seconds:60}),
    signal:AbortSignal.timeout(4500)
  });
  if(!l.ok)throw new Fault(503,"Rate limiting unavailable");
  const result=await l.json().catch(()=>null), row=Array.isArray(result)?result[0]:result;
  if(row?.allowed!==true)throw new Fault(429,"Too many requests");
}
export function dbHeaders():Record<string,string>{
  const secret=Deno.env.get("LDP_DEDICATED_TRANSIT_SERVICE_ROLE_KEY")||"";
  if(!secret)throw new Fault(503,"Transit backend not configured");
  const headers:Record<string,string>={apikey:secret,"content-type":"application/json",accept:"application/json"};
  if(secret.startsWith("eyJ"))headers.authorization="Bearer "+secret;
  return headers;
}
