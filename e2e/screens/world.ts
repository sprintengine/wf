import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Baseline } from "../market/fixtures";
import type { ThreadRef } from "../community/fixtures";

/**
 * What the screens show, made once by world.setup.ts and read by every
 * worker: the marketplace's listings, the community's threads, and whether
 * the basemap can be reached from here.
 */
export interface World {
  market: Baseline;
  /** A busy thread on a spot, read, followed and replied to. */
  thread: ThreadRef;
  /** One the staff have locked. */
  locked: ThreadRef;
  /** An event on the sample forecast's day, a report with answers, and a shared session. */
  event: string;
  report: string;
  shared: string;
  /** An award of Aoife's. */
  award: string;
  /** False where the basemap's host cannot be reached: the maps have no coast. */
  basemap: boolean;
}

/** Everything `npm run screens` writes, git-ignored. */
export const OUT = ".screens";
const FILE = `${OUT}/world.json`;

export function saveWorld(world: World) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(FILE, JSON.stringify(world, null, 2));
}

export const readWorld = (): World => JSON.parse(readFileSync(FILE, "utf8"));
