/** Comments, on whatever on the site has them (../shared/types.ts, CommentKind). */
import { NOW_SQL, type Migration } from "../../market/api/src/db.js";

/** Comments go when what they are on is deleted, however that comes about. */
const goesWith = (table: string, kind: string) => `
create trigger comments_go_with_${table} after delete on ${table} begin
  delete from comments where kind = '${kind}' and subject_id = old.id;
end;`;

/** Last of the sections: its triggers are on the others' tables. */
export const COMMENTS_SCHEMA: readonly Migration[] = [
  {
    name: "comments/0001",
    sql: `
create table comments (
  id          text primary key,
  kind        text not null
              check (kind in ('spots', 'events', 'activities', 'lost-found', 'listings')),
  subject_id  text not null,                 -- the id of what it is on
  author_id   text not null references users(id),
  body        text not null,
  status      text not null default 'visible' check (status in ('visible', 'removed')),
  removed_by  text references users(id),
  created_at  text not null default (${NOW_SQL})
) strict;
-- One thing's comments, newest first.
create index comments_on on comments (kind, subject_id, created_at desc, id desc);
create index comments_author on comments (author_id);

-- One report per person per comment. The team keeping a comment clears its reports.
create table comment_reports (
  comment_id   text not null references comments(id) on delete cascade,
  reporter_id  text not null references users(id),
  created_at   text not null default (${NOW_SQL}),
  primary key (comment_id, reporter_id)
) strict;
${goesWith("events", "events")}
${goesWith("saved_sessions", "activities")}
${goesWith("lost_found_reports", "lost-found")}
${goesWith("market_listings", "listings")}
`,
  },
];
