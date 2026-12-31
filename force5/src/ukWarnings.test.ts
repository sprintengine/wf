import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readMetOfficeFeed, ukAreaCovers } from "./ukWarnings";
import {
  isBritishPlace,
  levelLabel,
  levelOf,
  placeWarnings,
  readWarningsManifest,
  withBritain,
} from "./warnings";

const item = (title: string, description: string, id = "8f832427-d54c") => `
  <item>
    <title>${title}</title>
    <link>https://www.metoffice.gov.uk/weather/warnings-and-advice/uk-warnings#?date=2027-01-01&amp;id=${id}&amp;referrer=rss</link>
    <description>${description}</description>
  </item>`;
const feed = (...items: string[]) => `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:dc="http://purl.org/dc/elements/1.1/" version="2.0"><channel>
  <title>Met Office warnings for UK</title>
  <description>Weather warnings of severe and extreme weather from the Met Office</description>
  <pubDate>Thu, 31 Dec 2026 12:01:01 GMT</pubDate>${items.join("")}
</channel></rss>
`;
const WIND = item(
  "Amber warning of wind affecting South West England",
  "Amber warning of wind affecting South West England: Cornwall, Devon, Isles of Scilly, Plymouth valid from 0300 Fri 01 Jan to 1200 Fri 01 Jan",
);
const NOW = Date.parse("2026-12-31T15:00:00Z");
const place = (id: string, county: string) => ({
  id,
  county,
  lat: 50,
  lon: -5,
});

describe("the Met Office's warnings", () => {
  it("are read in its own words, their times in London's", () => {
    const [w] = readMetOfficeFeed(feed(WIND), NOW).warnings;
    expect(w).toMatchObject({
      headline: "Amber warning of wind affecting South West England",
      type: "wind",
      onset: "2027-01-01T03:00:00.000Z",
      expiry: "2027-01-01T12:00:00.000Z",
      issued: "2026-12-31T12:01:01.000Z",
      issuer: "met-office",
    });
    expect(levelOf(w)).toBe("orange");
    expect(levelLabel("orange", w.issuer)).toBe("Amber");
    expect(
      readWarningsManifest(readMetOfficeFeed(feed(WIND), NOW)),
    ).toBeTruthy();
  });

  it("take an hour off a summer time", () => {
    const summer = feed(
      item(
        "Yellow warning of thunderstorms affecting Wales",
        "Yellow warning of thunderstorms affecting Wales: Gwynedd valid from 1200 Thu 01 Jul to 2100 Thu 01 Jul",
      ),
    ).replace("31 Dec 2026", "30 Jun 2027");
    expect(
      readMetOfficeFeed(summer, Date.parse("2027-06-30T12:00:00Z")).warnings[0]
        .onset,
    ).toBe("2027-07-01T11:00:00.000Z");
  });

  it("are none only when the feed says none", () => {
    expect(readMetOfficeFeed(feed(), NOW).warnings).toEqual([]);
    expect(() => readMetOfficeFeed("<html></html>", NOW)).toThrow();
    expect(() => readMetOfficeFeed(feed(WIND).slice(0, -20), NOW)).toThrow();
    expect(() =>
      readMetOfficeFeed(feed(item("Purple warning", "Something new")), NOW),
    ).toThrow();
  });

  it("reach Britain's places by county, and no Irish one", () => {
    const all = withBritain(null, readMetOfficeFeed(feed(WIND), NOW));
    const at = (id: string, county: string) =>
      placeWarnings(all, place(id, county), NOW);
    expect(at("gb-newquay", "Cornwall").warnings).toHaveLength(1);
    expect(at("gb-newquay", "Cornwall").warnings[0].level).toBe("orange");
    expect(at("gb-rhosneigr", "Anglesey")).toMatchObject({
      status: "current",
      warnings: [],
    });
    expect(at("brandon", "Kerry").status).toBe("unavailable");
  });

  it("are not trusted when missing or old", () => {
    const cornwall = place("gb-newquay", "Cornwall");
    const uk = readMetOfficeFeed(feed(WIND), NOW);
    expect(placeWarnings(null, cornwall, NOW).status).toBe("unavailable");
    expect(placeWarnings(withBritain(uk, null), cornwall, NOW).status).toBe(
      "unavailable",
    );
    expect(
      placeWarnings(withBritain(null, uk), cornwall, NOW + 3600000).status,
    ).toBe("stale");
  });

  it("have an area for every British place's county", () => {
    // The names the Met Office writes, by region, as its feed had them.
    const named =
      "Bath and North East Somerset, Bournemouth Christchurch and Poole, Bristol, Cornwall, Devon, Dorset, Somerset, Brighton and Hove, East Sussex, Hampshire, Isle of Wight, Kent, Surrey, West Sussex, Cambridgeshire, Essex, Norfolk, Suffolk, Cumbria, Lancashire, Merseyside, Durham, Northumberland, North Tyneside, East Riding of Yorkshire, North Yorkshire, Derbyshire, Lincolnshire, Rutland, Warwickshire, Aberdeen, Aberdeenshire, Moray, Angus, Dundee, Fife, Stirling, Argyll and Bute, North Ayrshire, South Ayrshire, Dumfries and Galloway, East Lothian, Edinburgh, Scottish Borders, Highland, Na h-Eileanan Siar, Orkney Islands, Shetland Islands, Isle of Anglesey, Bridgend, Carmarthenshire, Ceredigion, Conwy, Denbighshire, Gwynedd, Neath Port Talbot, Pembrokeshire, Swansea, Vale of Glamorgan".split(
        ", ",
      );
    const places = JSON.parse(
      readFileSync("force5/ingest/riding-locations-all.json", "utf8"),
    ) as { id: string; county: string }[];
    const counties = new Set(
      places.filter(isBritishPlace).map((p) => p.county),
    );
    expect(counties.size).toBeGreaterThan(40);
    for (const county of counties)
      expect(
        named.some((name) => ukAreaCovers(`UK:${name}`, county)),
        county,
      ).toBe(true);
    expect(ukAreaCovers("UK:Bournemouth, Christchurch & Poole", "Dorset")).toBe(
      true,
    );
  });
});
