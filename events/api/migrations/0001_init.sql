-- Events on the map (events/api). Its own ledger, events_migrations. People are
-- rows of the site's `users` table, which the marketplace's migrations create:
-- those run first. An event that is taken down is deleted, with who was going.
create table events (
  id          text primary key,
  kind        text not null,
  title       text not null,
  spot_id     text not null,          -- a riding location from public/riding-locations.json
  day         date not null,          -- the day and both times are Irish
  time_from   text not null check (time_from ~ '^\d\d:\d\d$'),
  time_to     text not null check (time_to ~ '^\d\d:\d\d$'),
  by_name     text,                   -- the brand or club whose event it is
  details     text not null,
  photo_key   text,
  author_id   text not null references users(id),
  created_at  timestamptz(3) not null default now(),
  check (time_from < time_to)
);
create index events_day on events (day, time_from, id);
create index events_author on events (author_id);

create table event_going (
  event_id    text not null references events(id) on delete cascade,
  user_id     text not null references users(id),
  created_at  timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index event_going_user on event_going (user_id);

-- One flag per person per event. The team keeping an event clears its flags.
create table event_flags (
  event_id    text not null references events(id) on delete cascade,
  user_id     text not null references users(id),
  created_at  timestamptz not null default now(),
  primary key (event_id, user_id)
);
