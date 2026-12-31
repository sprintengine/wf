import { isUniqueClash, type Db } from "../../market/api/src/db.js";
import {
  FORMER_MEMBER,
  HandleTakenError,
  type NewUser,
  type UsersRepo,
} from "./repo.js";
import { newId } from "../../market/api/src/ids.js";
import type { User } from "../shared/types.js";
import type { UserInputParsed } from "../shared/validate.js";

interface UserRow {
  id: string;
  handle: string;
  display_name: string;
  avatar_url: string | null;
  county: string | null;
  bio: string | null;
  home_spot: string | null;
  wings: string | null;
  board: string | null;
  foil: string | null;
  role: string;
  suspended_until: Date | null;
  contact_email: string | null;
  auto_follow: number;
  created_at: Date;
  updated_at: Date;
}

const iso = (d: Date) => d.toISOString();

function toUser(r: UserRow): User {
  return {
    id: r.id,
    handle: r.handle,
    displayName: r.display_name,
    avatarUrl: r.avatar_url,
    county: r.county as User["county"],
    bio: r.bio,
    homeSpot: r.home_spot,
    wings: r.wings,
    board: r.board,
    foil: r.foil,
    role: r.role as User["role"],
    suspendedUntil: r.suspended_until ? iso(r.suspended_until) : null,
    contactEmail: r.contact_email,
    autoFollow: Boolean(r.auto_follow),
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  };
}

/** Makes `staff` the site's team, and members of everybody else. */
export async function setStaff(sql: Db, staff: readonly string[]) {
  await sql`update users set role = 'member' where role = 'staff' and id not in ${sql(staff)}`;
  await sql`update users set role = 'staff' where role = 'member' and id in ${sql(staff)}
    and deleted_at is null`;
}

/** `staff` are the site's team, who are it from their first visit. */
export function sqliteUsersRepo(
  sql: Db,
  staff: readonly string[] = [],
): UsersRepo {
  return {
    async getUser(id) {
      const rows = await sql<UserRow[]>`select * from users where id = ${id}`;
      return rows.length ? toUser(rows[0]) : null;
    },

    async getUserByHandle(handle) {
      const rows = await sql<UserRow[]>`
        select * from users where handle = ${handle} and deleted_at is null`;
      return rows.length ? toUser(rows[0]) : null;
    },

    async latestUsers(limit) {
      return sql<Pick<User, "handle" | "displayName">[]>`
        select handle, display_name as "displayName" from users
        where deleted_at is null
        order by created_at desc, handle
        limit ${limit}`;
    },

    async countUsers() {
      const rows = await sql<{ count: number }[]>`
        select count(*) as count from users where deleted_at is null`;
      return rows[0].count;
    },

    async insertUser(row: NewUser) {
      // No conflict target: a taken id and a taken handle both insert nothing.
      const rows = await sql<UserRow[]>`
        insert into users (id, handle, display_name, avatar_url, role)
        values (${row.id}, ${row.handle}, ${row.displayName}, ${row.avatarUrl},
                ${staff.includes(row.id) ? "staff" : "member"})
        on conflict do nothing
        returning *`;
      return rows.length ? toUser(rows[0]) : null;
    },

    async updateUser(id, input: UserInputParsed) {
      try {
        const rows = await sql<UserRow[]>`
          update users set
            display_name = ${input.displayName},
            handle = coalesce(${input.handle ?? null}, handle),
            county = ${input.county ?? null},
            contact_email = ${input.contactEmail ?? null},
            bio = ${input.bio ?? null},
            auto_follow = coalesce(${input.autoFollow ?? null}, auto_follow),
            home_spot = ${input.homeSpot === undefined ? sql`home_spot` : input.homeSpot},
            wings = ${input.wings === undefined ? sql`wings` : input.wings},
            board = ${input.board === undefined ? sql`board` : input.board},
            foil = ${input.foil === undefined ? sql`foil` : input.foil},
            updated_at = ${new Date()}
          where id = ${id}
          returning *`;
        return rows.length ? toUser(rows[0]) : null;
      } catch (err) {
        if (input.handle && isUniqueClash(err, "users.handle"))
          throw new HandleTakenError(input.handle);
        throw err;
      }
    },

    async setSuspendedUntil(id, until) {
      const rows = await sql<UserRow[]>`
        update users set suspended_until = ${until}, updated_at = ${new Date()}
        where id = ${id} returning *`;
      return rows.length ? toUser(rows[0]) : null;
    },

    async forgetUser(id) {
      await sql`
        update users set
          display_name = ${FORMER_MEMBER}, handle = ${`gone-${newId()}`},
          avatar_url = null, county = null, bio = null,
          home_spot = null, wings = null, board = null, foil = null,
          contact_email = null,
          role = 'member', suspended_until = null,
          deleted_at = ${new Date()}, updated_at = ${new Date()}
        where id = ${id} and deleted_at is null`;
    },

    async isForgotten(id) {
      const rows = await sql`
        select 1 from users where id = ${id} and deleted_at is not null`;
      return rows.length > 0;
    },
  };
}
