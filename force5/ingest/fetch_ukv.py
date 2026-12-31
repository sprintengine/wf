"""Publish the Met Office's 2 km UK model (UKV): wind and gusts for Britain and Ireland.

The Met Office publishes UKV on an anonymous S3 bucket, `met-office-atmospheric-
model-data` in eu-west-2, under CC BY-SA 4.0: free, unsupported and with no promise
of service, so nothing may depend on it alone. One NetCDF4 file holds one field at
one valid time on a 2 km Lambert azimuthal equal-area grid (1042 x 970 cells), about
1.3 MB each. A run to +54 h needs 164 files, about 215 MB. No subset exists.

Runs. 00, 06, 09, 12, 18 and 21 UTC reach +54 h, and 03 and 15 UTC +120 h; the
others stop at +12 h and are not used. A run is listed about 3 h 30 m after its time.
The hourly maximum gust stops at +54 h in every run, so this adapter does too.

Wind. The files carry speed and direction, not components. The direction is the
bearing the wind comes from, clockwise from true north (checked at the domain's edges,
where the grid's own north is 11 degrees out, against the Met Office's global model),
so the components are made
at the native points and resampled as a pair: a bearing cannot be averaged across
north. The gust is the highest in the hour ending at the frame. Initialization has
no hour before it, and is published as unavailable.

Its job ships disabled until the British site needs it. To run it by hand:

    FORCE5_WORK_DIR=/tmp/ukv python fetch_ukv.py --hours 6
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import io
import re
import sys
import time
from urllib.parse import quote
from xml.etree import ElementTree

import h5py
import numpy as np
from pyproj import Proj
import requests

from f5bin import publish_frame
from fetch_forecast import ROOT, is_british, load_spots, published_in_bucket, sample
from registry import UNCHANGED_EXIT
from rundir import write_run
import timing

MODEL = "ukv"
BUCKET_URL = "https://met-office-atmospheric-model-data.s3.eu-west-2.amazonaws.com"
PREFIX = "uk-deterministic-2km"
SOURCE_URL = "https://registry.opendata.aws/met-office-uk-deterministic/"
LICENSE_URL = "https://creativecommons.org/licenses/by-sa/4.0/"
ATTRIBUTION = ("Weather data: Met Office UKV model, © British Crown copyright, the Met Office, "
               "licensed under CC BY-SA 4.0. Resampled and cropped by wingfoil.ie; this derived data is "
               "offered under the same licence, CC BY-SA 4.0. Not endorsed by the Met Office.")
USER_AGENT = "Force5/0.1 (wingfoil.ie)"
CYCLE_HOURS = 3
LOOKBACK_CYCLES = 5
FORECAST_HOURS = 54
CONCURRENCY = 6
TIMEOUT = (15, 60)
ATTEMPTS = 3
MAX_SPEED = 150
# Britain, Ireland, Orkney and Shetland, on the global lattice the tiles need
# (docs/TILING_DESIGN.md, decision 2): whole cells from 180 W and 90 N.
GRID = {"width": 529, "height": 601, "west": -11.0, "east": 2.2,
        "north": 61.0, "south": 49.0, "dx": 0.025, "dy": 0.02,
        "order": "north-to-south, west-to-east", "units": "m/s"}
# What the run publishes as its map: every fourth column and fifth row. No page
# draws this model, and its tiles at full size are 9,000 files a run, over a
# million writes a month. The places are read from GRID.
MAP_STRIDE = (5, 4)
MAP_GRID = {**GRID, "width": 133, "height": 121, "dx": 0.1, "dy": 0.1}
# field: (name in the file's key, NetCDF variable, units)
FIELDS = {"speed": ("wind_speed_at_10m", "wind_speed", "m s-1"),
          "direction": ("wind_direction_at_10m", "wind_from_direction", "degrees"),
          "gust": ("wind_gust_at_10m_max-PT01H", "wind_speed_of_gust", "m s-1")}
PROJECTION = {"semi_major_axis": 6378137.0, "semi_minor_axis": 6356752.314140356,
              "longitude_of_projection_origin": -2.5, "latitude_of_projection_origin": 54.9,
              "false_easting": 0.0, "false_northing": 0.0, "longitude_of_prime_meridian": 0.0}
SESSION = timing.count_responses(requests.Session())


def compact(moment):
    return moment.strftime("%Y%m%dT%H%MZ")


def key_for(run, hour, field):
    return (f"{PREFIX}/{compact(run)}/{compact(run + timedelta(hours=hour))}-"
            f"PT{hour:04d}H00M-{FIELDS[field][0]}.nc")


def wanted(run, hours):
    """{(hour, field): key}. Hour zero has no hour before it, so no gust maximum."""
    return {(hour, field): key_for(run, hour, field)
            for hour in hours for field in FIELDS if hour or field != "gust"}


def get(url):
    for attempt in range(ATTEMPTS):
        try:
            response = SESSION.get(url, timeout=TIMEOUT, headers={"User-Agent": USER_AGENT})
            response.raise_for_status()
            return response.content
        except Exception:
            if attempt == ATTEMPTS - 1:
                raise
            time.sleep(2 ** attempt)


def listing(prefix):
    """Every key under `prefix`, following continuation tokens."""
    namespace = {"s3": "http://s3.amazonaws.com/doc/2006-03-01/"}
    keys, token = set(), None
    while True:
        query = f"list-type=2&prefix={quote(prefix, safe='/')}"
        if token:
            query += f"&continuation-token={quote(token, safe='')}"
        root = ElementTree.fromstring(get(f"{BUCKET_URL}/?{query}"))
        keys |= {item.findtext("s3:Key", namespaces=namespace)
                 for item in root.findall("s3:Contents", namespace)}
        if root.findtext("s3:IsTruncated", namespaces=namespace) != "true":
            return keys
        token = root.findtext("s3:NextContinuationToken", namespaces=namespace)


def candidates(now, requested=None):
    if requested:
        if not re.fullmatch(r"[0-9]{10}", requested):
            raise ValueError("--run is YYYYMMDDHH")
        run = datetime.strptime(requested, "%Y%m%d%H").replace(tzinfo=timezone.utc)
        if run.hour % CYCLE_HOURS:
            raise ValueError("Only UKV's three-hourly runs reach +54 h")
        return [run]
    newest = now.replace(minute=0, second=0, microsecond=0)
    newest -= timedelta(hours=newest.hour % CYCLE_HOURS)
    return [newest - timedelta(hours=CYCLE_HOURS * back) for back in range(LOOKBACK_CYCLES)]


def discover(now, hours, requested=None):
    """The newest run whose every needed file is listed."""
    for run in candidates(now, requested):
        files = wanted(run, hours)
        missing = set(files.values()) - listing(f"{PREFIX}/{compact(run)}/")
        if not missing:
            return run, files
        print(f"Skipping UKV {compact(run)}: {len(missing)} of {len(files)} files missing", flush=True)
    raise RuntimeError("No complete UKV run is listed. The published forecast has not been changed.")


def text(value):
    return value.decode() if isinstance(value, bytes) else str(value)


def number(value):
    return float(np.asarray(value).reshape(-1)[0])


def make_layout(x, y):
    """Where each cell of GRID falls on the native grid, as bilinear weights."""
    for name, axis in (("x", x), ("y", y)):
        steps = np.diff(axis)
        if not np.allclose(steps, 2000.0, atol=0.5):
            raise ValueError(f"UKV's {name} axis is no longer a 2 km step")
    projection = Proj(proj="laea", lat_0=PROJECTION["latitude_of_projection_origin"],
                      lon_0=PROJECTION["longitude_of_projection_origin"],
                      a=PROJECTION["semi_major_axis"], b=PROJECTION["semi_minor_axis"])
    longitude, latitude = np.meshgrid(GRID["west"] + np.arange(GRID["width"]) * GRID["dx"],
                                      GRID["north"] - np.arange(GRID["height"]) * GRID["dy"])
    target_x, target_y = projection(longitude.ravel(), latitude.ravel())
    gx, gy = (target_x - float(x[0])) / 2000.0, (target_y - float(y[0])) / 2000.0
    nx, ny = len(x), len(y)
    if np.any((gx < 0) | (gx > nx - 1) | (gy < 0) | (gy > ny - 1)):
        raise ValueError("Target crop exceeds UKV's domain")
    ix = np.minimum(np.floor(gx).astype(int), nx - 2)
    iy = np.minimum(np.floor(gy).astype(int), ny - 2)
    return {"x": np.array(x), "y": np.array(y), "nx": nx, "indices": iy * nx + ix,
            "tx": gx - ix, "ty": gy - iy}


def resample(values, layout):
    i, nx, tx, ty = (layout[key] for key in ("indices", "nx", "tx", "ty"))
    return ((values[i] * (1 - tx) + values[i + 1] * tx) * (1 - ty)
            + (values[i + nx] * (1 - tx) + values[i + nx + 1] * tx) * ty)


def read_field(data, field, run, hour, layout=None):
    """One file's values, flat, after checking it is the field, run and hour asked for."""
    _, variable, units = FIELDS[field]
    label = f"UKV {field} +{hour} h"
    with h5py.File(io.BytesIO(data), "r") as handle:
        if variable not in handle:
            raise ValueError(f"{label}: no {variable} in the file")
        dataset = handle[variable]
        if text(dataset.attrs.get("units", b"")) != units:
            raise ValueError(f"{label}: units are {text(dataset.attrs.get('units', b''))!r}")
        if number(handle["height"][()]) != 10.0:
            raise ValueError(f"{label}: not at 10 m")
        epoch = int(run.timestamp())
        if int(handle["forecast_reference_time"][()]) != epoch:
            raise ValueError(f"{label}: from another run")
        if (int(handle["forecast_period"][()]) != hour * 3600
                or int(handle["time"][()]) != epoch + hour * 3600):
            raise ValueError(f"{label}: at another hour")
        if field == "gust":
            window = [int(value) for value in handle["forecast_period_bnds"][()]]
            if (window != [(hour - 1) * 3600, hour * 3600]
                    or text(dataset.attrs.get("cell_methods", b"")) != "time: maximum"):
                raise ValueError(f"{label}: not the maximum of the hour before")
        mapping = handle[text(dataset.attrs.get("grid_mapping", b""))]
        for key, expected in PROJECTION.items():
            if abs(number(mapping.attrs[key]) - expected) > 1e-6:
                raise ValueError(f"{label}: the projection's {key} changed")
        x, y = handle["projection_x_coordinate"][()], handle["projection_y_coordinate"][()]
        if layout is None:
            layout = make_layout(x, y)
        elif not (np.array_equal(x, layout["x"]) and np.array_equal(y, layout["y"])):
            raise ValueError(f"{label}: on a different grid")
        if dataset.shape != (len(y), len(x)):
            raise ValueError(f"{label}: shape {dataset.shape}")
        values = dataset[()].astype(np.float64).ravel()
    high = 360.0 if field == "direction" else MAX_SPEED
    if not np.all(np.isfinite(values)) or np.any(values < 0) or np.any(values > high):
        raise ValueError(f"{label}: missing or implausible values")
    return values, layout


