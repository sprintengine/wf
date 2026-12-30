-- Reports, takedowns and the record of what the site's team did.

-- Why the team took a listing down, which its seller is told. A listing with a
-- reason stays removed: its seller can neither edit nor relist it.
alter table market_listings
  add column if not exists takedown_reason text;

create table if not exists market_reports (
  id          text primary key,
  listing_id  text not null references market_listings(id) on delete cascade,
  reporter_id text not null references users(id),
  reason      text not null,
  note        text,
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,                     -- null while the team has yet to look
  outcome     text check (outcome in ('removed', 'dismissed'))
);

-- One open report per member and listing: a second one replaces the first.
create unique index if not exists market_reports_open
  on market_reports (listing_id, reporter_id) where resolved_at is null;
create index if not exists market_reports_reporter
  on market_reports (reporter_id, created_at desc);

create table if not exists market_mod_log (
  id          text primary key,
  actor_id    text not null references users(id),
  action      text not null,
  target_type text not null check (target_type in ('listing', 'user')),
  target_id   text not null,
  reason      text,
  created_at  timestamptz not null default now()
);

-- How many sellers a member has asked for today is counted from the table.
create index if not exists market_contact_reveals_user
  on market_contact_reveals (user_id, created_at desc);
