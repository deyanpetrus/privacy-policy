# FIX58 · transit_next_intercity_board_v1 (Transit project gnqtngtuzbxohgwgvmpb)
Applied as migration `fix58_intercity_board_v1`. Next departures within a radius from published feeds that are rail
(mode_hint='train') or intercity bus (mk:galeb, mk:busmagus, rs:intercity, ba:livnobus). Execute: service_role only.
Called by edge function transit-direct-trips-next (action "board").
