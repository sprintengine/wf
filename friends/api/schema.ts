/** Who has added whom. */
import { NOW_SQL, type Migration } from "../../market/api/src/db.js";

export const FRIENDS_SCHEMA: readonly Migration[] = [
  {
    name: "friends/0001",
    sql: `
-- One row for each way round: two people are friends of each other when there
-- are both.
create table friends (
  user_id     text not null references users(id),
  friend_id   text not null references users(id),
  created_at  text not null default (${NOW_SQL}),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
) strict;
create index friends_of on friends (friend_id, created_at);

-- Whom somebody would not add back, so they are not asked again. Nobody is told.
create table friends_ignored (
  user_id     text not null references users(id),
  ignored_id  text not null references users(id),
  primary key (user_id, ignored_id)
) strict;
create index friends_ignored_who on friends_ignored (ignored_id);

create table friend_settings (
  user_id     text primary key references users(id),
  code        text not null unique,        -- what their link ends in
  by_email    integer not null default 1,  -- whether their email finds them
  show_online integer not null default 1   -- whether others see that they are online
) strict;

-- When each was last here. A row goes once it no longer says "online".
create table online (
  user_id     text primary key references users(id),
  seen_at     text not null
) strict;
`,
  },
];
