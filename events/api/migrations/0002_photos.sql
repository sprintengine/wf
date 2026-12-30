-- The photos people who are going add to an event: one row a photo. They go
-- with the event. `added_at` is the API's clock, not the database's.
create table event_photos (
  id          text primary key,
  event_id    text not null references events(id) on delete cascade,
  user_id     text not null references users(id),
  photo_key   text not null unique,
  added_at    timestamptz(3) not null
);
create index event_photos_event on event_photos (event_id, added_at, id);
create index event_photos_user on event_photos (user_id);
