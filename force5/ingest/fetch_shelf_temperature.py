"""Sea surface temperature off every riding place: the Met Office's North-West Shelf model.

Marine Institute buoys and loggers give Ireland a measured sea temperature
(fetch_sea_temperature.py), but none is near a British beach. This is the
modelled one: NWSHELF_ANALYSISFORECAST_PHY_004_013, the Met Office's coupled
ocean and wave model of the shelf seas (AMM15, 1/74° by 1/33°, about 1.5 km),
which takes in satellite and buoy temperatures every day. Copernicus Marine
publishes it once a day, free, under a licence that allows derived products for
any purpose with a credit and the product's DOI.

It is read as fetch_ibi_wave.py reads the waves: public HTTPS, no account, the
newest released version, and only the 16 x 16-cell tiles holding a riding
place's cell out of the time-series store.

Run identity. One file a day, `..._b<base>_hi<day>.nc`, holds a day's hours 01
to 24. Base day B is whole when the files of B-1 (whose last hour is B at 00
UTC) to B+6 are all its own. `run` is B at 00 UTC, and the series are every
third hour from there to +168 h. The catalogue must have updated the store after
the newest of those files, with no update in progress, before the read and after.

Nearest sea cell. A beach's own cell is often land, so each place reads the
nearest sea cell within SEARCH_KM; one with none in range (a lake) is published
as nulls with a stated reason. The value is the model's top layer over a cell
1.5 km wide: water in the shallows, a harbour or a river mouth can be some
degrees warmer or colder.

Its job ships disabled until the British site needs it. To run it by hand:

    FORCE5_WORK_DIR=/tmp/shelf python fetch_shelf_temperature.py
"""
import argparse
from datetime import datetime, timedelta, timezone
import math
import re
import sys

import numpy as np

from fetch_forecast import ROOT, load_spots, published_in_bucket
from fetch_ibi_wave import CLIENTS_CONFIG, LICENSE_URL, SESSION, Arco, axis, fetch_json, moment
from fetch_ibi_wave import Marine as IbiMarine
from fetch_tides import distance_km, stamp
from registry import MODELS, UNCHANGED_EXIT
from rundir import write_run
import timing

MODEL = "shelf-temperature"
PRODUCT = "NWSHELF_ANALYSISFORECAST_PHY_004_013"
DATASET = "cmems_mod_nws_phy-sst_anfc_1.5km-2D_PT1H-i"
STATIC = "cmems_mod_nws_phy_anfc_1.5km_static"
DOI = "https://doi.org/10.48670/moi-00054"
SOURCE_URL = f"https://data.marine.copernicus.eu/product/{PRODUCT}/description"
ATTRIBUTION = (f"Generated using E.U. Copernicus Marine Service Information; {DOI}. Sea temperature "
               "from the Met Office's North-West Shelf model, read at the nearest sea cell to each "
               "place and published by Force5. Copernicus Marine gives no warranty of its quality or "
               "suitability for any purpose.")
MAX_AGE_HOURS = MODELS[MODEL]["maxAgeHours"]
STEP_HOURS, HOURS = 3, 168
SEARCH_KM = 8.0
WORKERS = 8
VARIABLE, SOURCE_VARIABLE = "sst", "thetao"
MIN_CELSIUS, MAX_CELSIUS = -2.0, 35.0
VARIABLES = {VARIABLE: {"units": "°C", "label": "Sea temperature",
                        "description": "Modelled temperature of the sea's top layer (thetao)."}}
DAY_FILE = re.compile(r"_b(\d{8})_hi(\d{8})\.nc$")


def day_of(text):
    return datetime.strptime(text, "%Y%m%d").replace(tzinfo=timezone.utc)


class Marine(IbiMarine):
    """The Copernicus Marine Data Store, as this adapter reads it. Tests replace it."""

    def describe(self, now):
        """The newest released, unretired version of the dataset, and its stores' state."""
        root = fetch_json(self.session, CLIENTS_CONFIG)["catalogues"][0]["stacRoot"]
        product = fetch_json(self.session, f"{root}{PRODUCT}/product.stac.json")
        pattern = re.compile(rf"^{re.escape(DATASET)}_(\d{{6}})/dataset\.stac\.json$")
        versions = sorted((match.group(1) for link in product.get("links", [])
                           if (match := pattern.match(link.get("href", "")))), reverse=True)
        for version in versions:
            item = fetch_json(self.session, f"{root}{PRODUCT}/{DATASET}_{version}/dataset.stac.json")
            found = item["properties"]
            released, retired = found.get("admp_released_date"), found.get("admp_retired_date")
            if (found.get("admp_in_preparation") or (released and moment(released) > now)
                    or (retired and moment(retired) <= now)):
                continue
            static = fetch_json(self.session, f"{root}{PRODUCT}/{STATIC}_{version}--ext--bathy/"
                                              "dataset.stac.json")
            return {"version": version, "updated": found.get("admp_updated_data"),
                    "updating": found.get("admp_updating_start_date"),
                    "series": item["assets"]["geoChunked"]["href"],
                    "native": item["assets"]["native"]["href"],
                    "static": static["assets"]["static"]["href"]}
        raise ValueError(f"No released version of {DATASET} is listed in the catalogue")

    def store(self, url):
        return Arco(url, self.session)


