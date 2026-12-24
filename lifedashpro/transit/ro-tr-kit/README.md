# LifeDashPro — Bucharest / Konya / İzmir integration kit

**Почни со START_HERE_CLAUDE.md.** Цел пакет испрати го во Claude Code и побарај да го примени на NEXT branch, без промени во production.

Овој ZIP не содржи GTFS податоци, API keys, DB credentials, готова APK или production migration. Содржи runnable read-only preflight, конфигурација и integration adapter. Не е инсталиран во LifeDashPro. Claude треба прво да ги провери постоечките договори и целниот проект.

| File | Purpose |
| --- | --- |
| START_HERE_CLAUDE.md | Целосна задача, exact integrations, capacity/rollback guards, UI & acceptance checklist |
| sources.json | 4 official static feeds, 3 RT endpoints, attribution, URL allowlist |
| scripts/check_gtfs.py | Standard-library ZIP download/validation, calendar, dates, references, sizes, checksum, reports |
| scripts/probe_tpbi_rt.py | One-shot GTFS-RT protobuf diagnostic; optional dependency |
| requirements-rt.txt | Python protobuf bindings dependency (resolve/pin using existing repository policy) |
| edge/tpbi.ts | TypeScript adapter for existing server gateway; must wire shared cache, decoder and failure cooldown |
| github/lifedashpro-ro-tr-gtfs-preflight.yml | Daily read-only check, no DB secrets/no raw data uploads |
| sql/read_only_inventory.sql | Existing NEW Transit database schema/size inventory |
| tests/test_check_gtfs.py | Offline fixtures; no network or data writes |

## Quick start (Python 3.12)
From this directory:
```bash
python -m unittest discover -s tests -v
python scripts/check_gtfs.py --report gtfs-preflight.json
python -m pip install -r requirements-rt.txt
python scripts/probe_tpbi_rt.py --report tpbi-rt-report.json
```
On Windows, use `py -3.12` instead of `python` if needed.

Use --source to check an individual feed. If the network or feed fails the tool exits nonzero and records the error, rather than inventing data. The optional --keep-zip flag stores validated ZIP data in a private local folder; do not upload it publicly or commit to GitHub. Use --local-zip only for already acquired authorized data and validate source-local today.

The checker is a preflight, NOT a full GTFS spec validator; use existing full validation as well. If a valid but unusual feed fails a strict guard, investigate and adapt in test instead of weakening safety automatically. It does not import data, resolve frequency-based schedules, or perform shape/stop geometry reconstruction. It checks feed consistency and actual dates, and reports missing shapes/frequencies. Use existing importer for normalized tables only after adding source-scoped guards. The RT adapter is a typed integration example, not standalone deployable Edge Function; cache/decoder/rate limits must follow the actual codebase.

## Source verification (24.12.2026)
- TPBI terms published 03.12.2026 allow free/commercial use subject to buffering, attribution and no resale; source page https://gtfs.tpbi.ro/regional/
- TPBI RT endpoint catalog: https://mobilitydatabase.org/feeds/gtfs_rt/mdb-2103 ; https://mobilitydatabase.org/feeds/gtfs_rt/mdb-2104 ; https://mobilitydatabase.org/feeds/gtfs_rt/mdb-2105
- TPBI static catalog: https://mobilitydatabase.org/feeds/gtfs/mdb-2098 — catalog showed 202 routes, 8.24 MB, 07.10.2026–05.01.2027 for last indexed package; actual file must be checked.
- Konya official CKAN: https://acikveri.konya.bel.tr/tr/dataset/toplu-tasima-gtfs-verileri — latest visible 18.11.2026, 7.01 MB; CC BY 4.0.
- İzmir official catalog: https://acikveri.bizizmir.com/en/dataset/toplu-ulasim-gtfs-verileri
- İzmir licenses: https://acikveri.bizizmir.com/en/license
- İzmir metro catalog: https://mobilitydatabase.org/feeds/gtfs/mdb-1824 — 2 routes, calendar to 09.07.2027 in indexed feed.
- İzmir tram catalog: https://mobilitydatabase.org/feeds/gtfs/mdb-1829 — 5 routes, calendar to 16.07.2027 in indexed feed.

**Validation status:** Python offline unit tests and syntax checks passed. Real upstream ZIP downloads, RT endpoints, TypeScript build with actual gateway, Supabase import, and Android build are not validated here. The exact archive and CKAN links were located from provider catalogs, not confirmed by downloading their binaries. All runtime failures must remain explicit and block unsafe activation.


## NEXT integration (FIX92)
- `scripts/import_ro_tr.py`: feed-scoped, transactional import into the dedicated NEXT Transit project; `sql/001_ro_tr_trip_tables.sql` adds its tables.
- `.github/workflows/lifedashpro-ro-tr-gtfs.yml`: pull request / "check" = no writes; "import" and the daily run = import. An unchanged package is skipped until fewer than 8 service days remain.
- Window: 14 service days. TPBI ids were matched against realtime with `scripts/match_tpbi_rt.py` (one request per endpoint).
