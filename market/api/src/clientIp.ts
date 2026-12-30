import type { Context } from "hono";

/**
 * Whose address a request came from, which the Worker in front of the API
 * writes over whatever the caller sent (../cloudflare/worker.ts). In
 * development nothing is in front, and everybody is one caller.
 */
export const CLIENT_IP_HEADER = "x-client-ip";

export const clientIp = (c: Context) =>
  c.req.header(CLIENT_IP_HEADER) ?? "unknown";
