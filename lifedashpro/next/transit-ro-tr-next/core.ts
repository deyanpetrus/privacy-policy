// LDP_NEXT_FIX92: pure part of transit-ro-tr-next (no network), so it can be tested offline.
export type Feed = { id: string; country: string; tz: string; name: string; credit: string; box: [number, number, number, number]; modes: string[] };
// box = [minLat, minLon, maxLat, maxLon] of the published stops, a little widened.
export const FEEDS: Feed[] = [
  { id: "ro:bucharest", country: "RO", tz: "Europe/Bucharest", name: "TPBI", credit: "Data source: TPBI (Transport Public București-Ilfov)", box: [44.1, 25.7, 44.9, 26.6], modes: ["bus", "tram", "metro"] },
  { id: "tr:konya", country: "TR", tz: "Europe/Istanbul", name: "Konya", credit: "Konya Büyükşehir Belediyesi — CC BY 4.0 (adapted)", box: [36.2, 31.2, 39.4, 34.6], modes: ["bus", "tram"] },
  { id: "tr:izmir-metro", country: "TR", tz: "Europe/Istanbul", name: "METRO İZMİR", credit: "İzmir Metropolitan Municipality / METRO İZMİR — CC BY 4.0 (adapted)", box: [38.2, 26.8, 38.7, 27.4], modes: ["metro"] },
  { id: "tr:izmir-tram", country: "TR", tz: "Europe/Istanbul", name: "TRAM İZMİR", credit: "İzmir Metropolitan Municipality / TRAM İZMİR — CC BY 4.0 (adapted)", box: [38.2, 26.8, 38.7, 27.4], modes: ["tram"] },
];
export const feedOf = (id: unknown) => FEEDS.find((f) => f.id === id);
export const inBox = (f: Feed, lat: number, lon: number) => lat >= f.box[0] && lon >= f.box[1] && lat <= f.box[2] && lon <= f.box[3];

export function wall(ms: number, tz: string) {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms));
  const v = (t: string) => p.find((x) => x.type === t)?.value || "00";
  return { date: `${v("year")}-${v("month")}-${v("day")}`, secs: +v("hour") * 3600 + +v("minute") * 60 + +v("second"), plain: Date.parse(`${v("year")}-${v("month")}-${v("day")}T${v("hour")}:${v("minute")}:${v("second")}Z`) };
}
/** GTFS seconds count from local noon minus 12 h of the service day (also right on the day the clocks change). */
export function gtfsInstant(day: string, secs: number, tz: string) {
  const target = Date.parse(day + "T12:00:00Z");
  let noon = target;
  for (let i = 0; i < 3; i++) noon += target - wall(noon, tz).plain;
  return noon - 12 * 3600000 + secs * 1000;
}
export const hhmm = (ms: number, tz: string) => { const s = wall(ms, tz).secs; return String(Math.floor(s / 3600)).padStart(2, "0") + ":" + String(Math.floor((s % 3600) / 60)).padStart(2, "0"); };
const mode = (m: unknown) => (m === "metro" ? "subway" : ["bus", "tram", "train", "ferry"].includes(String(m)) ? String(m) : "bus");
const n = (v: any): number | null => (v === undefined || v === null || !Number.isFinite(Number(v)) || Number(v) <= 0 ? null : Number(v));

