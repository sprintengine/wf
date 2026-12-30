/** The app’s star-condition alerts. */
import { NOW_SQL, type Migration } from "../../market/api/src/db.js";

export const ALERTS_SCHEMA: readonly Migration[] = [
  {
    name: "alerts/0001",
    sql: `
-- Star-condition alerts (alerts/api).
-- nothing here references another section's tables.

-- One row per install. No account: the app holds the secret, this the hash.
create table alerts_devices (
  id                text primary key,
  installation_id   text not null,
  secret_hash       text not null,
  -- One install per token: a token registered again is taken from the old row.
  expo_push_token   text unique,
  platform          text not null check (platform in ('ios', 'android')),
  app_variant       text not null check (app_variant in ('development', 'staging', 'production')),
  app_version       text not null,
  timezone          text not null,
  rider             text not null,
  quiet_hours       integer not null default 1,
  app_updates       integer not null default 1,
  -- The whole list of rules, replaced at once (at most 20, alerts/shared/protocol.ts).
  rules             text not null default '[]',
  created_at        text not null default (${NOW_SQL}),
  updated_at        text not null default (${NOW_SQL}),
  rules_updated_at  text not null default (${NOW_SQL}),
  last_seen_at      text not null default (${NOW_SQL})
) strict;
create index alerts_devices_seen on alerts_devices (last_seen_at);

-- What each device has been told about each window: rule, spot, Irish day.
create table alerts_notices (
  device_id   text not null references alerts_devices (id) on delete cascade,
  rule_id     text not null,
  spot_id     text not null,
  day         text not null,
  rule_sig    text not null,
  start_at    text not null,
  end_at      text not null,
  stars       integer not null,
  state       text not null check (state in ('told', 'off')),
  sent_count  integer not null default 1,
  updated_at  text not null default (${NOW_SQL}),
  primary key (device_id, rule_id, spot_id, day)
) strict;
create index alerts_notices_end on alerts_notices (end_at);

-- Notifications waiting: due now, or at 07:00 after quiet hours.
create table alerts_outbox (
  id             integer primary key autoincrement,
  device_id      text not null references alerts_devices (id) on delete cascade,
  key            text not null,
  kind           text not null,
  deliver_after  text not null,
  expires_at     text not null,
  message        text not null,
  attempts       integer not null default 0,
  unique (device_id, key)
) strict;
create index alerts_outbox_due on alerts_outbox (deliver_after);

-- Expo push tickets whose receipts are still to be read.
create table alerts_tickets (
  id          text primary key,
  device_id   text not null references alerts_devices (id) on delete cascade,
  token       text not null,
  created_at  text not null default (${NOW_SQL})
) strict;
create index alerts_tickets_created on alerts_tickets (created_at);

-- The last run evaluated, announcements made: a little shared memory.
create table alerts_state (
  key         text primary key,
  value       text not null,
  updated_at  text not null default (${NOW_SQL})
) strict;
`,
  },
];
