/** The sessions riders save. */
import { NOW_SQL, type Migration } from "../../market/api/src/db.js";

export const SESSIONS_SCHEMA: readonly Migration[] = [
  {
    name: "sessions/0001",
    sql: `
-- Sessions are kept until their rider deletes them. Being on the map is a
-- thing a saved session can be, for a day at a time.
create table saved_sessions (
  id          text primary key,
  user_id     text not null references users(id),
  day         text not null,
  km          real not null,
  minutes     integer not null,
  top_knots   real,
  jibes       integer not null,
  lon         real not null,   -- its mark, a point of its own line
  lat         real not null,
  lines       text not null,              -- SharedLine[] (sessions/shared/types.ts)
  published   integer not null,            -- on their profile and leaderboards
  sketch      text not null,               -- an SVG path in a 100 by 100 box
  map_from    text,              -- on the map for a day from here
  created_at  text not null default (${NOW_SQL})
) strict;
create index saved_sessions_rider on saved_sessions (user_id, day desc);
create index saved_sessions_on_map on saved_sessions (map_from desc, id desc)
  where map_from is not null;
create index saved_sessions_published on saved_sessions (day) where published;

-- One flag per person per session.
create table saved_session_flags (
  session_id   text not null references saved_sessions(id) on delete cascade,
  user_id      text not null references users(id),
  primary key (session_id, user_id)
) strict;

-- Watches that send their rides in (sessions/api/watches.ts). A watch makes a
-- row when it asks to be linked, and shows the code for its rider to type on
-- the site. The secret it sends with each ride is kept as a hash alone.
create table session_watches (
  id           text primary key,
  secret_hash  text not null unique,
  code         text not null,
  code_until   text not null,
  user_id      text references users(id),   -- null until the code is typed
  linked_at    text
) strict;
create unique index session_watches_code on session_watches (code)
  where user_id is null;
create index session_watches_rider on session_watches (user_id);
`,
  },
  {
    name: "sessions/0002",
    sql: `
-- The months and years whose winners are picked (sessions/api/awards.ts): a
-- period is 2027-01 or 2027, and is picked once.
create table award_periods (
  period      text primary key,
  settled_at  text not null
) strict;

-- Who won each, theirs for good. Riders level with each other each have one.
create table session_awards (
  id          text primary key,
  user_id     text not null references users(id),
  board       text not null,               -- Board (sessions/shared/types.ts)
  period      text not null references award_periods(period),
  value       real not null,
  seen        integer not null default 0,  -- whether its rider has been shown it
  unique (period, board, user_id)
) strict;
create index session_awards_rider on session_awards (user_id);
`,
  },
];