@timing.timed("decode")
def decode(bodies, run, hour, layout=None):
    """{field: file} to a frame's u, v and gust on GRID."""
    speed, layout = read_field(bodies["speed"], "speed", run, hour, layout)
    bearing, layout = read_field(bodies["direction"], "direction", run, hour, layout)
    angle = np.radians(bearing)
    frame = {"u": np.round(resample(-speed * np.sin(angle), layout), 2).tolist(),
             "v": np.round(resample(-speed * np.cos(angle), layout), 2).tolist(),
             "gust": None, "gustIntervalHours": None}
    if hour:
        gust, layout = read_field(bodies["gust"], "gust", run, hour, layout)
        frame["gust"] = np.round(resample(gust, layout), 2).tolist()
        frame["gustIntervalHours"] = [hour - 1, hour]
    return frame, layout


def thinned(values):
    """A field on GRID, at MAP_GRID's points."""
    rows, columns = MAP_STRIDE
    return np.reshape(values, (GRID["height"], GRID["width"]))[::rows, ::columns].ravel().tolist()


def spot_point(fields, spot):
    point = {name: sample(GRID, fields[name], spot["lon"], spot["lat"]) for name in ("u", "v")}
    if None in point.values():
        raise ValueError(f"{spot['id']} is outside UKV's crop")
    point["gust"] = (sample(GRID, fields["gust"], spot["lon"], spot["lat"])
                     if fields["gust"] is not None else None)
    return point


