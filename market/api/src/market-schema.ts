/** The marketplace. Every table is prefixed market_. */
import { NOW_SQL, type Migration } from "./db.js";

export const MARKET_SCHEMA: readonly Migration[] = [
  {
    name: "market/0001",
    sql: `
create table market_listings (
  n               integer primary key,          -- what the search index knows the row by
  id              text not null unique,         -- short public id, see ids.ts
  seller_id       text not null references users(id),
  title           text not null,
  description     text not null,
  category        text not null,
  condition       text not null,
  brand           text,
  size_label      text,
  year            integer,
  price_cents     integer not null check (price_cents >= 0),
  currency        text not null default 'EUR' check (currency in ('EUR', 'GBP')),
  county          text not null,
  town            text,
  status          text not null default 'active' check (status in ('active', 'sold', 'removed')),
  -- Why the team took it down, which its seller is told. A listing with a
  -- reason stays removed: its seller can neither edit nor relist it.
  takedown_reason text,
  created_at      text not null default (${NOW_SQL}),
  updated_at      text not null default (${NOW_SQL}),
  sold_at         text
) strict;
create index market_listings_browse on market_listings (status, created_at desc, id);
create index market_listings_seller on market_listings (seller_id, created_at desc);
create index market_listings_category on market_listings (category) where status = 'active';
create index market_listings_county on market_listings (county) where status = 'active';

-- The words of every listing, kept in step by the triggers.
create virtual table market_search using fts5 (
  title, brand, description,
  content = 'market_listings', content_rowid = 'n', tokenize = 'porter unicode61'
);
create trigger market_search_insert after insert on market_listings begin
  insert into market_search (rowid, title, brand, description)
  values (new.n, new.title, new.brand, new.description);
end;
create trigger market_search_delete after delete on market_listings begin
  insert into market_search (market_search, rowid, title, brand, description)
  values ('delete', old.n, old.title, old.brand, old.description);
end;
create trigger market_search_update after update of title, brand, description on market_listings begin
  insert into market_search (market_search, rowid, title, brand, description)
  values ('delete', old.n, old.title, old.brand, old.description);
  insert into market_search (rowid, title, brand, description)
  values (new.n, new.title, new.brand, new.description);
end;

create table market_listing_photos (
  id          text primary key,
  listing_id  text not null references market_listings(id) on delete cascade,
  storage_key text not null unique,
  url         text not null,
  width       integer,
  height      integer,
  position    integer not null default 0,
  created_at  text not null default (${NOW_SQL})
) strict;
create index market_listing_photos_listing on market_listing_photos (listing_id, position);

create table market_saved (
  user_id    text not null,                    -- Clerk user id; a viewer can save before they have a profile
  listing_id text not null references market_listings(id) on delete cascade,
  created_at text not null default (${NOW_SQL}),
  primary key (user_id, listing_id)
) strict;

-- A signed-in viewer asking for a seller's contact details. This is the
-- marketplace's record of an enquiry: it gates reviews (you rate someone you
-- actually contacted) and gives the seller an enquiry count per listing.
create table market_contact_reveals (
  user_id    text not null,
  listing_id text not null references market_listings(id) on delete cascade,
  created_at text not null default (${NOW_SQL}),
  primary key (user_id, listing_id)
) strict;
create index market_contact_reveals_user on market_contact_reveals (user_id, created_at desc);

create table market_reviews (
  id          text primary key,
  seller_id   text not null references users(id),
  reviewer_id text not null references users(id),
  listing_id  text not null references market_listings(id) on delete cascade,
  rating      integer not null check (rating between 1 and 5),
  comment     text,
  created_at  text not null default (${NOW_SQL}),
  updated_at  text not null default (${NOW_SQL}),
  unique (reviewer_id, listing_id),
  check (seller_id <> reviewer_id)
) strict;
create index market_reviews_seller on market_reviews (seller_id, created_at desc);

create table market_reports (
  id          text primary key,
  listing_id  text not null references market_listings(id) on delete cascade,
  reporter_id text not null references users(id),
  reason      text not null,
  note        text,
  created_at  text not null default (${NOW_SQL}),
  resolved_at text,                            -- null while the team has yet to look
  outcome     text check (outcome in ('removed', 'dismissed'))
) strict;
-- One open report per member and listing: a second one replaces the first.
create unique index market_reports_open on market_reports (listing_id, reporter_id)
  where resolved_at is null;
create index market_reports_reporter on market_reports (reporter_id, created_at desc);

create table market_mod_log (
  id          text primary key,
  actor_id    text not null references users(id),
  action      text not null,
  target_type text not null check (target_type in ('listing', 'user')),
  target_id   text not null,
  reason      text,
  created_at  text not null default (${NOW_SQL})
) strict;

-- One row per person with the numbers every listing card shows.
create view market_seller_stats as
  select u.id as user_id,
         (select count(*) from market_listings l where l.seller_id = u.id and l.status = 'active') as active_count,
         (select count(*) from market_listings l where l.seller_id = u.id and l.status = 'sold') as sold_count,
         (select count(*) from market_listings l where l.seller_id = u.id and l.status <> 'removed') as listing_count,
         (select round(avg(r.rating), 2) from market_reviews r where r.seller_id = u.id) as rating_avg,
         (select count(*) from market_reviews r where r.seller_id = u.id) as rating_count
  from users u;
`,
  },
];
