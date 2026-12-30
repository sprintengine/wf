import type { Db } from "../../market/api/src/db.js";
import { NO_USAGE, type MonthUsage, type UsageLedger } from "./budget.js";

interface UsageRow {
  calls: number;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  cost_micro_usd: number;
}

/** Gust's monthly totals in `companion_usage` (./schema.ts). */
export function sqliteLedger(sql: Db): UsageLedger {
  return {
    async read(month) {
      const [row] = await sql<UsageRow[]>`
        select calls, input_tokens, output_tokens, cache_read_tokens,
               cache_write_tokens, cost_micro_usd
        from companion_usage where month = ${month}`;
      if (!row) return NO_USAGE;
      return {
        calls: row.calls,
        inputTokens: row.input_tokens,
        outputTokens: row.output_tokens,
        cacheReadTokens: row.cache_read_tokens,
        cacheWriteTokens: row.cache_write_tokens,
        costMicros: row.cost_micro_usd,
      };
    },
    async add(month, u: MonthUsage) {
      await sql`
        insert into companion_usage as t (
          month, calls, input_tokens, output_tokens, cache_read_tokens,
          cache_write_tokens, cost_micro_usd, updated_at
        ) values (
          ${month}, ${u.calls}, ${u.inputTokens}, ${u.outputTokens},
          ${u.cacheReadTokens}, ${u.cacheWriteTokens}, ${u.costMicros}, ${new Date()}
        )
        on conflict (month) do update set
          calls = t.calls + excluded.calls,
          input_tokens = t.input_tokens + excluded.input_tokens,
          output_tokens = t.output_tokens + excluded.output_tokens,
          cache_read_tokens = t.cache_read_tokens + excluded.cache_read_tokens,
          cache_write_tokens = t.cache_write_tokens + excluded.cache_write_tokens,
          cost_micro_usd = t.cost_micro_usd + excluded.cost_micro_usd,
          updated_at = excluded.updated_at`;
    },
  };
}
