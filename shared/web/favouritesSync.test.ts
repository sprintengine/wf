import { describe, expect, it } from "vitest";
import { localFavourites } from "./favourites";
import { mergeFavourites, syncFavourites } from "./favouritesSync";

function device() {
  const data = new Map<string, string>();
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  } as Storage;
  return { storage, store: localFavourites(storage) };
}
function account(spots: string[] = []) {
  const it = {
    spots,
    sent: 0,
    favourites: async () => [...it.spots],
    setFavourites: async (next: readonly string[]) => {
      it.sent++;
      return (it.spots = [...next]);
    },
  };
  return it;
}
const sync = (
  api: ReturnType<typeof account>,
  { store, storage }: ReturnType<typeof device>,
  user = "aoife",
) => syncFavourites(api, user, store, storage);

describe("favourites on the account", () => {
  it("does what this device did since to what the account has", () => {
    expect(mergeFavourites([], ["a"], ["b", "a"])).toEqual(["a", "b"]);
    expect(mergeFavourites(["a", "b"], ["c", "a"], ["d", "a", "b"])).toEqual([
      "c",
      "d",
      "a",
    ]);
  });

  it("puts a device's on the account as its rider first signs in", async () => {
    const api = account(["keel"]);
    const phone = device();
    phone.store.toggle("inch");
    await sync(api, phone);
    expect(api.spots).toEqual(["inch", "keel"]);
    expect(phone.store.get().starred).toEqual(["inch", "keel"]);
    await sync(api, phone);
    expect(api.sent).toBe(1);
  });

  it("keeps two devices the same, either way", async () => {
    const api = account();
    const [phone, laptop] = [device(), device()];
    phone.store.toggle("inch");
    phone.store.toggle("keel");
    await sync(api, phone);
    await sync(api, laptop);
    laptop.store.toggle("inch");
    laptop.store.toggle("brandon");
    await sync(api, laptop);
    await sync(api, phone);
    expect(phone.store.get().starred).toEqual(["brandon", "keel"]);
  });

  it("does not hand one rider's to the next to sign in", async () => {
    const shared = device();
    shared.store.toggle("inch");
    await sync(account(), shared);
    shared.store.toggle("rusheen");
    const cian = account(["keel"]);
    await sync(cian, shared, "cian");
    expect(cian.spots).toEqual(["rusheen", "keel"]);
    expect(shared.store.get().starred).toEqual(["rusheen", "keel"]);
  });

  it("keeps a star given while the account was answering", async () => {
    const phone = device();
    const api = account(["keel"]);
    const slow = {
      ...api,
      favourites: async () => {
        phone.store.toggle("inch");
        return ["keel"];
      },
    };
    await syncFavourites(slow, "aoife", phone.store, phone.storage);
    expect(phone.store.get().starred).toContain("inch");
  });
});
