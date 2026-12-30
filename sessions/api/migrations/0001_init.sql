-- Sessions shared on the map (sessions/api). Its own ledger,
-- sessions_migrations. Riders are rows of the site's `users` table, which the
-- marketplace's migrations create: those run first. A session is deleted a day
-- after it is shared, or when it is taken down: none is kept.
create table shared_sessions (
  id          text primary key,
  user_id     text not null references users(id),
  day         date not null,
  km          real not null,
  minutes     integer not null,
  top_knots   real,
  lon         double precision not null,   -- its mark, a point of its own line
  lat         double precision not null,
  lines       jsonb not null,              -- SharedLine[] (sessions/shared/types.ts)
  created_at  timestamptz(3) not null default now()
);
create index shared_sessions_newest on shared_sessions (created_at desc, id desc);
create index shared_sessions_rider on shared_sessions (user_id);

-- One flag per person per session.
create table shared_session_flags (
  session_id   text not null references shared_sessions(id) on delete cascade,
  user_id      text not null references users(id),
  primary key (session_id, user_id)
);
