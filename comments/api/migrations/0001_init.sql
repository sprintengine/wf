-- Comments on the spot pages (comments/api). Its own ledger,
-- comments_migrations. Authors are rows of the site's `users` table, which the
-- marketplace's migrations create: those run first.
create table spot_comments (
  id          text primary key,
  spot_id     text not null,                 -- a riding location from public/riding-locations.json
  author_id   text not null references users(id),
  body        text not null,
  status      text not null default 'visible' check (status in ('visible', 'removed')),
  removed_by  text references users(id),
  created_at  timestamptz(3) not null default now()
);
-- A spot's comments, newest first.
create index spot_comments_spot on spot_comments (spot_id, created_at desc, id desc);

-- One report per person per comment. The team keeping a comment clears its reports.
create table spot_comment_reports (
  comment_id   text not null references spot_comments(id) on delete cascade,
  reporter_id  text not null references users(id),
  created_at   timestamptz not null default now(),
  primary key (comment_id, reporter_id)
);
