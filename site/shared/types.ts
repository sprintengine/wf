/**
 * The people of the site. One `users` row per account serves every section,
 * so these types live above the marketplace and the community rather than in
 * either.
 *
 * Everything here is plain data. Nothing imports React, Node or a database,
 * so both sides can depend on it without pulling in the other's runtime.
 */

/** All 32 counties, so a seller in Derry or Down can list alongside Kerry. */
export const COUNTIES = [
  "Antrim",
  "Armagh",
  "Carlow",
  "Cavan",
  "Clare",
  "Cork",
  "Derry",
  "Donegal",
  "Down",
  "Dublin",
  "Fermanagh",
  "Galway",
  "Kerry",
  "Kildare",
  "Kilkenny",
  "Laois",
  "Leitrim",
  "Limerick",
  "Longford",
  "Louth",
  "Mayo",
  "Meath",
  "Monaghan",
  "Offaly",
  "Roscommon",
  "Sligo",
  "Tipperary",
  "Tyrone",
  "Waterford",
  "Westmeath",
  "Wexford",
  "Wicklow",
] as const;

export type County = (typeof COUNTIES)[number];

export const USER_ROLES = ["member", "staff"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_LIMITS = {
  handleMin: 3,
  handleMax: 30,
  displayNameMax: 40,
  bioMax: 400,
  /** Each of the wings, the board and the foil, in the member's words. */
  gearMax: 40,
  spotIdMax: 80,
} as const;

/** What someone who never chose a name goes by: it says nothing about who they are. */
export const madeUpName = (n: number) => `Rider ${n}`;
export const isMadeUpName = (name: string) => /^Rider \d{4}$/.test(name);

/** Handles that would collide with a route or pass for the site itself. */
export const RESERVED_HANDLES = [
  "admin",
  "staff",
  "me",
  "new",
  "community",
  "market",
] as const;

/** Your own row, as /api/me returns it. Contact details never leave this shape. */
export interface User {
  id: string;
  /** Unique, lowercase, for @mentions and profile links. */
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  county: County | null;
  bio: string | null;
  /** The spot they ride most, as the map's id for it. */
  homeSpot: string | null;
  /** What they ride, in their own words: "4 and 5 m", "90 litres". */
  wings: string | null;
  board: string | null;
  foil: string | null;
  role: UserRole;
  /** Until when every write is refused; null or past means not suspended. */
  suspendedUntil: string | null;
  contactEmail: string | null;
  /** Starting or replying to a community thread follows it. On until switched off. */
  autoFollow: boolean;
  createdAt: string;
  updatedAt: string;
}

/** What a member says they ride: the profile page's own fields. */
export type Rides = Pick<User, "homeSpot" | "wings" | "board" | "foil">;

/**
 * What PUT /api/me accepts. A handle, autoFollow or anything of what they ride
 * left out keeps the one you have.
 */
export interface UserInput {
  displayName: string;
  handle?: string;
  county?: County | null;
  contactEmail?: string | null;
  bio?: string | null;
  autoFollow?: boolean;
  homeSpot?: string | null;
  wings?: string | null;
  board?: string | null;
  foil?: string | null;
}

/** Whether buyers have a way to reach this person: the gate on publishing a listing. */
export function hasContact(user: Pick<User, "contactEmail">): boolean {
  return Boolean(user.contactEmail);
}
