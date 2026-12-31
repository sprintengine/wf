"""A satellite picture of each riding place where no imagery archive is
published (Great Britain), straight from Sentinel-2: the same pictures
spots.py cuts for Ireland, without a national pass.

Per place and tide, the median of the clearest summer looks taken near high
(or low) water: Element 84's open copies of Sentinel-2 L2A on AWS
(`sentinel-cogs`: no account, no charge), read by window from the 10 m
true-colour image, and the scene classification (SCL) for the clouds. The
level at a look is the place's own tide station's (force5/ingest/
tide_stations_gb.json). A lake has one picture, listed for both tides.

It writes what spots.py writes: `<id>-high.webp`, `<id>-low.webp` and a
`spots.json`. Everything read is kept under `--cache`, so a stopped run goes
on where it was.

    python spot_looks.py --out <dir> --cache <dir> [--only gb-rhosneigr,gb-ryde]
    python spot_looks.py --out <dir> --site dist    # put a set in a built site, for a preview

A place takes some six seconds, all of Britain about 40 minutes. For the live
site the set goes to the data host, as spots.py's does (publish.py --spots,
with `--area great-britain`), and its list is public/satellite/spots-gb.json.

Python 3.12 with `rasterio numpy pillow requests mgrs`.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
import math
import os
from pathlib import Path
import re
import shutil
import sys
import time

import numpy as np

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path[:0] = [str(HERE), str(REPO / "force5" / "ingest")]
import spots as cut  # noqa: E402
import tides_ni  # noqa: E402

HOST = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/"
YEARS = range(2021, 2027)
MONTHS = range(4, 10)
MAX_TILE_CLOUD = 45
LOOKS = 11  # The median of this many, the clearest over the place.
CANDIDATES = 26
TAIL = 0.25  # The top and bottom share of the levels seen that are high and low water.
# SCL: no data, saturated, shadow, cloud (medium, high), cirrus, snow.
CLOUDED = (0, 1, 3, 8, 9, 10, 11)
ATTRIBUTION = ("Contains modified Copernicus Sentinel data 2021–2026, composited for wingfoil.ie; tide "
               "levels from Environment Agency tide gauges (Open Government Licence v3.0), E.U. Copernicus "
               "Marine Service Information and EOT20 (DGFI-TUM, CC BY 4.0).")
R = 6378137.0


def bounds(lon, lat, zoom, width, height):
    """The picture's box in Web Mercator metres."""
    m = 2 * math.pi * R / (256 * 2 ** zoom)
    x = math.radians(lon) * R
    y = math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * R
    return (x - width * m / 2, y - height * m / 2, x + width * m / 2, y + height * m / 2)


def lon_lat(x, y):
    return math.degrees(x / R), math.degrees(2 * math.atan(math.exp(y / R)) - math.pi / 2)


def tiles_of(box):
    """The Sentinel-2 tiles that may hold the box: its centre's first, its corners', then those around it.

    Tiles overlap, and a square cut short by the edge of its zone or band has
    none of its own: the neighbour's reaches over it.
    """
    import mgrs
    x0, y0, x1, y1 = box
    x, y = (x0 + x1) / 2, (y0 + y1) / 2
    seen = []
    for x, y in ((x, y), (x0, y0), (x0, y1), (x1, y0), (x1, y1),
                 *((x + far * i, y + far * j) for far in (10_000, 25_000)
                   for i, j in ((0, 1), (-1, 0), (1, 0), (0, -1)))):
        lon, lat = lon_lat(x, y)
        name = mgrs.MGRS().toMGRS(lat, lon, MGRSPrecision=0)
        if name not in seen:
            seen.append(name)
    return seen


