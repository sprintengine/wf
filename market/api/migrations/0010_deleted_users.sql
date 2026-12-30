-- When a person deleted their account. The row stays, emptied and renamed, so
-- threads and reviews that point at it still read (site/api/forget.ts).
alter table users add column if not exists deleted_at timestamptz;
