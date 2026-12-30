/** As much of Cloudflare's runtime as worker.ts uses. */
declare module "cloudflare:workers" {
  export interface SqlStorage {
    exec(
      query: string,
      ...params: (string | number | null)[]
    ): { toArray(): Record<string, unknown>[] };
  }
  export interface DurableObjectState {
    storage: {
      sql: SqlStorage;
      transaction<T>(work: () => Promise<T>): Promise<T>;
    };
    blockConcurrencyWhile<T>(work: () => Promise<T>): Promise<T>;
  }
  export abstract class DurableObject<Env> {
    constructor(ctx: DurableObjectState, env: Env);
    protected ctx: DurableObjectState;
    protected env: Env;
  }
}