class Archive:
    def __init__(self, cache):
        import requests
        self.cache, self.session = Path(cache), requests.Session()
        self.session.mount("https://", requests.adapters.HTTPAdapter(pool_maxsize=64, max_retries=5))

    def get(self, name, url):
        path = self.cache / name
        if path.exists():
            return path.read_text()
        r = self.session.get(url, timeout=60)
        if r.status_code == 404:  # A look still being copied: its folder, without its description.
            return None
        r.raise_for_status()
        path.parent.mkdir(parents=True, exist_ok=True)
        part = path.with_suffix(f".{os.getpid()}.part")
        part.write_text(r.text)
        part.replace(path)
        return r.text

    def looks(self, tile, pool):
        """Every summer look at a tile: (cloud %, epoch seconds, id, path)."""
        zone, band, square = re.fullmatch(r"(\d+)([A-Z])([A-Z]{2})", tile).groups()
        months = [f"sentinel-s2-l2a-cogs/{int(zone)}/{band}/{square}/{y}/{m}/" for y in YEARS for m in MONTHS]
        lists = pool.map(lambda p: self.get(f"list/{p.replace('/', '_')}.xml",
                                            f"{HOST}?list-type=2&delimiter=/&prefix={p}"), months)
        scenes = [p for text in lists for p in re.findall(r"<Prefix>([^<]+_L2A/)</Prefix>", text)]

        def look(prefix):
            name = prefix.rstrip("/").rsplit("/", 1)[1]
            text = self.get(f"item/{name}.json", f"{HOST}{prefix}{name}.json")
            if text is None:
                return None
            item = json.loads(text)["properties"]
            at = datetime.fromisoformat(item["datetime"].replace("Z", "+00:00")).timestamp()
            return (item["eo:cloud_cover"], at, name, prefix)
        # A pass processed twice is one look: the later copy.
        latest = {}
        for found in filter(None, pool.map(look, scenes)):
            latest[round(found[1] / 600)] = found
        return [found for found in latest.values() if found[0] <= MAX_TILE_CLOUD]


def read(prefix, box, width, height):
    """One look over the box: RGB bytes, and where it is clear."""
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.transform import from_bounds
    from rasterio.vrt import WarpedVRT
    grid = {"crs": "EPSG:3857", "transform": from_bounds(*box, width, height), "width": width, "height": height}
    with rasterio.open(f"/vsicurl/{HOST}{prefix}SCL.tif") as src, \
            WarpedVRT(src, resampling=Resampling.nearest, **grid) as vrt:
        clear = ~np.isin(vrt.read(1), CLOUDED)
    if clear.mean() < 0.6:
        return None
    with rasterio.open(f"/vsicurl/{HOST}{prefix}TCI.tif") as src, \
            WarpedVRT(src, resampling=Resampling.cubic, **grid) as vrt:
        rgb = vrt.read([1, 2, 3])
    return rgb, clear & (rgb.max(axis=0) > 0)


def look_at(prefix, box, width, height):
    """`read`, twice more after a dropped connection; a look whose image is not there is passed over."""
    from rasterio.errors import RasterioIOError
    for attempt in range(3):
        try:
            return read(prefix, box, width, height)
        except RasterioIOError as error:
            if "404" in str(error):
                return None
            if attempt == 2:
                raise
            time.sleep(5 * (attempt + 1))


def composite(looks):
    """The median of the clearest looks, pixel by pixel; a pixel no look saw clear takes all of them."""
    looks = sorted(looks, key=lambda look: -look[1].mean())[:LOOKS]
    rgb = np.stack([look[0] for look in looks]).astype(np.float32)
    clear = np.stack([look[1] for look in looks])
    # A thin haze lifts a whole look: the ones brighter than the rest are left out.
    dark = np.array([np.percentile(r[:, c], 10) if c.any() else 255 for r, c in zip(rgb, clear)])
    keep = dark <= np.median(dark) + 12
    rgb, clear = rgb[keep], clear[keep]
    seen = clear.sum(axis=0) >= min(2, len(clear))
    masked = np.where(clear[:, None], rgb, np.nan)
    masked = np.where(seen[None, None], masked, rgb)
    return np.nanmedian(masked, axis=0)


