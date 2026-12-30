/** Lost and found. */
import { NOW_SQL, type Migration } from "../../market/api/src/db.js";

export const LOST_FOUND_SCHEMA: readonly Migration[] = [
  {
    name: "lostfound/0001",
    sql: `
-- Lost and found (lostfound/api). People
-- are rows of the site's users table, which the marketplace's migrations
-- create: those run first. A report that is taken down is deleted, and the
-- answers to it, with the addresses in them, go with it.
create table lost_found_reports (
  id          text primary key,
  kind        text not null check (kind in ('lost', 'found')),
  item        text not null,
  spot_id     text not null,                 -- a riding location from public/riding-locations.json
  day_from    text not null,
  day_to      text not null,
  hidden      integer not null default 0, -- its author keeps the details and the photo back
  details     text not null,
  photo_key   text,
  author_id   text not null references users(id),
  settled     integer not null default 0, -- its author said yes to an answer
  created_at  text not null default (${NOW_SQL}),
  check (day_from <= day_to)
) strict;
create index lost_found_reports_open on lost_found_reports (created_at desc, id desc)
  where not settled;
create index lost_found_reports_author on lost_found_reports (author_id);

-- "That's mine", to a find, or "I found it", to a loss: one a person. Each
-- side's address is kept only for the other, and shown on a yes.
create table lost_found_answers (
  id            text primary key,
  report_id     text not null references lost_found_reports(id) on delete cascade,
  author_id     text not null references users(id),
  message       text not null,
  email         text not null,
  state         text not null default 'waiting' check (state in ('waiting', 'yes', 'no')),
  reply_email   text,                         -- the report's author's, given with a yes
  created_at    text not null default (${NOW_SQL}),
  unique (report_id, author_id)
) strict;
create index lost_found_answers_author on lost_found_answers (author_id);

-- One flag per person per report. The team keeping a report clears its flags.
create table lost_found_flags (
  report_id    text not null references lost_found_reports(id) on delete cascade,
  user_id      text not null references users(id),
  created_at   text not null default (${NOW_SQL}),
  primary key (report_id, user_id)
) strict;
`,
  },
];
