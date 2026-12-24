export class Fault extends Error { status: number; retry?: number; constructor(s: number, m: string, retry?: number) { super(m); this.status = s; this.retry = retry; } }
export function tlKey() { const k = String(Deno.env.get("TRANSITLAND_API_KEY") || "").trim(); if (!k) throw new Fault(503, "Transitland is not configured"); return { apikey: k }; }
function publicKey() { const old = Deno.env.get("SUPABASE_ANON_KEY"); if (old) return old; try { return String(JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default || ""); } catch { return ""; } }
export async function authorize(req: Request) {
  const jwt = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") || "")?.[1] || "", base = Deno.env.get("SUPABASE_URL") || "", k = publicKey();
  if (!base || !k || !jwt || jwt.startsWith("sb_")) throw new Fault(401, "Signed-in account required");
  const headers = { apikey: k, authorization: "Bearer " + jwt, "content-type": "application/json" };
  const u = await fetch(base + "/auth/v1/user", { headers, signal: AbortSignal.timeout(4500) });
  if (!u.ok || !(await u.json().catch(() => null))?.id) throw new Fault(401, "Invalid user session");
  const l = await fetch(base + "/rest/v1/rpc/consume_user_rate_limit", { method: "POST", headers, body: JSON.stringify({ p_bucket: "transit-tl-next", p_limit: 40, p_window_seconds: 60 }), signal: AbortSignal.timeout(4500) });
  if (!l.ok) throw new Fault(503, "Rate limiting unavailable");
  const r = await l.json().catch(() => null);
  if ((Array.isArray(r) ? r[0] : r)?.allowed !== true) throw new Fault(429, "Too many requests", 60);
}