def picture(archive, place, stations, station, args, pool, listed):
    from PIL import Image
    box = bounds(place["lon"], place["lat"], args.zoom, args.width, args.height)
    small = (args.width // 2, args.height // 2)
    best = None
    for tile in tiles_of(box):
        looks = sorted(listed(tile))
        if not looks:
            continue
        if station:
            levels = tides_ni.heights(stations, station, np.array([look[1] for look in looks]))
            low, high = np.quantile(levels, [TAIL, 1 - TAIL])
            sets = {"high": [k for k, v in zip(looks, levels) if v >= high],
                    "low": [k for k, v in zip(looks, levels) if v <= low]}
        else:
            sets = {"high": looks}
        out = {}
        for tide, chosen in sets.items():
            found = [f for f in pool.map(lambda k: look_at(k[3], box, *small), chosen[:CANDIDATES]) if f]
            if len(found) >= 3:
                out[tide] = (composite(found), len(found))
        whole = len(out) == len(sets) and min(
            float((image[0].max(axis=0) > 0).mean()) for image in out.values())
        if whole and (best is None or whole > best[0]):
            best = (whole, tile, out)
        if whole and whole > 0.999:
            break
    if best is None or best[0] < 0.98:
        return None
    entry = {"id": place["id"], "lonLat": [round(place["lon"], 6), round(place["lat"], 6)]}
    for tide, (rgb, count) in best[2].items():
        image = Image.fromarray(tone(rgb)).resize((args.width, args.height), Image.Resampling.LANCZOS)
        entry[tide] = f"{place['id']}-{tide}.webp" if station else f"{place['id']}.webp"
        (Path(args.out) / entry[tide]).write_bytes(cut.encode(image if args.plain else cut.enhance(image),
                                                              args.quality))
    entry.setdefault("low", entry["high"])
    print(f"{place['id']}: {best[1]} {station or 'lake'} "
          + " ".join(f"{t} {n}" for t, (_, n) in best[2].items()), flush=True)
    return entry


def tone(rgb):
    """The true-colour image in the archives' own stretch (tiles.py imagery)."""
    # TCI is about reflectance x 710; the archives' white is 0.26 and their gamma 2. Their saturation
    # (x 1.15) is left out: a median of summer looks alone is greener than theirs to begin with.
    r = np.moveaxis(rgb, 0, -1) / 710
    r = np.clip(r / 0.26, 0, 1)
    return (np.sqrt(r) * 255 + 0.5).astype(np.uint8)


def put_in(out, site):
    """The set in a built site's own files, where the page looks for it when no data host is named."""
    import publish
    index, files = publish.spots_set(out)
    base = f"satellite/{publish.version_of(files)}/"
    (Path(site) / base).mkdir(parents=True, exist_ok=True)
    for name, path in files.items():
        shutil.copyfile(path, Path(site) / base / name)
    publish.write_site_spots(str(Path(site) / "satellite" / "spots-gb.json"), index, base)
    print(f"{len(index['spots'])} places' pictures in {site}/{base}")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--out", required=True)
    p.add_argument("--cache", help="what is read, kept for the next run")
    p.add_argument("--site", help="put the set in --out into this built site, and make nothing")
    p.add_argument("--places", default=str(REPO / "force5" / "ingest" / "riding-locations-all.json"))
    p.add_argument("--only")
    p.add_argument("--zoom", type=float, default=14.5)
    p.add_argument("--width", type=int, default=1200)
    p.add_argument("--height", type=int, default=600)
    p.add_argument("--quality", type=int, default=64)
    p.add_argument("--plain", action="store_true")
    args = p.parse_args()
    if args.site:
        return put_in(args.out, args.site)
    if not args.cache:
        p.error("--cache is needed to make pictures")
    os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
                      GDAL_HTTP_MULTIRANGE="YES", GDAL_HTTP_MAX_RETRY="5", GDAL_HTTP_RETRY_DELAY="1",
                      VSI_CACHE="TRUE")
    places = [s for s in json.loads(Path(args.places).read_text()) if s["id"].startswith("gb-")]
    if args.only:
        places = [s for s in places if s["id"] in args.only.split(",")]
    stations = {**tides_ni.load(tides_ni.CONSTANTS.with_name("tide_stations_gb.json"))["stations"]}
    Path(args.out).mkdir(parents=True, exist_ok=True)
    archive, tiles, entries, left = Archive(args.cache), {}, [], []

    def nearest(place):
        if place.get("tidal") is False:
            return None
        k = math.cos(math.radians(place["lat"]))
        return min(stations, key=lambda i: math.hypot((stations[i]["lon"] - place["lon"]) * k,
                                                      stations[i]["lat"] - place["lat"]))
    with ThreadPoolExecutor(32) as pool:
        def listed(tile):
            if tile not in tiles:
                tiles[tile] = archive.looks(tile, pool)
            return tiles[tile]
        for place in places:
            done = Path(args.cache) / "done" / f"{place['id']}.json"
            if done.exists() and not args.only:
                entries.append(json.loads(done.read_text()))
                continue
            entry = picture(archive, place, stations, nearest(place), args, pool, listed)
            if entry is None:
                left.append(place["id"])
                continue
            done.parent.mkdir(parents=True, exist_ok=True)
            done.write_text(json.dumps(entry))
            entries.append(entry)
    doc = {"schemaVersion": 1, "kind": "satellite-spots",
           "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
           "zoom": args.zoom, "width": args.width, "height": args.height, "attribution": ATTRIBUTION,
           "enhanced": not args.plain, "imagery": {}, "spots": entries}
    (Path(args.out) / "spots.json").write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n")
    size = sum(f.stat().st_size for f in Path(args.out).glob("*.webp"))
    print(f"{len(entries)} places pictured, {size / 1e6:.1f} MB; left out: {', '.join(left) or 'none'}")


if __name__ == "__main__":
    main()
