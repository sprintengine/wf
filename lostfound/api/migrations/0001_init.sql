-- Lost and found (lostfound/api). Its own ledger, lostfound_migrations. People
-- are rows of the site's `users` table, which the marketplace's migrations
-- create: those run first. A report that is taken down is deleted, and the
-- answers to it, with the addresses in them, go with it.
create table lost_found_reports (
  id          text primary key,
  kind        text not null check (kind in ('lost', 'found')),
  item        text not null,
  spot_id     text not null,                 -- a riding location from public/riding-locations.json
  day_from    date not null,
  day_to      date not null,
  hidden      boolean not null default false, -- its author keeps the details and the photo back
  details     text not null,
  photo_key   text,
  author_id   text not null references users(id),
  settled     boolean not null default false, -- its author said yes to an answer
  created_at  timestamptz(3) not null default now(),
  check (day_from <= day_to)
);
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
  created_at    timestamptz(3) not null default now(),
  unique (report_id, author_id)
);
create index lost_found_answers_author on lost_found_answers (author_id);

-- One flag per person per report. The team keeping a report clears its flags.
create table lost_found_flags (
  report_id    text not null references lost_found_reports(id) on delete cascade,
  user_id      text not null references users(id),
  created_at   timestamptz not null default now(),
  primary key (report_id, user_id)
);
