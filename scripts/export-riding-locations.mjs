// Write public/riding-locations.json: the public riding places the ingest adapters
// precompute spot series for. Vite loads the real TypeScript merge, so the browser
// and the Python pipeline can never disagree about ids or coordinates.
//
// And force5/ingest/riding-locations-all.json: the same places with Britain's
// (data/locations/gb-riding-places.json) after them, which nothing public shows
// yet. A site built with VITE_FEATURE_BRITAIN=1 ships it as its
// riding-locations.json (scripts/british-places.mjs), and the forecast jobs
// read it once FORCE5_SPOTS_FILE names it. `tidal: false` marks a lake.
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "vite";

const root = new URL("..", import.meta.url).pathname;
const server = await createServer({
  root,
  configFile: false,
  appType: "custom",
  logLevel: "warn",
  server: { middlewareMode: true },
  // Nothing is served to a browser, so skip the browser dependency pre-bundle.
  optimizeDeps: { noDiscovery: true, include: [] },
});
try {
  const { ridingLocations } = await server.ssrLoadModule("/src/locations.ts");
  const original = JSON.parse(readFileSync(`${root}public/spots.json`, "utf8"));
  const places = ridingLocations(original).map(
    ({ id, name, county, lat, lon }) => ({ id, name, county, lat, lon }),
  );
  if (new Set(places.map((place) => place.id)).size !== places.length)
    throw new Error("Duplicate riding-location id");
  // An original spot keeps its id and its coordinate. The one exception is a
  // move by the site's owner (data/locations/owner-places.json), the most
  // trusted position there is: the place then sits exactly where they put it.
  const { overrides } = JSON.parse(
    readFileSync(`${root}data/locations/owner-places.json`, "utf8"),
  );
  for (const spot of original) {
    const place = places.find((candidate) => candidate.id === spot.id);
    const moved = overrides[spot.id]?.status === "moved";
    const want = moved ? overrides[spot.id] : spot;
    if (!place || place.lat !== want.lat || place.lon !== want.lon)
      throw new Error(`Original spot ${spot.id} lost its id or coordinate`);
  }
  writeFileSync(
    `${root}public/riding-locations.json`,
    `${JSON.stringify(places, null, 2)}\n`,
  );
  const british = JSON.parse(
    readFileSync(`${root}data/locations/gb-riding-places.json`, "utf8"),
  ).records.map(({ id, name, county, lat, lon, waterType }) => ({
    id,
    name,
    county,
    lat,
    lon,
    ...(waterType === "lake" ? { tidal: false } : {}),
  }));
  writeFileSync(
    `${root}force5/ingest/riding-locations-all.json`,
    `${JSON.stringify([...places, ...british], null, 2)}\n`,
  );
  console.log(
    `Wrote public/riding-locations.json: ${places.length} riding places`,
  );
} finally {
  await server.close();
}
