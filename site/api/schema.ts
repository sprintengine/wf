/** The people of the site, whom every other section's tables point at. */
import { NOW_SQL, type Migration } from "../../market/api/src/db.js";

export const SITE_SCHEMA: readonly Migration[] = [
  {
    name: "site/0001",
    sql: `
create table users (
  id               text primary key,            -- Clerk user id ("user_...")
  handle           text not null unique,        -- for @mentions and profile links
  display_name     text not null,
  avatar_url       text,
  county           text,
  bio              text,
  home_spot        text,                        -- the map's id for the spot they ride most
  wings            text,
  board            text,
  foil             text,
  role             text not null default 'member' check (role in ('member', 'staff')),
  suspended_until  text,
  contact_email    text,                        -- asked for when you sell, and only then
  auto_follow      integer not null default 1,  -- whether starting or replying to a thread follows it
  created_at       text not null default (${NOW_SQL}),
  updated_at       text not null default (${NOW_SQL}),
  -- When a person deleted their account. The row stays, emptied and renamed,
  -- so threads and reviews that point at it still read (site/api/forget.ts).
  deleted_at       text,
  check (length(handle) between 3 and 30 and handle not glob '*[^a-z0-9-]*')
) strict;

-- What the account keeps of the rider, so it follows them from device to
-- device: for now their own star rating (force5/src/stars.ts CustomRating, as
-- parseCustomRating leaves it), or null once they reset it. updated_at is when
-- the rider set or reset it, on whichever device: the newer of the account's
-- copy and a device's wins.
create table rider_profiles (
  user_id      text primary key references users(id) on delete cascade,
  custom_stars text,
  updated_at   text not null
) strict;
`,
  },
];
