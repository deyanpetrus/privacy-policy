-- LifeDashPro NEXT FIX92: ordered trips + published shapes for RO/TR feeds. Additive; dedicated Transit project only.
-- Stops and departure boards use the existing transit_next.balkan_*_v1 tables and RPCs.
create table if not exists transit_next.gtfs_shapes_v1(
  feed_id text not null references transit_next.balkan_feed_meta_v1(feed_id) on delete cascade,
  shape_id text not null, path text not null, primary key(feed_id,shape_id));
create table if not exists transit_next.gtfs_timings_v1(
  feed_id text not null references transit_next.balkan_feed_meta_v1(feed_id) on delete cascade,
  timing_id integer not null, stop_ids text[] not null, seqs integer[] not null, offsets integer[] not null,
  primary key(feed_id,timing_id));
create table if not exists transit_next.gtfs_trips_v1(
  feed_id text not null references transit_next.balkan_feed_meta_v1(feed_id) on delete cascade,
  trip_id text not null, route_id text not null, shape_id text, timing_id integer not null, start_secs integer not null,
  primary key(feed_id,trip_id));
alter table transit_next.gtfs_shapes_v1 enable row level security;
alter table transit_next.gtfs_timings_v1 enable row level security;
alter table transit_next.gtfs_trips_v1 enable row level security;
revoke all on transit_next.gtfs_shapes_v1, transit_next.gtfs_timings_v1, transit_next.gtfs_trips_v1 from public, anon, authenticated;
grant select on transit_next.gtfs_shapes_v1, transit_next.gtfs_timings_v1, transit_next.gtfs_trips_v1 to service_role;

create or replace function public.transit_next_gtfs_trip_v1(p_feed text, p_trip text) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('routeId',t.route_id,'path',s.path,'stops',(
    select jsonb_agg(jsonb_build_object('id',x.stop_id,'seq',x.seq,'secs',t.start_secs+x.off,'name',b.name,'lat',b.lat,'lon',b.lon,'platform',b.platform) order by x.n)
    from unnest(g.stop_ids,g.seqs,g.offsets) with ordinality x(stop_id,seq,off,n)
    join transit_next.balkan_stops_v1 b on b.feed_id=t.feed_id and b.stop_id=x.stop_id))
  from transit_next.gtfs_trips_v1 t
  join transit_next.balkan_feed_meta_v1 m on m.feed_id=t.feed_id and m.active and m.published and m.valid_until>=current_date
  join transit_next.gtfs_timings_v1 g on g.feed_id=t.feed_id and g.timing_id=t.timing_id
  left join transit_next.gtfs_shapes_v1 s on s.feed_id=t.feed_id and s.shape_id=t.shape_id
  where t.feed_id=p_feed and t.trip_id=p_trip
$$;
revoke all on function public.transit_next_gtfs_trip_v1(text,text) from public, anon, authenticated;
grant execute on function public.transit_next_gtfs_trip_v1(text,text) to service_role;
