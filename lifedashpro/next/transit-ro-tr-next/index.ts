// LifeDashPro NEXT FIX92: Bucharest (TPBI, with realtime), Konya, Izmir metro and tram. Read-only for the app; signed-in users only.
// Timetable: dedicated NEXT Transit project (RPCs of 001_ro_tr_trip_tables.sql). Realtime: one shared snapshot for all users, asked
// from TPBI at most every 120 s (alerts 300 s) and only while somebody looks at Bucharest; after an error it waits 2, 5, then 15 min.
import GtfsRealtimeBindings from "npm:gtfs-realtime-bindings@1.1.1";
import { activeAlerts, type Alert, boardRows, checkHeader, type Feed, feedOf, FEEDS, inBox, readAlerts, readUpdates, readVehicles, tripStops, type Updates, type Vehicle, wall } from "./core.ts";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,apikey,content-type,x-client-info", "access-control-allow-methods": "POST,OPTIONS" };
const OUT = (v: unknown, status = 200) => Response.json(v, { status, headers: { ...CORS, "cache-control": "private, no-store" } });
class Fault extends Error { status: number; constructor(s: number, m: string) { super(m); this.status = s; } }
const base = () => Deno.env.get("SUPABASE_URL") || "";
function key(kind: "public" | "secret") {
  const old = Deno.env.get(kind === "public" ? "SUPABASE_ANON_KEY" : "SUPABASE_SERVICE_ROLE_KEY");
  if (old) return old;
  try { const o = JSON.parse(Deno.env.get(kind === "public" ? "SUPABASE_PUBLISHABLE_KEYS" : "SUPABASE_SECRET_KEYS") || "{}"); return String(o.default || Object.values(o)[0] || ""); } catch { return ""; }
}
async function authorize(req: Request, bucket: string, limit: number) {
  const jwt = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") || "")?.[1] || "", k = key("public");
  if (!base() || !k || !jwt || jwt.startsWith("sb_")) throw new Fault(401, "Signed-in account required");
  const headers = { apikey: k, authorization: "Bearer " + jwt, "content-type": "application/json" };
  const u = await fetch(base() + "/auth/v1/user", { headers, signal: AbortSignal.timeout(4500) });
  if (!u.ok || !(await u.json().catch(() => null))?.id) throw new Fault(401, "Invalid user session");
  const l = await fetch(base() + "/rest/v1/rpc/consume_user_rate_limit", { method: "POST", headers, body: JSON.stringify({ p_bucket: bucket, p_limit: limit, p_window_seconds: 60 }), signal: AbortSignal.timeout(4500) });
  if (!l.ok) throw new Fault(503, "Rate limiting unavailable");
  const r = await l.json().catch(() => null);
  if ((Array.isArray(r) ? r[0] : r)?.allowed !== true) throw new Fault(429, "Too many requests");
}
async function rpc(name: string, body: unknown) {
  const s = Deno.env.get("LDP_DEDICATED_TRANSIT_SERVICE_ROLE_KEY") || "";
  if (!s) throw new Fault(503, "Transit backend not configured");
  const headers: Record<string, string> = { apikey: s, "content-type": "application/json" };
  if (s.startsWith("eyJ")) headers.authorization = "Bearer " + s;
  const r = await fetch("https://gnqtngtuzbxohgwgvmpb.supabase.co/rest/v1/rpc/" + name, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Fault(503, "Transit schedule temporarily unavailable");
  return await r.json();
}
// ---- shared realtime cache ----
type Kind = "tripUpdates" | "vehiclePositions" | "serviceAlerts";
const TTL: Record<Kind, number> = { tripUpdates: 120, vehiclePositions: 120, serviceAlerts: 300 }, MAX_AGE: Record<Kind, number> = { tripUpdates: 180, vehiclePositions: 180, serviceAlerts: 600 };
const BACKOFF = [120, 300, 900], TABLE = "/rest/v1/next_transit_regional_cache_v1";
type Snap = { stamp: number; data: any };
const memory = new Map<Kind, { until: number; snap: Snap | null }>();
const db = (path: string, init: RequestInit = {}) => fetch(base() + TABLE + path, { ...init, headers: { apikey: key("secret"), authorization: "Bearer " + key("secret"), "content-type": "application/json", ...(init.headers || {}) }, signal: AbortSignal.timeout(4000) });
const row = (k: string, payload: unknown, ttl: number) => { const now = Date.now(); return { cache_key: k, country: "RO", source_id: "tpbi", payload, fetched_at: new Date(now).toISOString(), expires_at: new Date(now + ttl * 1000).toISOString() }; };
const put = (k: string, payload: unknown, ttl: number) => db("?on_conflict=cache_key", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(row(k, payload, ttl)) });
/** Only one caller may ask TPBI until the lease runs out. Returns the number of failures in a row, or null when somebody else has it. */
async function lease(k: string, ttl: number): Promise<number | null> {
  const now = new Date().toISOString(), rows = async (r: Response) => (r.ok ? await r.json().catch(() => []) : []) as any[];
  const taken = await rows(await db(`?cache_key=eq.${encodeURIComponent(k)}&expires_at=lt.${encodeURIComponent(now)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ expires_at: new Date(Date.now() + ttl * 1000).toISOString() }) }));
  if (taken.length) return Number(taken[0].payload?.fails) || 0;
  const made = await rows(await db("?on_conflict=cache_key", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify(row(k, { fails: 0 }, ttl)) }));
  return made.length ? 0 : null;
}
async function download(kind: Kind): Promise<Snap> {
  const r = await fetch("https://gtfs.tpbi.ro/api/gtfs-rt/" + kind, { redirect: "error", headers: { accept: "application/x-protobuf, application/octet-stream", "user-agent": "LifeDashPro-NEXT/1.0 (https://mkdigital.app/)" }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error("RT_HTTP_" + r.status);
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (!bytes.length || bytes.length > 12 * 1048576) throw new Error("RT_SIZE");
  const pb: any = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(bytes), stamp = checkHeader(pb, Math.floor(Date.now() / 1000), MAX_AGE[kind]);
  if (kind === "tripUpdates") return { stamp, data: readUpdates(pb) };
  if (kind === "serviceAlerts") return { stamp, data: readAlerts(pb) };
  const list = readVehicles(pb), names = await rpc("transit_next_rt_route_names_v1", { p_feed: "ro:bucharest", p_routes: [...new Set(list.map((v) => v.route))].slice(0, 300) }).catch(() => []);
  const by = new Map((Array.isArray(names) ? names : []).map((x: any) => [String(x.route_id), x]));
  for (const v of list) { const x: any = by.get(v.route); if (x) { v.line = x.short_name; v.long = x.long_name; v.type = x.route_type; } }
  return { stamp, data: list.filter((v) => v.line) }; // a vehicle whose line is not in the timetable is not shown
}
async function realtime(kind: Kind): Promise<Snap | null> {
  const now = () => Math.floor(Date.now() / 1000), usable = (s: Snap | null | undefined) => (s && now() - s.stamp <= MAX_AGE[kind] + (kind === "serviceAlerts" ? 0 : 60) ? s : null);
  const m = memory.get(kind);
  if (m && m.until > Date.now()) return usable(m.snap);
  const k = "TPBI92:" + kind;
  try {
    const hit = (await (await db(`?select=payload,expires_at&cache_key=eq.${encodeURIComponent(k)}`)).json().catch(() => []))?.[0];
    let snap: Snap | null = hit?.payload?.stamp ? hit.payload : null;
    if (!hit || Date.parse(hit.expires_at) <= Date.now()) {
      const fails = await lease(k + ":lease", TTL[kind]);
      if (fails !== null) {
        try { snap = await download(kind); await put(k, snap, TTL[kind]); if (fails) await put(k + ":lease", { fails: 0 }, TTL[kind]); }
        catch (e) { console.warn("TPBI", kind, e instanceof Error ? e.message.slice(0, 80) : "error"); await put(k + ":lease", { fails: fails + 1, error: e instanceof Error ? e.message.slice(0, 80) : "error" }, BACKOFF[Math.min(fails, 2)]); }
      }
    }
    memory.set(kind, { until: Date.now() + 10_000, snap });
    return usable(snap);
  } catch { return null; }
}
// ---- actions ----
async function nearby(d: any) {
  const lat = Number(d.lat), lon = Number(d.lon), radius = Math.max(300, Math.min(15000, Number(d.radiusM) || 6000));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new Fault(400, "lat/lon required");
  const here = FEEDS.filter((f) => inBox(f, lat, lon));
  if (!here.length) return { stops: [] };
  const want = d.mode === "subway" ? "metro" : ["bus", "tram", "metro"].includes(d.mode) ? d.mode : "all";
  const rows = await rpc("transit_next_balkan_nearby_page_v2", { p_lat: lat, p_lon: lon, p_radius_m: radius, p_limit: 100, p_offset: 0, p_country: here[0].country, p_mode: want });
  const stops = (Array.isArray(rows) ? rows : []).filter((r) => here.some((f) => f.id === r.feed_id)).map((r) => ({ feed: r.feed_id, id: r.stop_id, name: r.stop_name, lat: r.lat, lon: r.lon, distanceM: Math.round(r.distance_m), mode: r.mode === "metro" ? "subway" : r.mode, lines: (r.lines || []).slice(0, 60), platform: r.platform || undefined, credit: r.attribution }));
  return { stops };
}
const scheduleOf = (f: Feed) => ({ feed: f.id, credit: f.credit, timeZone: f.tz });
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return OUT({ ok: false, error: "Method not allowed" }, 405);
  try {
    const d = await req.json().catch(() => null), action = String(d?.action || "");
    if (!["nearby", "departures", "trip", "vehicles", "alerts"].includes(action)) throw new Fault(400, "Unsupported action");
    await authorize(req, "transit-ro-tr-" + (action === "vehicles" ? "live" : "next"), action === "vehicles" ? 10 : 40);
    const nowMs = Date.now();
    if (action === "nearby") return OUT({ ok: true, ...(await nearby(d)) });
    if (action === "vehicles") {
      const lat = Number(d.lat), lon = Number(d.lon), km = Math.max(0.5, Math.min(20, Number(d.radiusKm) || 5));
      if (!inBox(FEEDS[0], lat, lon)) return OUT({ ok: true, vehicles: [] });
      const s = await realtime("vehiclePositions"), far = (v: Vehicle) => Math.hypot((v.lat - lat) * 111.32, (v.lon - lon) * 111.32 * Math.cos((lat * Math.PI) / 180));
      const list = ((s?.data || []) as Vehicle[]).map((v) => ({ v, km: far(v) })).filter((x) => x.km <= km).sort((a, b) => a.km - b.km).slice(0, 150).map((x) => x.v);
      return OUT({ ok: true, ...scheduleOf(FEEDS[0]), available: !!s, stamp: s?.stamp || null, vehicles: list });
    }
    if (action === "alerts") { const s = await realtime("serviceAlerts"); return OUT({ ok: true, ...scheduleOf(FEEDS[0]), available: !!s, stamp: s?.stamp || null, alerts: s ? activeAlerts(s.data as Alert[], Math.floor(nowMs / 1000)) : [] }); }
    const f = feedOf(d.feed); if (!f) throw new Fault(400, "Unknown feed");
    const rt = f.id === "ro:bucharest" ? await realtime("tripUpdates") : null, updates = (rt?.data || null) as Updates | null;
    if (action === "departures") {
      const stop = String(d.stopId || ""); if (!stop || stop.length > 100) throw new Fault(400, "Stop required");
      const here = wall(nowMs, f.tz), rows = await rpc("transit_next_gtfs_board_v1", { p_feed: f.id, p_stop: stop, p_date: here.date, p_now: here.secs, p_window: 10800, p_limit: 120 });
      return OUT({ ok: true, ...scheduleOf(f), live: !!updates, departures: boardRows(f, stop, Array.isArray(rows) ? rows : [], updates, rt?.stamp || 0, nowMs).slice(0, 60) });
    }
    const trip = String(d.tripId || ""), day = String(d.date || "");
    if (!trip || trip.length > 100 || !/^\d{4}-\d\d-\d\d$/.test(day)) throw new Fault(400, "Trip and date required");
    const t = await rpc("transit_next_gtfs_trip_v1", { p_feed: f.id, p_trip: trip });
    if (!t?.stops || !(t.dates || []).includes(day)) return OUT({ ok: true, ...scheduleOf(f), trip: null });
    return OUT({ ok: true, ...scheduleOf(f), trip: { tripId: trip, serviceDate: day, line: t.line, direction: t.direction, mode: t.mode === "metro" ? "subway" : t.mode, routeId: t.routeId, estimated: t.estimated, path: t.path || null, stops: tripStops(f, trip, day, t, updates, rt?.stamp || 0) } });
  } catch (e) { return OUT({ ok: false, error: e instanceof Fault ? e.message : "Unexpected error" }, e instanceof Fault ? e.status : 500); }
});
