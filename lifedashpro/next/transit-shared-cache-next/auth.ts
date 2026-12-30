// Sign-in, per-user rate limit and the headers for the project's own services. No key is ever returned to the app or logged.
export class Fault extends Error { code: number; constructor(code: number, msg: string) { super(msg); this.code = code; } }
type Caller = { origin: string; key: string; jwt: string };
function publicKey(): string {
  const legacy = Deno.env.get("SUPABASE_ANON_KEY"); if (legacy) return legacy;
  try { return String(JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default || ""); } catch { return ""; }
}
export const callerHeaders = (a: Caller) => ({ apikey: a.key, authorization: "Bearer " + a.jwt, "content-type": "application/json" });
export function dbHeaders(): Record<string, string> | null {
  const k = Deno.env.get("LDP_DEDICATED_TRANSIT_SERVICE_ROLE_KEY") || ""; if (!k) return null;
  return { apikey: k, accept: "application/json", "content-type": "application/json", ...(k.startsWith("eyJ") ? { authorization: "Bearer " + k } : {}) };
}
export async function authenticate(req: Request): Promise<Caller> {
  const jwt = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") || "")?.[1] || "";
  if (!jwt || jwt.startsWith("sb_")) throw new Fault(401, "Sign in required");
  const origin = Deno.env.get("SUPABASE_URL") || "", key = publicKey();
  if (!origin || !key) throw new Fault(503, "Auth not configured");
  const headers = { apikey: key, authorization: "Bearer " + jwt, accept: "application/json" };
  const user = await fetch(origin + "/auth/v1/user", { headers, signal: AbortSignal.timeout(5500) });
  const record = user.ok ? await user.json().catch(() => null) : null;
  if (!record?.id) throw new Fault(401, "Session invalid");
  const limiter = await fetch(origin + "/rest/v1/rpc/consume_user_rate_limit", { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ p_bucket: "transit-shared-cache-next", p_limit: 40, p_window_seconds: 60 }), signal: AbortSignal.timeout(5500) });
  const v = limiter.ok ? await limiter.json().catch(() => null) : null, p = Array.isArray(v) ? v[0] : v;
  if (!limiter.ok) throw new Fault(503, "Rate limiter unavailable");
  if (p?.allowed !== true) throw new Fault(429, "Too many requests");
  return { origin, key, jwt };
}
