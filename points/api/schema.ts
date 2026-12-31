/** What earns points and is kept nowhere else: ratings, and upvotes on comments. */
import { NOW_SQL, type Migration } from "../../market/api/src/db.js";

/** After the comments and the videos, which it points at. */
export const POINTS_SCHEMA: readonly Migration[] = [
  {
    name: "points/0001",
    sql: `
-- How the conditions were at a spot, as a rider had them: one a day at each.
create table ratings (
  user_id     text not null references users(id),
  spot_id     text not null,     -- a riding location from public/riding-locations.json
  day         text not null,     -- in Dublin
  hour        text not null,     -- the hour it is of
  stars       integer not null check (stars between 1 and 5),
  wind        text check (wind in ('lighter', 'as-forecast', 'stronger')),
  water       text check (water in ('flat', 'choppy', 'waves')),
  forecast    text,              -- JSON: the forecast for the hour, as it stood then
  created_at  text not null default (${NOW_SQL}),
  primary key (user_id, spot_id, day)
) strict;
create index ratings_spot on ratings (spot_id, hour);

create table comment_upvotes (
  comment_id  text not null references comments(id) on delete cascade,
  user_id     text not null references users(id),
  created_at  text not null default (${NOW_SQL}),
  primary key (comment_id, user_id)
) strict;
create index comment_upvotes_user on comment_upvotes (user_id);

-- What the site's team made of a video, which says what it earns.
alter table videos add column verdict text
  check (verdict in ('webcam', 'webcam-grey', 'conditions', 'none'));
`,
  },
];
