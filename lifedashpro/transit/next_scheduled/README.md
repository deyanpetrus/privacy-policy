# LifeDashPro NEXT — scheduled GTFS imports (moved from the Windows PC, FIX49)

Workflow: `.github/workflows/lifedashpro-next-gtfs-de-eu.yml`

| Job | When (UTC) | What | Size guard |
|---|---|---|---|
| `de` | daily 01:40 | gtfs.de nv_free → 2 days, 6 km around the cities (7 cities, fallback 4) → `transit_data` | peak ≤ 380 MiB |
| `eu` | odd days 03:05 | `eu_gtfs_import.py` feeds (licensed only) → `transit_next.balkan_*_v1` | ≤ 355 MiB per feed |

All jobs share the concurrency group `lifedashpro-dedicated-transit-import` with the Sofia/rail/bus
compact slots (cap 390 MiB), so they never write at the same time and Sofia keeps ~36 MiB of headroom.

DB URL: GitHub secret `LDP_DEDICATED_TRANSIT_DB_URL` (project `gnqtngtuzbxohgwgvmpb`), never printed.

Replaced: `lifedashpro-dedicated-rolling-refresh.yml` (disabled, not deleted) and the PC tasks
"LifeDashPro GTFS DE" / "LifeDashPro GTFS EU vozovi" (to be disabled on the PC).
Note: DELFI (with shapes) needs a manual login download, so GitHub uses gtfs.de nv_free (no shapes).
