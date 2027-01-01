/** The marketplace's own queries for reports, takedowns, suspensions and daily counts. */
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "./db";
import { freshDb } from "./db-node";
import { newId } from "./ids";
import type { Repo } from "./repo";
import { sqliteRepo } from "./repo-sqlite";
import { sqliteUsersRepo } from "../../../site/api/repo-sqlite";
import { parseListingQuery } from "../../shared/validate";

describe("the marketplace repo", () => {
  const everything = parseListingQuery(new URLSearchParams());
  const dayAgo = new Date(Date.now() - 86_400_000);
  let sql: Db;
  let repo: Repo;

  beforeAll(async () => {
    sql = await freshDb();
    repo = sqliteRepo(sql);
    for (const id of ["seller", "buyer", "staff"])
      await sqliteUsersRepo(sql).insertUser({
        id,
        handle: id,
        displayName: id,
        avatarUrl: null,
      });
  });

  const list = async () => {
    const id = newId();
    await repo.createListing(
      id,
      "seller",
      {
        title: "Five metre wing",
        description: "Two seasons of use, no repairs.",
        category: "wing",
        condition: "good",
        priceCents: 50000,
        currency: "EUR",
        county: "Kerry",
      },
      [
        {
          id: newId(),
          storageKey: `market/seller/${id}.jpg`,
          url: "https://cdn.test/a.jpg",
          width: null,
          height: null,
          position: 0,
        },
      ],
    );
    return id;
  };
  const report = (listingId: string, note: string | null) =>
    repo.addReport({
      id: newId(),
      listingId,
      reporterId: "buyer",
      reason: "scam",
      note,
    });

  it("keeps a sold listing's photos, and lets a removed one's go", async () => {
    const id = await list();
    await repo.setListingStatus(id, "sold");
    expect(await repo.listingPhotos(id)).toHaveLength(1);
    expect((await repo.setListingStatus(id, "removed"))!.photos).toEqual([]);
    expect(await repo.listingPhotos(id)).toEqual([]);
  });

  it("folds a repeated report, and settles it with a takedown", async () => {
    const id = await list();
    // A second from the same member is the first put another way, not a new one.
    expect(await report(id, "first")).toBe(true);
    expect(await report(id, "second")).toBe(false);
    expect(await repo.countReportsBy("buyer", dayAgo)).toBe(1);
    const [open, ...rest] = await repo.openReports();
    expect(rest).toEqual([]);
    expect(open.listing.id).toBe(id);
    expect(open.reports).toMatchObject([
      { note: "second", reporter: { id: "buyer" } },
    ]);

    await repo.takeDown(id, "Not yours to sell");
    await repo.resolveReports(id, "removed");
    await repo.addModLog({
      id: newId(),
      actorId: "staff",
      action: "takedown",
      targetType: "listing",
      targetId: id,
      reason: "Not yours to sell",
    });
    expect(await repo.openReports()).toEqual([]);
    expect(await repo.listingPhotos(id)).toEqual([]);
    const [own] = await repo.listBySeller("seller");
    expect(own).toMatchObject({
      status: "removed",
      takedownReason: "Not yours to sell",
    });
    expect(await repo.getListing(id, "buyer")).not.toHaveProperty(
      "takedownReason",
    );
    // Settled, so the same member may report it afresh.
    await report(id, "again");
    expect(await repo.countReportsBy("buyer", dayAgo)).toBe(2);
    await repo.resolveReports(id, "dismissed");
  });

  it("hides a suspended seller, and shows them again after", async () => {
    const id = await list();
    await repo.setSaved("buyer", id, true);
    await report(id, null);
    const counts = async () => [
      (await repo.listListings(everything, null)).total,
      (await repo.listSaved("buyer")).length,
      (await repo.getSellerPage("seller", null))!.active.length,
      (await repo.getSellerPage("seller", null))!.stats.activeCount,
    ];
    expect(await counts()).toEqual([1, 1, 1, 1]);
    const users = sqliteUsersRepo(sql);
    await users.setSuspendedUntil("seller", new Date(Date.now() + 60_000));
    expect(await counts()).toEqual([0, 0, 0, 0]);
    expect((await repo.openReports())[0].sellerSuspendedUntil).not.toBeNull();
    await users.setSuspendedUntil("seller", null);
    expect(await counts()).toEqual([1, 1, 1, 1]);
  });

  it("counts who asked for contact details since a moment", async () => {
    const id = await list();
    await repo.recordEnquiry("buyer", id);
    await repo.recordEnquiry("buyer", id);
    expect(await repo.countEnquiriesBy("buyer", dayAgo)).toBe(1);
    expect(
      await repo.countEnquiriesBy("buyer", new Date(Date.now() + 60_000)),
    ).toBe(0);
  });
});