def main(argv=None, now=None):
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--hours", type=int, default=FORECAST_HOURS)
    parser.add_argument("--step", type=int, choices=[1, 3], default=1)
    parser.add_argument("--run", help="Optional available YYYYMMDDHH run")
    args = parser.parse_args(argv)
    if not 3 <= args.hours <= FORECAST_HOURS or args.hours % args.step:
        parser.error(f"Use 3-{FORECAST_HOURS} hours, divisible by step")
    hours = list(range(0, args.hours + 1, args.step))
    timing.start("discover")
    started, files = discover(now or datetime.now(timezone.utc), hours, args.run)
    run = started.strftime("%Y%m%d%H")
    if published_in_bucket(run, args.run):
        print(f"UKV {run} is already published; nothing to download.", flush=True)
        return UNCHANGED_EXIT
    print(f"UKV {run}: downloading {len(files)} files", flush=True)
    # Britain's places alone: Ireland's are HARMONIE's, and stay so past its run
    # (force5/src/lead.ts, BRITISH_MODEL).
    spots = [spot for spot in load_spots() if is_british(spot)]
    output = ROOT / "public" / "weather"
    prefix = f"ukv-{run}-{args.hours}h-v1"
    series = {spot["id"]: [] for spot in spots}
    frames, layout = [], None
    timing.start("download", workers=CONCURRENCY)
    with ThreadPoolExecutor(max_workers=CONCURRENCY) as pool:
        # An hour at a time, so only one hour's files are ever in memory.
        for hour in hours:
            names = [field for field in FIELDS if (hour, field) in files]
            bodies = dict(zip(names, pool.map(
                lambda field: get(f"{BUCKET_URL}/{files[(hour, field)]}"), names)))
            fields, layout = decode(bodies, started, hour, layout)
            valid = (started + timedelta(hours=hour)).isoformat().replace("+00:00", "Z")
            shown = {name: thinned(fields[name]) if fields[name] is not None else None
                     for name in ("u", "v", "gust")}
            publish_frame(output, prefix, {"model": MODEL, "run": run, "hour": hour,
                                           "validTime": valid, "grid": MAP_GRID, **fields, **shown})
            frames.append({"hour": hour, "validTime": valid,
                           "gustIntervalHours": fields["gustIntervalHours"]})
            for spot in spots:
                series[spot["id"]].append({"hour": hour, "validTime": valid,
                                           **spot_point(fields, spot)})
            print(f"  +{hour:03d}h validated and regridded", flush=True)
    manifest = {
        "schemaVersion": 1, "model": MODEL, "modelName": "UKV", "provider": "Met Office",
        "modelDetail": "Met Office UK deterministic model (UKV)", "resolutionKm": 2,
        "run": run, "runTime": started.isoformat().replace("+00:00", "Z"),
        "generatedAt": datetime.now(timezone.utc).isoformat(), "stepHours": args.step,
        "grid": MAP_GRID, "frames": frames, "spotForecasts": series,
        "gustAvailable": True, "gustMissingHours": [0],
        "gustDescription": ("Highest 10 m gust in the hour ending at each forecast time, as the Met Office "
                            "publishes it. Initialization (+0h) has no preceding hour and is shown as "
                            "unavailable, not zero."),
        "processing": ("Native 2 km equal-area grid. Speed and direction made into east and north components "
                       "at native points, then bilinearly resampled to 0.025° × 0.02°, where the places are read; "
                       "gusts resampled the same way. Map frames keep every 0.1°. Cropped to Britain and Ireland; no extrapolation."),
        "sourceUrl": SOURCE_URL, "attribution": ATTRIBUTION, "licenseUrl": LICENSE_URL}
    write_run(output, "ukv.json", manifest, prefix, spots)
    print(f"Published {len(frames)} UKV frames for {len(spots)} riding places.", flush=True)


if __name__ == "__main__":
    try:
        sys.exit(main() or 0)
    except Exception as error:
        print(f"UKV refresh failed: {error}. Last published snapshot preserved.", file=sys.stderr)
        sys.exit(1)
    finally:
        timing.finish()
