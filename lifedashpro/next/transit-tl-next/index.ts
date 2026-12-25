// LifeDashPro NEXT FIX93: Transitland stops, departures and ONE trip with the provider's own keys, so that every line opens its own stops.
// NEXT copy of the Transitland part of transit-schedule (which stays as it is for the published app). Called by transit-shared-cache-next.
import { tlBoard, tlRequest, tlTrip } from "./transitland.ts";
import { authorize, Fault, tlKey } from "./auth.ts";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,apikey,content-type,x-client-info", "access-control-allow-methods": "POST,OPTIONS" };
const OUT = (v: unknown, status = 200, extra: Record<string, string> = {}) => Response.json(v, { status, headers: { ...CORS, "cache-control": "private, no-store", ...extra } });
const memory = new Map<string, { until: number; data: any }>();
async function tl(path: string, params: Record<string, string | number | boolean>, ttl: number, timeout: number) {
  const u = new URL("https://transit.land/api/v2/rest" + path);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  const key = u.toString(), hit = memory.get(key);
  if (hit && hit.until > Date.now()) return hit.data;
  const r = await fetch(u, { headers: { accept: "application/json", ...tlKey() }, signal: AbortSignal.timeout(timeout) });
  if (r.status === 429) throw new Fault(429, "Transitland is busy", Number(r.headers.get("retry-after")) || 60);
  if (!r.ok) throw new Fault(502, "Transitland HTTP " + r.status);
  const data = await r.json();
  if (memory.size > 120) memory.delete(memory.keys().next().value!);
  memory.set(key, { until: Date.now() + ttl, data });
  return data;
}
const mode = (raw: unknown) => { const n = Number(raw); if (raw === null || raw === undefined || !Number.isFinite(n)) return "all";
  if (n === 0 || n === 5 || (n >= 900 && n < 1000)) return "tram"; if (n === 1 || (n >= 400 && n < 500)) return "subway"; if (n === 2 || (n >= 100 && n < 200)) return "train";
  if (n === 3 || n === 11 || (n >= 200 && n < 300) || (n >= 700 && n < 900)) return "bus"; if (n === 4 || (n >= 1000 && n < 1100)) return "ferry"; return "all"; };
function points(raw: any): { lat: number; lon: number }[] {
  const out: { lat: number; lon: number }[] = [];
  const walk = (x: any) => { if (!x) return; if (Array.isArray(x)) { if (typeof x[0] === "number" && typeof x[1] === "number") out.push({ lat: x[1], lon: x[0] }); else x.forEach(walk); } else walk(x.geometry ?? x.features ?? x.coordinates); };
  walk(raw); return out;
}
const km = (a: number, b: number, c: number, d: number) => Math.hypot((c - a) * 111320, (d - b) * 111320 * Math.cos((a * Math.PI) / 180));
async function nearby(lat: number, lon: number, radius: number, limit: number) {
  const data = await tl("/stops", { lat, lon, radius: Math.min(10000, Math.max(200, radius)), limit: Math.min(40, Math.max(1, limit)), include_routes: true, license_commercial_use_allowed: "exclude_no" }, 45000, 5000), seen = new Set<string>();
  return (Array.isArray(data?.stops) ? data.stops : []).flatMap((x: any) => {
    const c = x?.geometry?.coordinates, id = String(x?.onestop_id || x?.id || ""), routes = (Array.isArray(x?.route_stops) ? x.route_stops : x?.routes || []).map((r: any) => r?.route || r).filter(Boolean);
    // Two platforms with the same name are two stops: they are never merged by name and distance.
    if (!id || seen.has(id) || typeof c?.[0] !== "number" || typeof c?.[1] !== "number") return [];
    seen.add(id);
    return [{ id, name: String(x.stop_name || "Transit stop"), lat: c[1], lon: c[0], distanceM: Math.round(km(lat, lon, c[1], c[0])), lines: [...new Set(routes.map((r: any) => String(r.route_short_name || r.route_long_name || "")).filter(Boolean))].slice(0, 60),
      platform: x.platform_code || undefined, mode: routes.length ? mode(routes[0].route_type) : "all", providerId: "eu-transitland", provider: "Transitland v2", sourceKind: "aggregator", quality: "scheduled" }];
  }).filter((x: any) => x.distanceM <= radius).sort((a: any, b: any) => a.distanceM - b.distanceM);
}
const board = async (stop: string, minutes: number) => tlBoard(await tl("/stops/" + encodeURIComponent(stop) + "/departures", { next: Math.min(10800, Math.max(1800, minutes * 60)), limit: 40, include_alerts: false, use_service_window: false }, 20000, 5000), stop, mode);
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return OUT({ ok: false, error: "Method not allowed" }, 405);
  try {
    const b = await req.json().catch(() => null), action = String(b?.action || ""), country = String(b?.country || "").toUpperCase();
    if (!["nearby", "departures", "trip"].includes(action) || !/^[A-Z]{2}$/.test(country)) throw new Fault(400, "Invalid request");
    await authorize(req);
    const meta = { ok: true, country, providerId: "eu-transitland", provider: "Transitland v2", sourceUrl: "https://www.transit.land/", generatedAt: new Date().toISOString() };
    if (action === "nearby") {
      const lat = Number(b.lat), lon = Number(b.lon); if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Fault(400, "lat/lon required");
      return OUT({ ...meta, quality: "scheduled", stops: await nearby(lat, lon, Number(b.radiusM) || 5000, Number(b.limit) || 40) });
    }
    if (action === "departures") {
      const stop = String(b.stopId || ""); if (!stop || stop.length > 180) throw new Fault(400, "Stop required");
      const departures = await board(stop, Number(b.duration) || 90);
      return OUT({ ...meta, quality: departures.some((d: any) => d.realtime) ? "live" : "scheduled", departures });
    }
    if (!tlRequest(b)) throw new Fault(400, "Missing provider trip reference");
    const route = await tlTrip(b, tl as any, mode, points);
    return OUT({ ...meta, route, ...(route ? {} : { reason: "no-verified-trip" }) });
  } catch (e) {
    const f = e instanceof Fault ? e : null;
    return OUT({ ok: false, error: f?.message || "Transitland unavailable", ...(f?.retry ? { retryAfter: f.retry } : {}) }, f?.status || 503, f?.retry ? { "retry-after": String(f.retry) } : {});
  }
});
