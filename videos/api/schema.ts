/** Videos riders send. */
import { NOW_SQL, type Migration } from "../../market/api/src/db.js";

export const VIDEOS_SCHEMA: readonly Migration[] = [
  {
    name: "videos/0001",
    sql: `
-- A video a rider sent of a spot (videos/api). Only the site's team sees it.
-- The video is in the bucket, under file_key.
create table videos (
  id          text primary key,
  spot_id     text not null,        -- a riding location from public/riding-locations.json
  author_id   text not null references users(id),
  file_key    text not null unique,
  bytes       integer not null,
  filmed_at   text not null,
  time_from   text not null check (time_from in ('file', 'rider')),
  lat         real not null,
  lon         real not null,
  place_from  text not null check (place_from in ('file', 'rider', 'spot')),
  felt_wind   real,                 -- knots between the gusts, as the rider felt it
  felt_gust   real,                 -- and in them
  note        text,                 -- the rider's words
  file        text not null,        -- JSON: what the file says of itself
  forecast    text,                 -- JSON: the forecast for the hour it was filmed, as it stood then
  created_at  text not null default (${NOW_SQL})
) strict;
create index videos_author on videos (author_id);
create index videos_spot on videos (spot_id, filmed_at);
`,
  },
  {
    // The rider's own phone can say where they stood. A check can't be changed
    // in place, so the table is made again.
    name: "videos/0002",
    sql: `
create table videos_next (
  id          text primary key,
  spot_id     text not null,
  author_id   text not null references users(id),
  file_key    text not null unique,
  bytes       integer not null,
  filmed_at   text not null,
  time_from   text not null check (time_from in ('file', 'rider')),
  lat         real not null,
  lon         real not null,
  place_from  text not null check (place_from in ('file', 'rider', 'phone', 'spot')),
  felt_wind   real,
  felt_gust   real,
  note        text,
  file        text not null,
  forecast    text,
  created_at  text not null default (${NOW_SQL})
) strict;
insert into videos_next select * from videos;
drop table videos;
alter table videos_next rename to videos;
create index videos_author on videos (author_id);
create index videos_spot on videos (spot_id, filmed_at);
`,
  },
];
