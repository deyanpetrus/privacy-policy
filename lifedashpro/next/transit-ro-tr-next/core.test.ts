import { activeAlerts, boardRows, checkHeader, FEEDS, gtfsInstant, hhmm, liveAt, readAlerts, readUpdates, readVehicles, tripStops } from "./core.ts";
let bad = 0; const eq = (n: string, a: unknown, b: unknown) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", n, ok ? "" : JSON.stringify(a) + " != " + JSON.stringify(b)); };
const B = FEEDS[0], K = FEEDS[1], iso = (ms: number) => new Date(ms).toISOString();
eq("winter 08:00 Bucharest", iso(gtfsInstant("2026-12-24", 28800, B.tz)), "2026-12-24T06:00:00.000Z");
eq("after midnight 25:10", iso(gtfsInstant("2026-12-24", 90600, B.tz)), "2026-12-24T23:10:00.000Z");
eq("clock change 28.03 08:00", hhmm(gtfsInstant("2027-03-28", 28800, B.tz), B.tz), "08:00");
eq("clock change 25.10 08:00", hhmm(gtfsInstant("2026-10-25", 28800, B.tz), B.tz), "08:00");
eq("Konya has no clock change", iso(gtfsInstant("2027-07-01", 28800, K.tz)), "2027-07-01T05:00:00.000Z");
const at = (h: string) => Date.parse(`2026-12-24T${h}:00+02:00`) / 1000;
const pb = { header: { timestamp: at("10:00"), incrementality: 0 }, entity: [
  { id: "1", tripUpdate: { trip: { tripId: "A", startDate: "20261224" }, stopTimeUpdate: [{ stopSequence: 5, arrival: { time: at("10:07") } }, { stopSequence: 6, scheduleRelationship: 1 }] } },
  { id: "2", tripUpdate: { trip: { tripId: "B", startDate: "20261224", scheduleRelationship: 3 } } },
  { id: "3", tripUpdate: { trip: { tripId: "D", startDate: "20261223" }, stopTimeUpdate: [{ stopSequence: 5, arrival: { time: at("10:09") } }] } }] };
const u = readUpdates(pb);
eq("live time", liveAt(u, "A", "2026-12-24", 5), { at: at("10:07") }); eq("skipped stop", liveAt(u, "A", "2026-12-24", 6), { cancelled: true }); eq("already passed", liveAt(u, "A", "2026-12-24", 3), { passed: true });
eq("cancelled trip", liveAt(u, "B", "2026-12-24", 5), { cancelled: true }); eq("other operating day is not live", liveAt(u, "D", "2026-12-24", 5), null); eq("no feed", liveAt(null, "A", "2026-12-24", 5), null);
const r = (trip: string, hm: string, seq = 5) => ({ trip_id: trip, service_date: "2026-12-24", secs: +hm.slice(0, 2) * 3600 + +hm.slice(3) * 60, line: "1", direction: "x", mode: "metro", stop_seq: seq, route_id: "r" });
const rows = [r("A", "09:58"), r("B", "10:05"), r("C", "10:03"), r("D", "10:04"), r("old", "09:50")];
const out = boardRows(B, "S", rows, u, at("10:00"), at("10:00") * 1000);
eq("board", out.map((x) => [x.tripId, x.localTime, x.plannedLocalTime, x.delayMinutes ?? null, x.realtime, x.cancelled]), [["C", "10:03", "10:03", null, false, false], ["D", "10:04", "10:04", null, false, false], ["B", "10:05", "10:05", null, false, true], ["A", "10:07", "09:58", 9, true, false]]);
eq("board without realtime", boardRows(B, "S", rows, null, 0, at("10:00") * 1000).map((x) => x.tripId), ["C", "D", "B"]);
eq("metro mode", out[0].mode, "subway");
eq("trip stops", tripStops(B, "A", "2026-12-24", { stops: [{ id: "s", name: "n", lat: 1, lon: 2, seq: 5, secs: 35880 }] }, u, at("10:00"))[0].realtimeArrival, "2026-12-24T08:07:00.000Z");
for (const [n, h] of [["stale", { timestamp: at("09:50") }], ["differential", { timestamp: at("10:00"), incrementality: 1 }], ["no time", {}]] as any) { let e = ""; try { checkHeader({ header: h }, at("10:00"), 180); } catch (x) { e = (x as Error).message; } eq("refused: " + n, !!e, true); }
eq("vehicle outside or without time is dropped", readVehicles({ entity: [{ id: "1", vehicle: { position: { latitude: 0, longitude: 0 }, timestamp: 5 } }, { id: "2", vehicle: { position: { latitude: 44.4, longitude: 26.1 } } }, { id: "3", vehicle: { position: { latitude: 44.4, longitude: 26.1 }, timestamp: 5, trip: { tripId: "A" } } }] }).map((v) => v.id), ["3"]);
const al = readAlerts({ entity: [{ id: "a", alert: { headerText: { translation: [{ language: "ro", text: "<b>Lucrări</b>" }] }, activePeriod: [{ start: 10, end: 20 }], informedEntity: [{ routeId: "7" }] } }] });
eq("alerts", [al[0].header, activeAlerts(al, 15).length, activeAlerts(al, 25).length], ["Lucrări", 1, 0]);
if (bad) throw new Error(bad + " failed");
