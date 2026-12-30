# FIX93 (NEXT only)

- `transit-tl-next`: Transitland stops, departures and one trip by the provider's own keys (`TRANSITLAND_API_KEY` is a server secret).
  Called only by `transit-shared-cache-next`. `transit-schedule` of the published app is not changed.
- `transit-shared-cache-next` v31: keyed trips, both platforms of a stop stay separate, Tirana (`al:tirana`) next to BG/BA.
- Checked on 24.12.2026 with real departures in Ljubljana: the live trip answer has no `route` object, the path already limits it.
