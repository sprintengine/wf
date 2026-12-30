"""ICON-EU as DWD's open data publishes it since December 2026: its own native grid.

Until 3 December 2026 DWD put every field on a regular 0.0625° grid, one bz2 file a
field and hour, under `weather/nwp/icon-eu/grib/`. That tree is gone. The new one,
`weather/nwp/v1/m/icon-eu/p/<PARAMETER>/r/<run>/s/PT<hour>H00M.grib2`, holds the
model's own triangles: 768,608 values with no coordinates of their own, and the
centre of each triangle in two more fields, CLAT and CLON.

`native_grid` works out once a run how to put those values back on the 0.0625°
lattice the site has always been given, so nothing after the importers changes. Each
lattice point takes the three cell centres of the tightest triangle that holds it,
weighted by where in the triangle it lies: exact for a field that varies evenly, and
never above the highest or below the lowest of the three, so rain cannot go negative
nor cloud past 100 %. A code (present weather) takes its nearest cell instead.

fetch_forecast.py (wind) and fetch_icon_weather.py both read through here.
"""
from datetime import datetime
from itertools import combinations
import re
import sys

import eccodes as ec
import numpy as np

import timing

BASE = "https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p"
# The cycles that reach +120 h. The ones between (03, 09, 15, 21) stop at +51 h.
CYCLES = ("00", "06", "12", "18")
SPACING = 0.0625
GRID_TYPE = "unstructured_grid"
# How many of the nearest cells a lattice point's triangle is chosen from.
NEAREST = 8
# Bins the cells are looked up in, degrees of latitude and longitude. Each is about
# two cells across, so a point's own bin and the eight around it hold its neighbours.
BIN = (0.125, 0.2)


def directory(parameter, run):
    return f"{BASE}/{parameter}/r/{datetime.strptime(run, '%Y%m%d%H'):%Y-%m-%dT%H:00}/s/"


def runs(get, parameter):
    """Every main-cycle run listed for a parameter, newest first, as YYYYMMDDHH."""
    html = get(f"{BASE}/{parameter}/r/").decode()
    found = {"".join(parts) for parts in
             re.findall(r'href="(\d{4})-(\d{2})-(\d{2})T(\d{2})(?::|%3A)00/"', html, re.IGNORECASE)}
    return sorted((run for run in found if run[-2:] in CYCLES), reverse=True)


def listing(get, parameter, run):
    """{hour: url} of the whole hours listed for one parameter of one run."""
    base = directory(parameter, run)
    names = re.findall(r'href="(PT(\d{3})H00M\.grib2)"', get(base).decode())
    return {int(hour): base + name for name, hour in names}


def discover(get, parameters, hours, requested_run=None):
    """The newest run with every parameter at every hour: (run, {(hour, field): url}).

    `parameters` is {field: DWD's directory}. Inventories are inspected rather than
    guessing when a run is out, and an unreadable one only rules out its own run."""
    first = next(iter(parameters.values()))
    for run in runs(get, first):
        if requested_run and run != requested_run:
            continue
        urls = {}
        try:
            for field, parameter in parameters.items():
                listed = listing(get, parameter, run)
                urls.update({(hour, field): listed[hour] for hour in hours})
        except KeyError:
            print(f"Skipping incomplete ICON-EU {run}", flush=True)
            continue
        except Exception as error:
            print(f"Inventory unavailable ({run}): {error}", file=sys.stderr)
            continue
        return run, urls
    raise RuntimeError("No complete requested run is available. Existing forecast has not been changed.")


def check_grib(data, url):
    """One whole GRIB2 message, not an error page or a download cut short."""
    if data[:4] != b"GRIB" or data[-4:] != b"7777" or int.from_bytes(data[8:16], "big") != len(data):
        raise ValueError(f"Not a whole GRIB response: {url}")
    return data


def coordinate(data, number, run):
    """The cells' latitudes (191/1) or longitudes (191/2), and the grid they are of."""
    handle = ec.codes_new_from_message(data)
    try:
        found = tuple(ec.codes_get(handle, key) for key in ("parameterCategory", "parameterNumber", "gridType"))
        if found != (191, number, GRID_TYPE):
            raise ValueError(f"Expected the ICON-EU cell coordinates, not {found}")
        if f'{ec.codes_get(handle, "dataDate")}{ec.codes_get(handle, "dataTime"):04d}' != run + "00":
            raise ValueError("Cell coordinates of another run")
        return ec.codes_get_values(handle), ec.codes_get(handle, "uuidOfHGrid")
    finally:
        ec.codes_release(handle)