def newest_run(files):
    """The newest base day whose eight files are all its own, and those files."""
    days = {}
    for entry in files:
        if match := DAY_FILE.search(entry["name"]):
            base, day = match.groups()
            days[day_of(day)] = {**entry, "base": day_of(base)}
    for run in sorted({entry["base"] for entry in days.values()}, reverse=True):
        found = [days.get(run + timedelta(days=ago)) for ago in range(-1, HOURS // 24)]
        if all(entry and entry["base"] == run for entry in found):
            return run, found
    raise ValueError(f"No whole run among {len(days)} day files; the retry will look again")


def check_store(state, files, when):
    """The store holds the run its files name, and is not mid-update."""
    if state.get("updating"):
        raise ValueError(f"The store is being updated (since {state['updating']})")
    newest = max(moment(entry["modified"]) for entry in files)
    if not state.get("updated") or moment(state["updated"]) < newest:
        raise ValueError(f"The store was last updated {state.get('updated')} {when}, before the "
                         f"run's newest file ({stamp(newest)})")


def choose_cell(spot, latitudes, longitudes, sea):
    """(row, column, km) of the nearest sea cell within SEARCH_KM, or None."""
    reach_lat = SEARCH_KM / 111.0
    reach_lon = reach_lat / max(math.cos(math.radians(spot["lat"])), 0.05)
    rows = np.flatnonzero(np.abs(latitudes - spot["lat"]) <= reach_lat)
    columns = np.flatnonzero(np.abs(longitudes - spot["lon"]) <= reach_lon)
    near = [(distance_km(spot["lat"], spot["lon"], latitudes[i], longitudes[j]), int(i), int(j))
            for i in rows for j in columns if sea[i, j]]
    km, row, column = min(near, default=(math.inf, 0, 0))
    return (row, column, km) if km <= SEARCH_KM else None


def surface_mask(store):
    """Sea (bool) in the mask's top layer, the one whose elevation is nearest zero."""
    elevation = axis(store, "elevation")
    top = int(np.argmin(np.abs(elevation)))
    shape = store.array("mask")[0]["shape"]
    mask = store.read(["mask"], [(top, top + 1), (0, shape[1]), (0, shape[2])])["mask"][0]
    return np.nan_to_num(mask) > 0.5


def read_series(store, cells, run):
    """{spot id: [°C at each published hour]}, each 16 x 16 tile read once."""
    times = axis(store, "time")
    wanted = run.timestamp() + 3600.0 * np.arange(0, HOURS + 1, STEP_HOURS)
    units = store.array("time")[1].get("units", "")
    if not units.startswith("seconds since 1970-01-01"):
        raise ValueError(f"Unreadable time units {units!r}")
    first = int(np.searchsorted(times, wanted[0]))
    span = (first, first + HOURS + 1)
    if span[1] > len(times) or not np.array_equal(times[slice(*span)][::STEP_HOURS], wanted):
        raise ValueError(f"The store does not hold every hour of run {run:%Y%m%d}")
    _, *tile = store.array(SOURCE_VARIABLE)[0]["chunks"]
    shape = store.array(SOURCE_VARIABLE)[0]["shape"][1:]
    blocks = {}
    for spot, (row, column, _) in cells.items():
        blocks.setdefault((row // tile[0], column // tile[1]), []).append((spot, row, column))
    out = {}
    for block, members in sorted(blocks.items()):
        ranges = [(b * t, min((b + 1) * t, n)) for b, t, n in zip(block, tile, shape)]
        values = store.read([SOURCE_VARIABLE], [span, *ranges], WORKERS)[SOURCE_VARIABLE]
        for spot, row, column in members:
            series = values[::STEP_HOURS, row - ranges[0][0], column - ranges[1][0]]
            if not np.isfinite(series).all() or series.min() < MIN_CELSIUS \
                    or series.max() > MAX_CELSIUS:
                raise ValueError(f"{spot}: the sea cell it is read at has no plausible "
                                 "temperature at some hours of the run")
            out[spot] = [round(float(value), 1) for value in series]
    return out, len(blocks)


def build(marine, state, run, files, spots, now):
    static, store = marine.store(state["static"]), marine.store(state["series"])
    latitudes, longitudes = axis(store, "latitude"), axis(store, "longitude")
    sea = surface_mask(static)
    if sea.shape != (latitudes.size, longitudes.size) or not (
            np.allclose(axis(static, "latitude"), latitudes)
            and np.allclose(axis(static, "longitude"), longitudes)):
        raise ValueError("The temperature grid is not the land-sea mask's grid")
    chosen = {spot["id"]: choose_cell(spot, latitudes, longitudes, sea) for spot in spots}
    cells = {spot: cell for spot, cell in chosen.items() if cell}
    if not cells:
        raise ValueError("No riding place has a sea cell in the model")
    timing.start("download", workers=WORKERS)
    values, tiles = read_series(store, cells, run)
    timing.start("discover")
    after = marine.describe(now)
    check_store(after, files, "after the read")
    if (after["version"], after["updated"]) != (state["version"], state["updated"]):
        raise ValueError("The store changed while it was read; the retry reads it again")
    hours = range(0, HOURS + 1, STEP_HOURS)
    series, coverage = {}, {}
    for spot in spots:
        cell = chosen[spot["id"]]
        row = values.get(spot["id"], [None] * len(hours))
        series[spot["id"]] = [{"hour": hour, "validTime": stamp(run + timedelta(hours=hour)),
                               "values": {VARIABLE: value}} for hour, value in zip(hours, row)]
        coverage[spot["id"]] = ({
            "resolved": True, "nearestOffsetKm": round(cell[2], 2),
            "cellLat": round(float(latitudes[cell[0]]), 5),
            "cellLon": round(float(longitudes[cell[1]]), 5),
            "note": f"Read at the model's nearest sea cell, {cell[2]:.1f} km away."}
            if cell else {
            "resolved": False, "nearestOffsetKm": None,
            "note": f"The shelf model has no sea within {SEARCH_KM:g} km of this place."})
    label = run.strftime("%Y%m%d%H")
    manifest = {
        "schemaVersion": 1, "kind": "weather", "model": MODEL,
        "modelName": "North-West Shelf sea temperature", "provider": "Copernicus Marine Service",
        "modelDetail": "Met Office AMM15 ocean model of the North-West European Shelf",
        "run": label, "runTime": stamp(run), "generatedAt": stamp(now.replace(microsecond=0)),
        "stepHours": STEP_HOURS, "horizonHours": HOURS,
        "resolutionKm": 1.5, "resolutionLabel": "1/74° × 1/33°, about 1.5 km",
        "variables": VARIABLES, "frames": [], "spotSeries": series, "spotCoverage": coverage,
        "sourceProduct": PRODUCT, "sourceDataset": f"{DATASET}_{state['version']}",
        "sourceUpdated": state["updated"],
        "processing": (f"Every third hour of the model's hourly sea surface temperature, rounded to "
                       f"0.1 °C, at the nearest sea cell within {SEARCH_KM:g} km of each place "
                       f"({len(cells)} of {len(spots)}), never interpolated. Modelled, not measured."),
        "source": f"Copernicus Marine Service {PRODUCT}, read over public HTTPS",
        "sourceUrl": SOURCE_URL, "doi": DOI, "attribution": ATTRIBUTION, "licenseUrl": LICENSE_URL,
    }
    pointer = write_run(ROOT / "public" / "marine", f"{MODEL}.json", manifest,
                        f"{MODEL}-{label}-{HOURS}h-v1", spots)
    print(f"Published shelf sea temperature {label} for {len(cells)}/{len(spots)} places "
          f"from {tiles} tiles", flush=True)
    return pointer


def main(argv=None, marine=None, now=None):
    argparse.ArgumentParser(description=__doc__,
                            formatter_class=argparse.RawDescriptionHelpFormatter).parse_args(argv)
    now = now or datetime.now(timezone.utc)
    marine = marine or Marine(SESSION)
    timing.start("discover")
    state = marine.describe(now)
    months = sorted({f"{now + timedelta(days=days):%Y/%m}" for days in range(-4, 8)})
    run, files = newest_run(marine.listing(state, months))
    age = (now - run).total_seconds() / 3600
    if not 0 <= age <= MAX_AGE_HOURS:
        raise ValueError(f"The newest whole run, {run:%Y%m%d}, is {age:.0f} h old")
    if published_in_bucket(run.strftime("%Y%m%d%H")):
        print(f"Run {run:%Y%m%d} is already published; nothing to download.", flush=True)
        return UNCHANGED_EXIT
    check_store(state, files, "before the read")
    return build(marine, state, run, files, load_spots(), now)


if __name__ == "__main__":
    try:
        sys.exit(UNCHANGED_EXIT if main() == UNCHANGED_EXIT else 0)
    except Exception as error:
        print(f"Shelf sea temperature refresh failed: {error}. Last published run preserved.",
              file=sys.stderr)
        sys.exit(1)
    finally:
        timing.finish()
