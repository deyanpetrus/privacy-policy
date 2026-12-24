-- Local disposable copy of the existing contract (columns, keys and checks as in the dedicated Transit project).
create schema if not exists transit_next;
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin; exception when duplicate_object then null; end $$;
create table transit_next.balkan_feed_meta_v1(feed_id text primary key check (feed_id ~ '^[a-z]{2}:[a-z0-9-]{2,60}$'), country_code char(2) not null, display_name text not null,
  source_url text, attribution text, license_note text, mode_hint text, valid_from date, valid_until date, loaded_at timestamptz, stops int, departures int, source_hash text,
  active boolean not null default false, published boolean not null default false);
create table transit_next.balkan_stops_v1(feed_id text not null references transit_next.balkan_feed_meta_v1 on delete cascade, stop_id text not null, name text not null,
  lat double precision not null, lon double precision not null, mode text not null check (mode = any(array['bus','train','tram','metro','ferry','other'])), lines text[] not null default '{}', platform text, primary key(feed_id,stop_id));
create table transit_next.balkan_departures_v1(feed_id text not null, stop_id text not null, service_date date not null, payload jsonb not null check (jsonb_typeof(payload)='array'),
  primary key(feed_id,stop_id,service_date), foreign key(feed_id,stop_id) references transit_next.balkan_stops_v1 on delete cascade);
create table transit_next.rt_route_names_v1(rt_feed_id text, route_id text, short_name text, long_name text, route_type int, static_feed_id text, primary key(rt_feed_id,route_id));
