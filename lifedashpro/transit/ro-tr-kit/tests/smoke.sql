\timing on
create temp table busy as select distinct on (feed_id) feed_id, stop, n from (
  select v.feed_id, u stop, count(*) n from transit_next.gtfs_variants_v1 v join transit_next.gtfs_trips_v1 t using(feed_id,variant_no) cross join unnest(v.stop_ids) u group by 1,2) x order by feed_id, n desc;
select b.feed_id, s.name, x.* from busy b join transit_next.balkan_stops_v1 s on s.feed_id=b.feed_id and s.stop_id=b.stop
  cross join lateral public.transit_next_gtfs_board_v1(b.feed_id,b.stop,current_date,43200,10800,3) x;
select feed_id, (select count(*) from public.transit_next_gtfs_board_v1(feed_id,stop,current_date,43200,10800,200)) rows_3h, (select count(*) from public.transit_next_gtfs_board_v1(feed_id,stop,current_date,1200,10800,200)) after_midnight from busy;
select t.feed_id, jsonb_array_length(j->'stops') stops, length(j->>'path') path from (select distinct on(feed_id) feed_id, trip_id from transit_next.gtfs_trips_v1 order by feed_id, trip_id) t cross join lateral public.transit_next_gtfs_trip_v1(t.feed_id,t.trip_id) j;
select feed_id, line, mode, count(*) variants from transit_next.gtfs_variants_v1 where mode<>'bus' group by 1,2,3 order by 1,3,2;
