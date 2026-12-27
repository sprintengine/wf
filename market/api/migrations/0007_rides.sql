-- What a member says they ride, for their community profile: the spot they
-- ride most, as the map's id for it, and their wings, board and foil in their
-- own words. It sits on users because the profile page edits it through
-- /api/me with the rest of the row.

alter table users
  add column if not exists home_spot text,
  add column if not exists wings text,
  add column if not exists board text,
  add column if not exists foil text;
