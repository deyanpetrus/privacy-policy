-- LifeDashPro NEXT FIX92: compact timetable of the RO/TR feeds. Additive; dedicated Transit project only.
-- Stops, feed status and "nearby" use the existing transit_next.balkan_*_v1 contract. Departures are read from the trips, because one
-- JSON board per stop and day needs 62 MiB for three days; this needs a fraction of it for the whole 14-day window.
create table if not exists transit_next.gtfs_shapes_v1(
  feed_id text not null references transit_next.balkan_feed_meta_v1(feed_id) on delete cascade,
  shape_id text not null, path text not null, primary key(feed_id,shape_id));
create table if not exists transit_next.gtfs_services_v1(
  feed_id text not null references transit_next.balkan_feed_meta_v1(feed_id) on delete cascade,
  service_no integer not null, dates date[] not null, primary key(feed_id,service_no));
-- one row per line + direction + ordered stop list
create table if not exists transit_next.gtfs_variants_v1(
  feed_id text not null references transit_next.balkan_feed_meta_v1(feed_id) on delete cascade,
  variant_no integer not null, route_id text not null, line text not null, mode text not null, direction text not null, shape_id text,
  stop_ids text[] not null, seqs smallint[] not null, no_board smallint[] not null default '{}', primary key(feed_id,variant_no));
create table if not exists transit_next.gtfs_timings_v1(
  feed_id text not null references transit_next.balkan_feed_meta_v1(feed_id) on delete cascade,
  timing_no integer not null, offsets integer[] not null, primary key(feed_id,timing_no));
create table if not exists transit_next.gtfs_trips_v1(
  feed_id text not null references transit_next.balkan_feed_meta_v1(feed_id) on delete cascade,
  trip_id text not null, variant_no integer not null, timing_no integer not null, service_no integer not null, start_secs integer not null,
  estimated boolean not null default false, primary key(feed_id,trip_id));
create index if not exists gtfs_trips_v1_variant on transit_next.gtfs_trips_v1(feed_id,variant_no,start_secs);

alter table transit_next.gtfs_shapes_v1 enable row level security;
alter table transit_next.gtfs_services_v1 enable row level security;
alter table transit_next.gtfs_variants_v1 enable row level security;
alter table transit_next.gtfs_timings_v1 enable row level security;
alter table transit_next.gtfs_trips_v1 enable row level security;
revoke all on transit_next.gtfs_shapes_v1, transit_next.gtfs_services_v1, transit_next.gtfs_variants_v1, transit_next.gtfs_timings_v1, transit_next.gtfs_trips_v1 from public, anon, authenticated;

-- Departures of one stop. p_now = local seconds of p_date; trips of the previous service day (24:xx, 25:xx) are included.
create or replace function public.transit_next_gtfs_board_v1(p_feed text, p_stop text, p_date date, p_now integer, p_window integer default 10800, p_limit integer default 60)
returns table(trip_id text, service_date date, secs integer, line text, direction text, mode text, stop_seq integer, estimated boolean, route_id text)
language sql stable security definer set search_path to '' as $$
  select t.trip_id, d.day, t.start_secs+g.offsets[v.i], v.line, v.direction, v.mode, v.seqs[v.i]::int, t.estimated, v.route_id
  from (select v.*, i from transit_next.gtfs_variants_v1 v cross join lateral generate_subscripts(v.stop_ids,1) i
        where v.feed_id=p_feed and p_stop=any(v.stop_ids) and v.stop_ids[i]=p_stop and i<cardinality(v.stop_ids) and v.seqs[i]<>all(v.no_board)) v
  join transit_next.balkan_feed_meta_v1 m on m.feed_id=p_feed and m.active and m.published and m.valid_until>=p_date
  cross join (values (p_date,0),(p_date-1,86400)) d(day,shift)
  join transit_next.gtfs_trips_v1 t on t.feed_id=p_feed and t.variant_no=v.variant_no
    and t.start_secs between p_now+d.shift-14400 and p_now+d.shift+least(p_window,86400)
  join transit_next.gtfs_services_v1 s on s.feed_id=p_feed and s.service_no=t.service_no and d.day=any(s.dates)
  join transit_next.gtfs_timings_v1 g on g.feed_id=p_feed and g.timing_no=t.timing_no
  where t.start_secs+g.offsets[v.i] between p_now+d.shift-1800 and p_now+d.shift+least(p_window,86400)
  order by t.start_secs+g.offsets[v.i]-d.shift, v.line, t.trip_id limit least(greatest(p_limit,1),200)
$$;
create or replace function public.transit_next_gtfs_trip_v1(p_feed text, p_trip text) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('line',v.line,'mode',v.mode,'direction',v.direction,'routeId',v.route_id,'estimated',t.estimated,'dates',s.dates,'path',h.path,'stops',(
    select jsonb_agg(jsonb_build_object('id',x.stop_id,'seq',x.seq,'secs',t.start_secs+x.off,'name',b.name,'lat',b.lat,'lon',b.lon,'platform',b.platform) order by x.n)
    from unnest(v.stop_ids,v.seqs,g.offsets) with ordinality x(stop_id,seq,off,n)
    join transit_next.balkan_stops_v1 b on b.feed_id=t.feed_id and b.stop_id=x.stop_id))
  from transit_next.gtfs_trips_v1 t
  join transit_next.balkan_feed_meta_v1 m on m.feed_id=t.feed_id and m.active and m.published and m.valid_until>=current_date
  join transit_next.gtfs_variants_v1 v on v.feed_id=t.feed_id and v.variant_no=t.variant_no
  join transit_next.gtfs_timings_v1 g on g.feed_id=t.feed_id and g.timing_no=t.timing_no
  join transit_next.gtfs_services_v1 s on s.feed_id=t.feed_id and s.service_no=t.service_no
  left join transit_next.gtfs_shapes_v1 h on h.feed_id=t.feed_id and h.shape_id=v.shape_id
  where t.feed_id=p_feed and t.trip_id=p_trip
$$;
revoke all on function public.transit_next_gtfs_board_v1(text,text,date,integer,integer,integer), public.transit_next_gtfs_trip_v1(text,text) from public, anon, authenticated;
grant execute on function public.transit_next_gtfs_board_v1(text,text,date,integer,integer,integer), public.transit_next_gtfs_trip_v1(text,text) to service_role;
