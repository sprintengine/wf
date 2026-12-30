/** What Gust has spent. */
import { NOW_SQL, type Migration } from "../../market/api/src/db.js";

export const COMPANION_SCHEMA: readonly Migration[] = [
  {
    name: "companion/0001",
    sql: `
-- Gust's spend, one row per calendar month (UTC), added to after every model
-- call (companion/api/budget.ts). Micro-dollars at list price, rounded up per
-- call: an estimate that errs high, compared with COMPANION_MONTHLY_BUDGET_USD.
create table companion_usage (
  month text primary key check (month glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
  calls integer not null default 0,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cache_read_tokens integer not null default 0,
  cache_write_tokens integer not null default 0,
  cost_micro_usd integer not null default 0,
  updated_at text not null default (${NOW_SQL})
) strict;
`,
  },
];
