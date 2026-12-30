/** Events on the map. */
import { NOW_SQL, type Migration } from "../../market/api/src/db.js";

export const EVENTS_SCHEMA: readonly Migration[] = [
  {
    name: "events/0001",
    sql: `
-- Events on the map (events/api). People are
-- rows of the site's users table, which the marketplace's migrations create:
-- those run first. An event that is taken down is deleted, with who was going.
create table events (
  id          text primary key,
  kind        text not null,
  title       text not null,
  spot_id     text not null,          -- a riding location from public/riding-locations.json
  day         text not null,          -- the day and both times are Irish
  time_from   text not null check (time_from glob '[0-9][0-9]:[0-9][0-9]'),
  time_to     text not null check (time_to glob '[0-9][0-9]:[0-9][0-9]'),
  by_name     text,                   -- the brand or club whose event it is
  details     text not null,
  photo_key   text,
  author_id   text not null references users(id),
  created_at  text not null default (${NOW_SQL}),
  check (time_from < time_to)
) strict;
create index events_day on events (day, time_from, id);
create index events_author on events (author_id);

create table event_going (
  event_id    text not null references events(id) on delete cascade,
  user_id     text not null references users(id),
  created_at  text not null default (${NOW_SQL}),
  primary key (event_id, user_id)
) strict;
create index event_going_user on event_going (user_id);

-- One flag per person per event. The team keeping an event clears its flags.
create table event_flags (
  event_id    text not null references events(id) on delete cascade,
  user_id     text not null references users(id),
  created_at  text not null default (${NOW_SQL}),
  primary key (event_id, user_id)
) strict;
`,
  },
  {
    name: "events/0002",
    sql: `
-- The photos people who are going add to an event: one row a photo. They go
-- with the event. added_at is the API's clock, not the database's.
create table event_photos (
  id          text primary key,
  event_id    text not null references events(id) on delete cascade,
  user_id     text not null references users(id),
  photo_key   text not null unique,
  added_at    text not null
) strict;
create index event_photos_event on event_photos (event_id, added_at, id);
create index event_photos_user on event_photos (user_id);
`,
  },
];
