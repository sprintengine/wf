/** The community. Every table is prefixed community_. */
import { NOW_SQL, type Migration } from "../../market/api/src/db.js";

export const COMMUNITY_SCHEMA: readonly Migration[] = [
  {
    name: "community/0001",
    sql: `
create table community_categories (
  id       text primary key,
  name     text not null,
  position integer not null
) strict;

create table community_channels (
  id              text primary key,
  slug            text not null unique,
  category_id     text not null references community_categories(id),
  name            text not null,
  description     text not null default '',
  post_policy     text not null default 'everyone' check (post_policy in ('everyone', 'staff')),
  status          text not null default 'active' check (status in ('active', 'archived')),
  position        integer not null,
  thread_count    integer not null default 0,      -- threads not removed
  follower_count  integer not null default 0,
  last_message_at text
) strict;

create table community_tags (
  id         text primary key,
  channel_id text not null references community_channels(id) on delete cascade,
  label      text not null,
  position   integer not null,
  unique (channel_id, label)
) strict;

create table community_threads (
  n                 integer primary key,           -- what the search index knows the row by
  id                text not null unique,             -- short public id, see ids.ts
  channel_id        text not null references community_channels(id),
  author_id         text not null references users(id),
  title             text not null,
  slug              text not null,                 -- decoration in the URL; the id resolves
  spot_id           text,                          -- a riding location from public/riding-locations.json
  status            text not null default 'open' check (status in ('open', 'locked', 'removed')),
  pinned            integer not null default 0,
  locked_reason     text,
  last_seq          integer not null default 0,    -- highest message seq, drives unread
  reply_count       integer not null default 0,    -- visible messages after the opening post
  participant_count integer not null default 1,    -- distinct authors of visible messages
  last_message_at   text not null default (${NOW_SQL}),
  last_message_by   text references users(id),
  created_at        text not null default (${NOW_SQL})
) strict;

-- The channel list, by cursor: pinned first, then most recent activity.
create index community_threads_channel
  on community_threads (channel_id, pinned desc, last_message_at desc, id);
-- The home feed.
create index community_threads_feed
  on community_threads (last_message_at desc, id) where status <> 'removed';
create index community_threads_author
  on community_threads (author_id, created_at desc);

create table community_thread_tags (
  thread_id text not null references community_threads(id) on delete cascade,
  tag_id    text not null references community_tags(id) on delete cascade,
  primary key (thread_id, tag_id)
) strict;

create index community_thread_tags_tag
  on community_thread_tags (tag_id);

-- Everything that is said. The opening post is seq 0; unique (thread_id, seq)
-- is also the index the stream pages on.
create table community_messages (
  n           integer primary key,                     -- what the search index knows the row by
  id          text not null unique,
  thread_id   text not null references community_threads(id) on delete cascade,
  seq         integer not null check (seq >= 0),
  author_id   text not null references users(id),
  body        text not null,
  reply_to_id text references community_messages(id),   -- a reference, never a parent: the stream stays flat
  reactions   text not null default '{}',               -- {"<emoji>": count}, denormalised from community_reactions
  status      text not null default 'visible' check (status in ('visible', 'removed')),
  removed_by  text references users(id),
  edited_at   text,
  created_at  text not null default (${NOW_SQL}),
  constraint community_messages_thread_seq unique (thread_id, seq)
) strict;

create index community_messages_author
  on community_messages (author_id, created_at desc);

create table community_message_photos (
  id          text primary key,
  message_id  text not null references community_messages(id) on delete cascade,
  storage_key text not null unique,
  url         text not null,
  width       integer,
  height      integer,
  position    integer not null default 0,
  created_at  text not null default (${NOW_SQL})
) strict;

create index community_message_photos_message
  on community_message_photos (message_id, position);

create table community_reactions (
  message_id text not null references community_messages(id) on delete cascade,
  user_id    text not null references users(id),
  emoji      text not null,
  created_at text not null default (${NOW_SQL}),
  primary key (message_id, user_id, emoji)
) strict;

create table community_mentions (
  message_id text not null references community_messages(id) on delete cascade,
  user_id    text not null references users(id),
  primary key (message_id, user_id)
) strict;

create index community_mentions_user
  on community_mentions (user_id);

-- Reading needs no row in users: a signed-in viewer can read before they
-- have ever written anything.
create table community_reads (
  user_id       text not null,
  thread_id     text not null references community_threads(id) on delete cascade,
  last_read_seq integer not null,
  updated_at    text not null default (${NOW_SQL}),
  primary key (user_id, thread_id)
) strict;

-- When the viewer last looked at a channel: the unread count in the rail.
create table community_channel_seen (
  user_id    text not null,
  channel_id text not null references community_channels(id) on delete cascade,
  seen_at    text not null default (${NOW_SQL}),
  primary key (user_id, channel_id)
) strict;

create table community_follows (
  user_id     text not null references users(id),
  target_type text not null check (target_type in ('thread', 'channel')),
  target_id   text not null,
  level       text not null default 'all' check (level in ('all', 'mentions', 'none')),
  source      text not null default 'manual' check (source in ('auto', 'manual')),
  created_at  text not null default (${NOW_SQL}),
  primary key (user_id, target_type, target_id)
) strict;

-- Who to tell when something happens to a target.
create index community_follows_target
  on community_follows (target_type, target_id);

create table community_notifications (
  id         text primary key,
  user_id    text not null references users(id),
  kind       text not null check (kind in ('reply', 'mention', 'thread', 'reaction', 'report')),
  thread_id  text references community_threads(id) on delete cascade,
  message_id text references community_messages(id) on delete cascade,
  actor_id   text references users(id),              -- the latest
  -- Everyone folded into the row, most recent first, as a JSON list, so the
  -- bell can say "Tomás and Niamh replied".
  actor_ids  text not null default '[]',
  emoji      text,
  count      integer not null default 1,
  read_at    text,
  created_at text not null default (${NOW_SQL}),
  -- When the row last took an event, which is what the list sorts on.
  updated_at text not null default (${NOW_SQL})
) strict;

create index community_notifications_user
  on community_notifications (user_id, read_at, created_at desc);
-- One unread reply row per person and thread: a second reply folds into it.
create unique index community_notifications_unread
  on community_notifications (user_id, thread_id)
  where read_at is null and kind = 'reply';
-- One unread reaction row per person and message.
create unique index community_notifications_unread_reaction
  on community_notifications (user_id, message_id)
  where read_at is null and kind = 'reaction';
-- The bell's list, by cursor.
create index community_notifications_list
  on community_notifications (user_id, updated_at desc, id);

create table community_reports (
  id          text primary key,
  reporter_id text not null references users(id),
  message_id  text not null references community_messages(id) on delete cascade,
  reason      text not null,
  note        text,
  created_at  text not null default (${NOW_SQL})
) strict;

create index community_reports_reporter
  on community_reports (reporter_id, created_at desc);

create table community_mod_log (
  id          text primary key,
  actor_id    text not null references users(id),
  action      text not null,
  target_type text not null,
  target_id   text not null,
  reason      text,
  created_at  text not null default (${NOW_SQL})
) strict;

create index community_mod_log_recent
  on community_mod_log (created_at desc);

-- The words of titles and messages, kept in step by the triggers.
create virtual table community_threads_search using fts5 (
  title, content = 'community_threads', content_rowid = 'n', tokenize = 'porter unicode61'
);
create trigger community_threads_search_insert after insert on community_threads begin
  insert into community_threads_search (rowid, title) values (new.n, new.title);
end;
create trigger community_threads_search_delete after delete on community_threads begin
  insert into community_threads_search (community_threads_search, rowid, title) values ('delete', old.n, old.title);
end;
create trigger community_threads_search_update after update of title on community_threads begin
  insert into community_threads_search (community_threads_search, rowid, title) values ('delete', old.n, old.title);
  insert into community_threads_search (rowid, title) values (new.n, new.title);
end;
create virtual table community_messages_search using fts5 (
  body, content = 'community_messages', content_rowid = 'n', tokenize = 'porter unicode61'
);
create trigger community_messages_search_insert after insert on community_messages begin
  insert into community_messages_search (rowid, body) values (new.n, new.body);
end;
create trigger community_messages_search_delete after delete on community_messages begin
  insert into community_messages_search (community_messages_search, rowid, body) values ('delete', old.n, old.body);
end;
create trigger community_messages_search_update after update of body on community_messages begin
  insert into community_messages_search (community_messages_search, rowid, body) values ('delete', old.n, old.body);
  insert into community_messages_search (rowid, body) values (new.n, new.body);
end;

-- The only rows a migration ever writes: the categories, the ten channels and
-- their tags. No threads, messages or people. The ids are seed.ts's.
insert into community_categories (id, name, position) values
  ('ee6349ac1a7460a4', 'Community', 0),
  ('6e63eebea346135d', 'Gear', 1),
  ('c4ebdf190ddc57c9', 'Riding', 2),
  ('cfdd0f61d04a3328', 'Social', 3);
insert into community_channels (id, slug, category_id, name, description, post_policy, position) values
  ('1240e192042cd2fb', 'announcements', 'ee6349ac1a7460a4', 'Announcements',
   'News about the site, from the people who run it.', 'staff', 0),
  ('c470b8b1a198d587', 'general', 'ee6349ac1a7460a4', 'General',
   'Anything wingfoiling that has no better home.', 'everyone', 1),
  ('ed637c2d524cadf5', 'wings', '6e63eebea346135d', 'Wings',
   'Sizes, reviews, repairs and what is new.', 'everyone', 0),
  ('4ab1aae88b98fd49', 'boards', '6e63eebea346135d', 'Boards',
   'Volume, shapes, reviews and repairs.', 'everyone', 1),
  ('8f849dec168cb635', 'foils', '6e63eebea346135d', 'Foils',
   'Front wings, masts, stabilisers and how they go together.', 'everyone', 2),
  ('dc8382e9193a9dab', 'spots-and-conditions', 'c4ebdf190ddc57c9', 'Spots and conditions',
   'Where to launch, what to watch for and how it is today.', 'everyone', 0),
  ('22f8bcfbba9c72b0', 'sessions', 'c4ebdf190ddc57c9', 'Sessions',
   'Who is going out, where and when.', 'everyone', 1),
  ('aebbb4e44e27be6c', 'technique', 'c4ebdf190ddc57c9', 'Technique',
   'Getting up, staying up, gybes, tacks and the rest.', 'everyone', 2),
  ('553a173aa6998e3b', 'meetups', 'cfdd0f61d04a3328', 'Meetups',
   'Days out, demo days and getting together off the water.', 'everyone', 0),
  ('76b0d6cbd4e23f65', 'off-topic', 'cfdd0f61d04a3328', 'Off-topic',
   'Everything else.', 'everyone', 1);
insert into community_tags (id, channel_id, label, position) values
  ('f6151f6411f9fd23', 'ed637c2d524cadf5', 'Question', 0),
  ('918bea346f7f4a84', 'ed637c2d524cadf5', 'Review', 1),
  ('a306f4c5823a4f85', 'ed637c2d524cadf5', 'Sizing', 2),
  ('3d4ab2a770697d07', 'ed637c2d524cadf5', 'Repair', 3),
  ('d77b818c5d47fb5b', 'ed637c2d524cadf5', 'New release', 4),
  ('688d652bf46a9b59', '4ab1aae88b98fd49', 'Question', 0),
  ('6fec69bf8fd6350e', '4ab1aae88b98fd49', 'Review', 1),
  ('3dc5b4ebd3f141e5', '4ab1aae88b98fd49', 'Sizing', 2),
  ('ebc7a06406105101', '4ab1aae88b98fd49', 'Repair', 3),
  ('cd96c3f53f1b75e6', '4ab1aae88b98fd49', 'New release', 4),
  ('624c2b53c239f81c', '8f849dec168cb635', 'Question', 0),
  ('04b8f6d52f800ed6', '8f849dec168cb635', 'Review', 1),
  ('92309f54c0ebe5f5', '8f849dec168cb635', 'Sizing', 2),
  ('499a70474353c1cd', '8f849dec168cb635', 'Repair', 3),
  ('dd32998c853209bb', '8f849dec168cb635', 'New release', 4),
  ('5871516bf5c9795e', 'dc8382e9193a9dab', 'Question', 0),
  ('28f98dfe99b77a8c', 'dc8382e9193a9dab', 'Conditions', 1),
  ('e8e80f8fb02bcd0e', 'dc8382e9193a9dab', 'Access', 2),
  ('6e88626a347dcae4', 'dc8382e9193a9dab', 'Hazard', 3),
  ('53f2643be3e760ac', 'dc8382e9193a9dab', 'Leinster', 4),
  ('301ab6d7faa5d8b0', 'dc8382e9193a9dab', 'Munster', 5),
  ('4b4220d0a8e42257', 'dc8382e9193a9dab', 'Connacht', 6),
  ('44f75b65342c55b7', 'dc8382e9193a9dab', 'Ulster', 7),
  ('791c6f0bb6c12089', '22f8bcfbba9c72b0', 'Dublin', 0),
  ('bbf82d8cbb6420fe', '22f8bcfbba9c72b0', 'East', 1),
  ('09714adc28d93ac2', '22f8bcfbba9c72b0', 'South', 2),
  ('51448b667f48f714', '22f8bcfbba9c72b0', 'West', 3),
  ('aafb6930ad39388e', '22f8bcfbba9c72b0', 'North', 4),
  ('c44daf6f1e4ee449', '553a173aa6998e3b', 'Dublin', 0),
  ('0a1555478d4193c6', '553a173aa6998e3b', 'East', 1),
  ('4789142c285aff00', '553a173aa6998e3b', 'South', 2),
  ('ce15d47cf87c4eaa', '553a173aa6998e3b', 'West', 3),
  ('3bd4bd84b542d2ae', '553a173aa6998e3b', 'North', 4),
  ('282afa6534f7c441', 'aebbb4e44e27be6c', 'Question', 0),
  ('df6382fa6f2e2048', 'aebbb4e44e27be6c', 'Beginner', 1),
  ('baa76a2d72b0b6b1', 'aebbb4e44e27be6c', 'Gybes and tacks', 2),
  ('051fd6165f83b542', 'aebbb4e44e27be6c', 'Jumps', 3),
  ('08f1b37a628e3b6b', 'aebbb4e44e27be6c', 'Waves', 4),
  ('3a6ad9dee7a99ab4', 'aebbb4e44e27be6c', 'Light wind', 5);
`,
  },
];
