-- Sessions are kept until their rider deletes them. Being on the map is now a
-- thing a saved session can be, for a day at a time. The sessions shared
-- before this were promised to be deleted, so they are, with their table.
drop table shared_session_flags;
drop table shared_sessions;

create table saved_sessions (
  id          text primary key,
  user_id     text not null references users(id),
  day         date not null,
  km          real not null,
  minutes     integer not null,
  top_knots   real,
  jibes       integer not null,
  lon         double precision not null,   -- its mark, a point of its own line
  lat         double precision not null,
  lines       jsonb not null,              -- SharedLine[] (sessions/shared/types.ts)
  published   boolean not null,            -- on their profile and leaderboards
  sketch      text not null,               -- an SVG path in a 100 by 100 box
  map_from    timestamptz(3),              -- on the map for a day from here
  created_at  timestamptz(3) not null default now()
);
create index saved_sessions_rider on saved_sessions (user_id, day desc);
create index saved_sessions_on_map on saved_sessions (map_from desc, id desc)
  where map_from is not null;
create index saved_sessions_published on saved_sessions (day) where published;

-- One flag per person per session.
create table saved_session_flags (
  session_id   text not null references saved_sessions(id) on delete cascade,
  user_id      text not null references users(id),
  primary key (session_id, user_id)
);