def neighbours(lats, lons, points_lat, points_lon):
    """The NEAREST cells to each point, nearest first, and each one's offset from it.

    Offsets are in degrees of latitude, with longitude narrowed to match."""
    south, west = lats.min(), lons.min()
    rows = ((lats - south) // BIN[0]).astype(int) + 1
    columns = ((lons - west) // BIN[1]).astype(int) + 1
    height, width = rows.max() + 2, columns.max() + 2
    bins = rows * width + columns
    order = np.argsort(bins, kind="stable")
    counts = np.bincount(bins, minlength=height * width)
    starts = np.concatenate(([0], np.cumsum(counts)[:-1]))
    slots = np.arange(counts.max())
    row = np.clip(((points_lat - south) // BIN[0]).astype(int) + 1, 1, height - 2)
    column = np.clip(((points_lon - west) // BIN[1]).astype(int) + 1, 1, width - 2)
    around = np.stack([(row + dy) * width + column + dx for dy in (-1, 0, 1) for dx in (-1, 0, 1)], axis=1)
    exists = slots < counts[around][..., None]
    places = np.where(exists, starts[around][..., None] + slots, 0).reshape(len(row), -1)
    cells = order[places]
    dy = lats[cells] - points_lat[:, None]
    dx = (lons[cells] - points_lon[:, None]) * np.cos(np.radians(points_lat))[:, None]
    distance = np.where(exists.reshape(len(row), -1), dx * dx + dy * dy, np.inf)
    nearest = np.argsort(distance, axis=1, kind="stable")[:, :NEAREST]
    if not np.all(np.isfinite(np.take_along_axis(distance, nearest, axis=1))):
        raise ValueError("The ICON-EU cells do not cover the crop")
    return tuple(np.take_along_axis(value, nearest, axis=1) for value in (cells, dx, dy))


def triangles(cells, dx, dy):
    """For each point, the cells and weights of the tightest triangle that holds it."""
    best = np.full(len(cells), np.inf)
    chosen = np.zeros((len(cells), 3), dtype=np.int64)
    weights = np.zeros((len(cells), 3))
    for corners in combinations(range(cells.shape[1]), 3):
        (xa, xb, xc), (ya, yb, yc) = (tuple(offset[:, corner] for corner in corners) for offset in (dx, dy))
        area = (xb - xa) * (yc - ya) - (xc - xa) * (yb - ya)
        with np.errstate(divide="ignore", invalid="ignore"):
            # The point is the origin, so each weight is the area it makes with the other two.
            share = np.stack([(xb * yc - xc * yb) / area, (xc * ya - xa * yc) / area,
                              (xa * yb - xb * ya) / area], axis=1)
        reach = np.maximum.reduce([(xa - xb) ** 2 + (ya - yb) ** 2, (xb - xc) ** 2 + (yb - yc) ** 2,
                                   (xc - xa) ** 2 + (yc - ya) ** 2])
        better = (np.abs(area) > 1e-7) & np.all(share >= -1e-9, axis=1) & (reach < best)
        best[better] = reach[better]
        chosen[better] = cells[better][:, corners]
        weights[better] = share[better]
    if not np.all(np.isfinite(best)):
        raise ValueError("The ICON-EU cells do not surround every point of the crop")
    weights = np.clip(weights, 0, 1)
    return chosen, weights / weights.sum(axis=1, keepdims=True)


def native_grid(clat, clon, run, bbox):
    """How to read the crop from a native field: a layout for `decode`.

    (the grid's id and size, (cells, weights, nearest cell), the published grid)."""
    lats, identity = coordinate(clat, 1, run)
    lons, other = coordinate(clon, 2, run)
    if identity != other or len(lats) != len(lons):
        raise ValueError("The ICON-EU cell coordinates are of two grids")
    west, south, east, north = bbox
    xs = west + SPACING * np.arange(round((east - west) / SPACING) + 1)
    ys = north - SPACING * np.arange(round((north - south) / SPACING) + 1)
    near = np.flatnonzero((lats > south - 0.5) & (lats < north + 0.5) & (lons > west - 0.5) & (lons < east + 0.5))
    if not len(near):
        raise ValueError("The ICON-EU cells do not cover the crop")
    parts = []
    # A row at a time in blocks, so the candidates of 56,817 points are never all held.
    for block in np.array_split(ys, max(1, len(ys) // 16)):
        points_lat, points_lon = (axis.ravel() for axis in np.meshgrid(block, xs, indexing="ij"))
        cells, dx, dy = neighbours(lats[near], lons[near], points_lat, points_lon)
        parts.append((*triangles(cells, dx, dy), cells[:, 0]))
    chosen, weights, closest = (np.concatenate(part) for part in zip(*parts))
    grid = {"width": len(xs), "height": len(ys), "west": float(xs[0]), "east": float(xs[-1]),
            "north": float(ys[0]), "south": float(ys[-1]), "dx": SPACING, "dy": SPACING,
            "order": "north-to-south, west-to-east", "units": "m/s"}
    return (identity, len(lats)), (near[chosen], weights, near[closest]), grid


METADATA = ("parameterCategory", "parameterNumber", "units", "level", "typeOfLevel", "gridType", "stepUnits",
            "startStep", "endStep", "dataDate", "dataTime", "validityDate", "validityTime", "stepType")


def decode(data, layout, check, nearest=False):
    """One native field on the published lattice, and its metadata once `check` passes it."""
    with timing.phase("decode"):
        handle = ec.codes_new_from_message(data)
        try:
            # ecCodes represents zero-length steps in minutes unless explicitly normalised.
            ec.codes_set(handle, "stepUnits", 1)
            # DWD's own tables name ICON's cloud, CAPE and weather parameters, so the
            # originating centre is part of their identity.
            if ec.codes_get(handle, "centre") != "edzw":
                raise ValueError("Expected a DWD (edzw) ICON-EU message")
            metadata = {key: ec.codes_get(handle, key) for key in METADATA}
            if metadata["gridType"] != GRID_TYPE:
                raise ValueError("Expected ICON-EU's native grid")
            check(metadata)
            signature, (cells, weights, closest), _ = layout
            values = ec.codes_get_values(handle)
            if (ec.codes_get(handle, "uuidOfHGrid"), len(values)) != signature:
                raise ValueError("Grid changed within a run")
            if ec.codes_get(handle, "numberOfMissing"):
                values = np.where(values == ec.codes_get(handle, "missingValue"), np.nan, values)
            values = values[closest] if nearest else np.sum(values[cells] * weights, axis=1)
            if not np.all(np.isfinite(values)):
                raise ValueError("Missing values in the cropped field")
            return values, metadata
        finally:
            ec.codes_release(handle)