// ---- realtime snapshots, reduced to what the app needs ----
/** trip -> [start date yyyymmdd, cancelled 0/1, [[stop_sequence, epoch | 0, skipped 0/1], ...]] */
export type Updates = Record<string, [string, number, [number, number, number][]]>;
export type Vehicle = { id: string; label: string; route: string; trip: string; day: string; lat: number; lon: number; bearing: number | null; speed: number | null; ts: number; line?: string; long?: string; type?: number };
export function checkHeader(pb: any, now: number, maxAge: number) {
  const inc = pb?.header?.incrementality;
  if (inc !== undefined && inc !== null && inc !== 0 && inc !== "FULL_DATASET") throw new Error("RT_DIFFERENTIAL_UNSUPPORTED");
  const stamp = n(pb?.header?.timestamp);
  if (!stamp || now - stamp > maxAge || stamp - now > 60) throw new Error("RT_STALE");
  return stamp;
}
export function readUpdates(pb: any): Updates {
  const out: Updates = {};
  for (const e of pb?.entity || []) {
    const u = e?.tripUpdate, id = String(u?.trip?.tripId || "");
    if (!id || e.isDeleted) continue;
    const rel = u.trip.scheduleRelationship ?? 0, stops: [number, number, number][] = [];
    for (const s of u.stopTimeUpdate || []) {
      if (s.stopSequence === undefined || s.stopSequence === null) continue;
      stops.push([Number(s.stopSequence), n(s.departure?.time) ?? n(s.arrival?.time) ?? 0, s.scheduleRelationship === 1 ? 1 : 0]);
    }
    out[id] = [String(u.trip.startDate || ""), rel === 3 || rel === 7 ? 1 : 0, stops.sort((a, b) => a[0] - b[0])];
  }
  return out;
}
export function readVehicles(pb: any): Vehicle[] {
  const out: Vehicle[] = [];
  for (const e of pb?.entity || []) {
    const v = e?.vehicle, p = v?.position, lat = Number(p?.latitude), lon = Number(p?.longitude), ts = n(v?.timestamp);
    if (e?.isDeleted || !p || !ts || !Number.isFinite(lat) || !Number.isFinite(lon) || !inBox(FEEDS[0], lat, lon)) continue;
    out.push({ id: String(v.vehicle?.id || e.id).slice(0, 60), label: String(v.vehicle?.label || "").slice(0, 30), route: String(v.trip?.routeId || ""), trip: String(v.trip?.tripId || ""), day: String(v.trip?.startDate || ""),
      lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5, bearing: p.bearing === undefined || p.bearing === null ? null : Math.round(p.bearing), speed: p.speed === undefined || p.speed === null ? null : p.speed, ts });
  }
  return out;
}
export type Alert = { id: string; header: string; text: string; url: string; from: number | null; until: number | null; routes: string[]; stops: string[]; periods: [number, number][] };
export function readAlerts(pb: any): Alert[] {
  const say = (t: any) => { const a = t?.translation || []; return String((a.find((x: any) => String(x.language).startsWith("en")) || a[0])?.text || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(); };
  return (pb?.entity || []).flatMap((e: any) => {
    const a = e?.alert; if (!a || e.isDeleted) return [];
    const periods = (a.activePeriod || []).map((p: any) => [n(p.start) || 0, n(p.end) || 0] as [number, number]);
    const header = say(a.headerText).slice(0, 200), text = say(a.descriptionText).slice(0, 700);
    if (!header && !text) return [];
    return [{ id: String(e.id).slice(0, 80), header, text, url: say(a.url).slice(0, 300), from: periods[0]?.[0] || null, until: periods[0]?.[1] || null, periods,
      routes: [...new Set((a.informedEntity || []).map((x: any) => String(x.routeId || "")).filter(Boolean))].slice(0, 40) as string[], stops: [...new Set((a.informedEntity || []).map((x: any) => String(x.stopId || "")).filter(Boolean))].slice(0, 40) as string[] }];
  });
}
export const activeAlerts = (list: Alert[], now: number) => list.filter((a) => !a.periods.length || a.periods.some(([s, e]) => (!s || s <= now) && (!e || e >= now)));

/** The realtime state of one stop of one trip on one operating day; null = nothing usable, so the timetable time stays. */
export function liveAt(updates: Updates | null, trip: string, day: string, seq: number): { cancelled?: boolean; passed?: boolean; at?: number } | null {
  const u = updates?.[trip];
  if (!u || u[0] !== day.replace(/-/g, "")) return null; // another day of the same trip is not this one
  if (u[1]) return { cancelled: true };
  const s = u[2].find((x) => x[0] === seq);
  if (s) return s[2] ? { cancelled: true } : s[1] ? { at: s[1] } : null;
  return u[2].length && seq < u[2][0][0] ? { passed: true } : null;
}
export function boardRows(f: Feed, stop: string, rows: any[], updates: Updates | null, updatesAt: number, nowMs: number) {
  const out: any[] = [];
  for (const r of rows) {
    const secs = Number(r.secs), day = String(r.service_date), trip = String(r.trip_id), planned = gtfsInstant(day, secs, f.tz);
    const l = liveAt(updates, trip, day, Number(r.stop_seq)), live = !!l?.at, when = live ? l!.at! * 1000 : planned;
    if (l?.passed || when < nowMs - 45_000) continue;
    // An estimate hours away from the timetable belongs to something else.
    if (live && Math.abs(when - planned) > 3 * 3600000) continue;
    const delay = live ? Math.round((when - planned) / 60000) : undefined, cancelled = !!l?.cancelled;
    out.push({ id: [f.id, stop, trip, day, secs].join(":"), stopId: stop, routeId: r.route_id, tripId: trip, serviceDate: day, stopSequence: Number(r.stop_seq), line: r.line, direction: r.direction, mode: mode(r.mode),
      when: new Date(when).toISOString(), plannedWhen: new Date(planned).toISOString(), localTime: hhmm(when, f.tz), plannedLocalTime: hhmm(planned, f.tz), delayMinutes: delay,
      cancelled, realtime: live, estimated: !!r.estimated, lastUpdated: new Date(live || cancelled ? updatesAt * 1000 : nowMs).toISOString() });
  }
  return out.sort((a, b) => Date.parse(a.when) - Date.parse(b.when));
}
export function tripStops(f: Feed, trip: string, day: string, t: any, updates: Updates | null, updatesAt: number) {
  return (t?.stops || []).map((s: any) => {
    const at = new Date(gtfsInstant(day, Number(s.secs), f.tz)).toISOString(), l = liveAt(updates, trip, day, Number(s.seq));
    return { id: s.id, name: s.name, lat: s.lat, lon: s.lon, platform: s.platform || undefined, stopSequence: Number(s.seq), arrivalTime: at, departureTime: at,
      ...(l?.at ? { realtimeArrival: new Date(l.at * 1000).toISOString(), updatedAt: new Date(updatesAt * 1000).toISOString() } : {}), ...(l?.cancelled ? { skipped: true, updatedAt: new Date(updatesAt * 1000).toISOString() } : {}) };
  });
}
