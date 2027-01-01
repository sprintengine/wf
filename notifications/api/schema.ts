/** Favourite spots, and what is told of them (../shared/types.ts). */
import { NOW_SQL, type Migration } from "../../market/api/src/db.js";

export const NOTIFICATIONS_SCHEMA: readonly Migration[] = [
  {
    name: "notifications/0001",
    sql: `
create table favourite_spots (
  user_id   text not null references users(id),
  spot_id   text not null,                 -- a riding location from public/riding-locations.json
  place     integer not null,              -- the latest starred first
  primary key (user_id, spot_id)
) strict;
create index favourite_spots_spot on favourite_spots (spot_id);

-- Nobody has a row until they turn something off.
create table notification_settings (
  user_id   text primary key references users(id),
  replies   integer not null default 1,
  events    integer not null default 1,
  comments  integer not null default 1
) strict;

-- What is said is worked out as it is read, from what it points at. created_at
-- and push_after are the API's clock, not the database's.
create table notifications (
  id            text primary key,
  user_id       text not null references users(id),
  kind          text not null check (kind in ('reply', 'mention', 'event', 'comments')),
  subject_kind  text not null,             -- comments/shared/types.ts, CommentKind
  subject_id    text not null,
  created_at    text not null,
  read_at       text,
  push_after    text                       -- null once it is sent, or where it never is
) strict;
create index notifications_of on notifications (user_id, created_at desc);
create index notifications_subject on notifications (subject_kind, subject_id);
create index notifications_push on notifications (push_after) where push_after is not null;
-- Comments at one favourite spot are one row until it is read.
create unique index notifications_one_unread on notifications (user_id, subject_id)
  where kind = 'comments' and read_at is null;

-- The comments a notification is of.
create table notification_comments (
  notification_id  text not null references notifications(id) on delete cascade,
  comment_id       text not null,
  author_id        text not null references users(id),
  created_at       text not null,
  primary key (notification_id, comment_id)
) strict;
create index notification_comments_comment on notification_comments (comment_id);

-- The phones and computers that are told.
create table push_targets (
  endpoint    text primary key,
  user_id     text not null references users(id),
  p256dh      text not null,
  auth        text not null,
  created_at  text not null default (${NOW_SQL})
) strict;
create index push_targets_user on push_targets (user_id);

-- The site's own key for the push services, made the first time it is wanted.
create table push_key (
  only_one  integer primary key check (only_one = 1),
  jwk       text not null
) strict;
`,
  },
];
