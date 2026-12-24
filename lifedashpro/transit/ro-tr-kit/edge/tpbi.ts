/*
 * Server-side adapter for existing LifeDashPro GTFS-RT gateway.
 * DO NOT deploy as a public proxy. Supply existing distributed cache + decoder.
 * No keys required by the published feed addresses. Never accept arbitrary URLs.
 */
export const TPBI_SOURCE = "ro-tpbi-bucharest";
export const TPBI_ATTRIBUTION = "Data source: TPBI (Transport Public București-Ilfov)";
const BASE = "https://gtfs.tpbi.ro/api/gtfs-rt/";
const URLS = {
  vehiclePositions: BASE + "vehiclePositions",
  tripUpdates: BASE + "tripUpdates",
  serviceAlerts: BASE + "serviceAlerts",
} as const;
export type Kind = keyof typeof URLS;
export type Header = {
  timestamp?: number | string | { toString(): string };
  incrementality?: number | string;
};
export interface Message { header?: Header; entity?: unknown[] }
export type Decode = (bytes: Uint8Array) => Message;
export type Snapshot = { message: Message; fetchedAt: number; sourceTimestamp: number };
/** Implement with the EXISTING shared provider cache; single-flight lock must
 * recheck the cache after acquiring it, enforce a minimum request interval
 * even after errors, and avoid more than one upstream fetch across instances.
 */
export interface ProviderCache {
  get(key: string): Promise<Snapshot | null>;
  put(key: string, value: Snapshot, ttlSeconds: number): Promise<void>;
  runLocked<T>(key: string, fn: () => Promise<T>): Promise<T>;
}
export type Result =
  | { status: "LIVE"; source: string; attribution: string; snapshot: Snapshot }
  | { status: "UNAVAILABLE"; source: string; attribution: string; reason: string };

const TTL: Record<Kind, number> = { vehiclePositions: 120, tripUpdates: 120, serviceAlerts: 300 };
const MAX_AGE: Record<Kind, number> = { vehiclePositions: 180, tripUpdates: 180, serviceAlerts: 600 };
const MAX_BYTES = 12 * 1024 * 1024;
const now = () => Math.floor(Date.now() / 1000);
function fresh(s: Snapshot, kind: Kind) {
  const age = now() - s.sourceTimestamp;
  return Number.isSafeInteger(s.sourceTimestamp) && age >= -30 && age <= MAX_AGE[kind];
}
function eligible(s: Snapshot | null, kind: Kind): s is Snapshot {
  return !!s && fresh(s, kind) && now() - s.fetchedAt < TTL[kind];
}
function unavailable(reason: string): Result {
  return { status: "UNAVAILABLE", source: TPBI_SOURCE, attribution: TPBI_ATTRIBUTION, reason };
}
function live(snapshot: Snapshot): Result {
  return { status: "LIVE", source: TPBI_SOURCE, attribution: TPBI_ATTRIBUTION, snapshot };
}
async function boundedBody(response: Response): Promise<Uint8Array> {
  const size = Number(response.headers.get("content-length"));
  if (Number.isFinite(size) && size > MAX_BYTES) throw new Error("RT_TOO_LARGE");
  if (!response.body) throw new Error("RT_EMPTY");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) { await reader.cancel(); throw new Error("RT_TOO_LARGE"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  if (!total) throw new Error("RT_EMPTY");
  const out = new Uint8Array(total); let offset = 0;
  for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.byteLength; }
  return out;
}
/** Call only after existing gateway verifies relevant Bucharest coverage
 * and active Transit view. Cache backend should implement failure cooldown.
 * Parsed FeedMessage stays server-side; return only normalized, filtered
 * departures/vehicles/alerts through existing authenticated/rate-limited API.
 */
export async function fetchTpbi(
  kind: Kind, cache: ProviderCache, decode: Decode, relevant: boolean,
): Promise<Result> {
  if (!relevant || !Object.hasOwn(URLS, kind)) return unavailable("NOT_RELEVANT");
  const key = `${TPBI_SOURCE}:${kind}:v1`;
  try {
    const current = await cache.get(key);
    if (eligible(current, kind)) return live(current);
    return await cache.runLocked(key, async () => {
      const latest = await cache.get(key);
      if (eligible(latest, kind)) return live(latest);
      try {
        const response = await fetch(URLS[kind], {
          signal: AbortSignal.timeout(12000), redirect: "error",
          headers: { Accept: "application/x-protobuf, application/octet-stream", "User-Agent": "LifeDashPro/Transit" },
        });
        if (!response.ok) throw new Error("RT_HTTP_ERROR");
        const message = decode(await boundedBody(response));
        if (!message?.header || !Array.isArray(message.entity ?? [])) throw new Error("RT_INVALID");
        const inc = message.header.incrementality;
        if (inc !== undefined && inc !== 0 && inc !== "FULL_DATASET")
          throw new Error("RT_DIFFERENTIAL_UNSUPPORTED");
        const snapshot: Snapshot = {
          message, fetchedAt: now(), sourceTimestamp: Number(message.header.timestamp?.toString() ?? 0),
        };
        if (!fresh(snapshot, kind)) throw new Error("RT_STALE");
        await cache.put(key, snapshot, TTL[kind]);
        return live(snapshot);
      } catch {
        // Only a genuinely fresh shared snapshot can still be marked LIVE.
        // On expiry or provider failure the existing static schedule is fallback.
        if (latest && fresh(latest, kind)) return live(latest);
        return unavailable("UPSTREAM_OR_STALE");
      }
    });
  } catch { return unavailable("CACHE_OR_LOCK_ERROR"); }
}
