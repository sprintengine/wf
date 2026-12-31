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
    name: "videos/0002",
    sql: `
-- Which way the camera looked, in degrees from north, and what the rider calls
-- the view. spot_id is the nearest spot, for a video from anywhere on the coast.
alter table videos add column facing real;
alter table videos add column facing_from text
  check (facing_from in ('file', 'compass', 'rider', 'sea'));
alter table videos add column name text;
`,
  },
];
