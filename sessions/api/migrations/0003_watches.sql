-- Watches that send their rides in (sessions/api/watches.ts). A watch makes a
-- row when it asks to be linked, and shows the code for its rider to type on
-- the site. The secret it sends with each ride is kept as a hash alone.
create table session_watches (
  id           text primary key,
  secret_hash  text not null unique,
  code         text not null,
  code_until   timestamptz(3) not null,
  user_id      text references users(id),   -- null until the code is typed
  linked_at    timestamptz(3)
);
create unique index session_watches_code on session_watches (code)
  where user_id is null;
create index session_watches_rider on session_watches (user_id);
