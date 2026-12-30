/**
 * The site's one database: SQLite. In production it is the store inside the
 * Durable Object that runs the API (../cloudflare/worker.ts); in development
 * and in tests it is node:sqlite (./db-node.ts). Both answer at once, so what
 * is here is only a way to write queries.
 *
 *   sql`select * from users where id = ${id}`   a query, run when awaited
 *   sql`... ${on ? sql`and x = 1` : sql``}`     a fragment, put in as it stands
 *   sql`... where id in ${sql(ids)}`            a list
 *   sql("table_name")                           a name
 *   sql`insert into t ${sql({ a: 1 })}`         a row; after `set`, its columns
 *
 * Going in, a Date is its ISO text and a boolean 0 or 1. Coming out, a column
 * that names a moment (MOMENT) is a Date; a boolean is a number and JSON is
 * text, for the repo that asked to turn.
 */

export type SqlValue = string | number | null;
/** As much of a SQLite store as the repos need. */
export interface SqliteStore {
  all(query: string, params: SqlValue[]): Record<string, unknown>[];
  /** Several statements at once, with no parameters: a migration. */
  script(sql: string): void;
  /** Runs `work` in a transaction, undone when it throws. */
  transaction<T>(work: () => Promise<T>): Promise<T>;
  close(): void;
}

const MOMENT = /(_at|_since|_until|_after|At)$|^map_from$/;

interface Built {
  text: string;
  params: SqlValue[];
}

class Name {
  constructor(readonly name: string) {}
}
class List {
  constructor(readonly values: readonly (string | number)[]) {}
}
class Columns {
  constructor(readonly row: Record<string, unknown>) {}
}

function param(value: unknown): SqlValue {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value === null || typeof value === "string" || typeof value === "number")
    return value;
  throw new TypeError(`Not a value a query can carry: ${typeof value}`);
}

const quoted = (name: string) => `"${name.replace(/"/g, '""')}"`;

/** A query, or a piece of one. It runs when it is awaited, once each time. */
export class Query<T> implements PromiseLike<T> {
  constructor(
    private readonly strings: readonly string[],
    private readonly values: readonly unknown[],
    private readonly run: (built: Built) => Promise<unknown>,
  ) {}

  build(into: Built = { text: "", params: [] }): Built {
    this.strings.forEach((text, i) => {
      into.text += text;
      if (i >= this.values.length) return;
      const value = this.values[i];
      if (value instanceof Query) value.build(into);
      else if (value instanceof Name) into.text += quoted(value.name);
      else if (value instanceof List) {
        // One parameter however long the list is: a Durable Object's query
        // takes a hundred.
        into.text += "(select value from json_each(?))";
        into.params.push(JSON.stringify(value.values));
      } else if (value instanceof Columns) {
        const names = Object.keys(value.row);
        into.text += /\bset\s*$/i.test(into.text)
          ? names.map((n) => `${quoted(n)} = ?`).join(", ")
          : `(${names.map(quoted).join(", ")}) values (${names.map(() => "?").join(", ")})`;
        into.params.push(...names.map((n) => param(value.row[n])));
      } else {
        into.text += "?";
        into.params.push(param(value));
      }
    });
    return into;
  }

  then<A = T, B = never>(
    done?: ((value: T) => A | PromiseLike<A>) | null,
    failed?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return (this.run(this.build()) as Promise<T>).then(done, failed);
  }
}

export type Fragment = Query<unknown>;

/** The tag queries are written with, outside a transaction or in one. */
export interface Tx {
  <T extends readonly object[] = Record<string, unknown>[]>(
    strings: TemplateStringsArray,
    ...values: unknown[]
  ): Query<T>;
  (name: string): Name;
  (values: readonly (string | number)[]): List;
  (row: Record<string, unknown>): Columns;
}

export interface Db extends Tx {
  /**
   * Everything in `work` or nothing. One at a time: a query made outside it
   * waits until it is over, so `work` must use the `tx` it is given.
   */
  begin<T>(work: (tx: Tx) => Promise<T> | PromiseLike<T>): Promise<T>;
  script(sql: string): void;
  close(): void;
}

function read(row: Record<string, unknown>): Record<string, unknown> {
  const out = { ...row };
  for (const name in out)
    if (typeof out[name] === "string" && MOMENT.test(name))
      out[name] = new Date(out[name] as string);
  return out;
}

export function connect(store: SqliteStore): Db {
  /** Set while a transaction is open. */
  let open: Promise<void> | null = null;
  const now = ({ text, params }: Built) => store.all(text, params).map(read);

  const tag = (run: (built: Built) => Promise<unknown>) =>
    ((first: unknown, ...values: unknown[]) => {
      if (Array.isArray(first))
        return "raw" in first
          ? new Query(first as readonly string[], values, run)
          : new List(first);
      return typeof first === "string"
        ? new Name(first)
        : new Columns(first as Record<string, unknown>);
    }) as unknown as Tx;

  const tx = tag(async (built) => now(built));
  return Object.assign(
    tag(async (built) => {
      while (open) await open;
      return now(built);
    }),
    {
      async begin<T>(work: (tx: Tx) => Promise<T> | PromiseLike<T>) {
        while (open) await open;
        let over = () => {};
        open = new Promise<void>((resolve) => (over = resolve));
        try {
          return await store.transaction(async () => await work(tx));
        } finally {
          open = null;
          over();
        }
      },
      script: (sql: string) => store.script(sql),
      close: () => store.close(),
    },
  );
}

/** The moment, as every column that holds one is written. */
export const NOW_SQL = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

/** One step of a section's schema. Once it has shipped it is never edited: add another. */
export interface Migration {
  name: string;
  sql: string;
}

/**
 * Apply every step not yet recorded, in order, all or none. Safe to run on
 * every start: a second run does nothing.
 */
export async function migrate(
  db: Db,
  migrations: readonly Migration[],
): Promise<string[]> {
  const ran: string[] = [];
  await db.begin(async (tx) => {
    db.script(
      `create table if not exists migrations (
         name text primary key,
         applied_at text not null default (${NOW_SQL})
       ) strict`,
    );
    const applied = new Set(
      (await tx<{ name: string }[]>`select name from migrations`).map(
        (r) => r.name,
      ),
    );
    for (const { name, sql } of migrations) {
      if (applied.has(name)) continue;
      db.script(sql);
      await tx`insert into migrations (name) values (${name})`;
      ran.push(name);
    }
  });
  return ran;
}

/** SQLite names the columns of a broken unique constraint, and nothing else tells them apart. */
export function isUniqueClash(err: unknown, column: string): boolean {
  return (
    err instanceof Error &&
    err.message.includes(`UNIQUE constraint failed: ${column}`)
  );
}

/**
 * What a person typed, as a full-text query: rows with every word in them, in
 * any form of it. The commonest words are left out, as they say nothing. Null
 * when no word is left to look for.
 */
export function searchQuery(q: string): string | null {
  const words = (q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
    (word) => !COMMON.has(word),
  );
  return words.length ? words.map((word) => `"${word}"`).join(" ") : null;
}
const COMMON = new Set(
  "a an and are as at be but by for from has have i if in is it its me my not of on or our so that the their then there they this to was we were what when where which who will with you your".split(
    " ",
  ),
);
