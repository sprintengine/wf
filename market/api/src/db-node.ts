/** The site's database in Node, for development and tests: a file, or memory. */
import { DatabaseSync } from "node:sqlite";
import { connect, migrate, type Db } from "./db.js";
import { SCHEMA } from "./schema.js";

export function connectNode(path = ":memory:"): Db {
  const db = new DatabaseSync(path);
  return connect({
    all: (query, params) => db.prepare(query).all(...params),
    script: (sql) => db.exec(sql),
    async transaction(work) {
      db.exec("begin immediate");
      try {
        const done = await work();
        db.exec("commit");
        return done;
      } catch (err) {
        db.exec("rollback");
        throw err;
      }
    },
    close: () => db.close(),
  });
}

/** A database with the whole site's schema and nothing in it. */
export async function freshDb(): Promise<Db> {
  const db = connectNode();
  await migrate(db, SCHEMA);
  return db;
}
