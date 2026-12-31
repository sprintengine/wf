"""Download ECMWF IFS open-data surface weather and publish an Ireland variables bundle.

The surface-weather half of the run the `ecmwf` wind importer reads, as its own
bundle: cloud by layer, rain and air temperature, which the site mixes with
ICON-EU weather's and GFS weather's (force5/src/weatherMix.ts). Public 0.25°
open data, CC BY 4.0, no API key: six whole-globe fields a step by HTTP range,
some 2.3 MB, and 200 MB a run.

It publishes a `kind: "weather"` bundle in ICON-EU weather's own names, with a
precomputed series per riding location and a map frame at every step carrying
`precip` and `clct`, as the other two do. Steps are ECMWF's own: three-hourly
to +144 h and six-hourly to +360 h; no hour is invented here.

Units are converted and rounded once, here: °C, mm, %. `tp` is ECMWF's
precipitation accumulated since initialization and `precip` the amount in the
interval ending at the step, differenced from it and null at hour 0. `pop` is
the chance of rain over the same interval, from the cells around each place
(rain_chance.py). There is no present-weather code: ECMWF publishes none, and
the mix takes the code from the finer models.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import os
import sys

import eccodes as ec
import numpy as np

from cadence import ECMWF_HOURS
from fetch_ecmwf import SOURCE_URL, client, run_datetime
from fetch_ecmwf_wave import cadence_for
from fetch_forecast import (ROOT, decode_handle, load_spots, published_in_bucket, sample, spots_file,
                            write_json)
from fetch_icon_weather import CLOUD_FRAME_STEP, FRAME_VARIABLES, frame_cloud
import rain_chance
from registry import MODELS, UNCHANGED_EXIT
from rundir import frame_name, write_run
import sky_cover
import timing

MODEL = "ecmwf-weather"
MAX_AGE_HOURS = MODELS[MODEL]["maxAgeHours"]
KELVIN = -273.15     # Added to kelvin to get degrees Celsius.


def cloud(param, param_id, label, description):
    """One cloud field: a fraction in the source, whole per cent as published."""
    return {"param": param, "paramId": param_id, "units": "%", "sourceUnits": ("(0 - 1)", "%"),
            "decimals": 0, "range": (0.0, 100.0), "slack": 1.0, "label": label,
            "description": f"{description} (ECMWF {param}), whole per cent"}


# Every published variable, in publication order. `param` is ECMWF's open-data
# name and `paramId` ecCodes' for the same field; `precip` and `pop` are derived
# here. `range` is the plausible published range: a value outside it plus `slack`
# fails the run, and a value inside the slack is clipped.
VARIABLES = {
    "t2m": {"param": "2t", "paramId": 167, "sourceUnits": ("K",), "offset": KELVIN,
            "decimals": 1, "range": (-50.0, 60.0), "units": "°C", "label": "Air temperature",
            "description": "Air temperature 2 m above ground (ECMWF 2t), converted from kelvin"},
    "tp": {"param": "tp", "paramId": 228, "sourceUnits": ("m",), "scale": 1000.0, "accum": True,
           "decimals": 1, "range": (0.0, 2000.0), "units": "mm", "label": "Precipitation since run",
           "description": "Total precipitation accumulated from initialization to this hour "
                          "(ECMWF tp), converted from metres"},
    "precip": {"param": None, "decimals": 1, "range": (0.0, 500.0), "units": "mm",
               "label": "Precipitation",
               "description": "Precipitation in the interval ending at this hour, differenced from "
                              "the tp accumulation; null at initialization, which has no interval"},
    # A place's own, never a cell's, and published in the series only.
    "pop": {"param": None, **rain_chance.VARIABLE},
    "clct": cloud("tcc", 164, "Total cloud", "Total cloud cover through the whole column"),
    "clcl": cloud("lcc", 186, "Low cloud", "Low cloud cover"),
    "clcm": cloud("mcc", 187, "Medium cloud", "Medium cloud cover"),
    "clch": cloud("hcc", 188, "High cloud", "High cloud cover"),
}
READ = {name: entry for name, entry in VARIABLES.items() if entry["param"]}
PARAMS = [entry["param"] for entry in READ.values()]
BY_ID = {entry["paramId"]: name for name, entry in READ.items()}


def validate_metadata(metadata, field, run, hour):
    """ECMWF contract for one surface field: units, statistical processing, step, run."""
    entry = READ[field]
    if metadata["units"] not in entry["sourceUnits"]:
        raise ValueError(f"Unexpected units for {field}: {metadata['units']}")
    if metadata["gridType"] != "regular_ll":
        raise ValueError("Expected a regular latitude/longitude grid")
    # The accumulation runs from initialization; everything else is read at the valid hour.
    accum = entry.get("accum", False)
    if metadata["stepType"] != ("accum" if accum else "instant"):
        raise ValueError(f"Unexpected statistical processing for {field}")
    if metadata["stepUnits"] != 1 or metadata["startStep"] != (0 if accum else hour) \
            or metadata["endStep"] != hour:
        raise ValueError("Forecast lead time mismatch")
    if f'{metadata["dataDate"]}{metadata["dataTime"]:04d}' != run + "00":
        raise ValueError("Mixed forecast runs")
    expected_valid = datetime.strptime(run, "%Y%m%d%H") + timedelta(hours=hour)
    if f'{metadata["validityDate"]}{metadata["validityTime"]:04d}' != expected_valid.strftime("%Y%m%d%H%M"):
        raise ValueError("Valid time mismatch")


def convert(field, values, units):
    """Source units to published units, range-checked once and rounded once."""
    entry = READ[field]
    scale = 100.0 if units == "(0 - 1)" else entry.get("scale", 1.0)
    low, high = entry["range"]
    values = (values + entry.get("offset", 0.0)) * scale
    slack = entry.get("slack", 0.5)
    if np.any(values < low - slack) or np.any(values > high + slack):
        raise ValueError(f"Implausible {field} value in the ECMWF crop")
    values = np.clip(values, low, high)
    if entry["decimals"] == 0:
        return [int(value) for value in np.rint(values)]
    return np.round(values, entry["decimals"]).tolist()


def decode(path, run, hour, layout=None):
    """Every field of one step, validated and cropped to the shared Ireland box."""
    fields = {}
    with path.open("rb") as stream:
        while True:
            handle = ec.codes_grib_new_from_file(stream)
            if handle is None:
                break
            try:
                field = BY_ID.get(ec.codes_get(handle, "paramId"))
                if field is None or field in fields:
                    raise ValueError("Unexpected or duplicate ECMWF weather parameter")
                if ec.codes_get(handle, "centre") != "ecmf" or ec.codes_get(handle, "dataType") != "fc":
                    raise ValueError("Expected ECMWF IFS control forecast, not ensemble/analysis")
                units = ec.codes_get(handle, "units")
            except Exception:
                ec.codes_release(handle)
                raise
            fields[field], layout, _ = decode_handle(
                handle, field, run, hour, layout, validate_metadata,
                lambda name, values, units=units: convert(name, values, units))
    if set(fields) != set(READ):
        raise ValueError(f"ECMWF +{hour:03d}h is missing "
                         f"{', '.join(sorted(set(READ) - set(fields)))}")
    if layout[2]["dx"] != 0.25 or layout[2]["dy"] != 0.25:
        raise ValueError("Expected the 0.25-degree open-data grid")
    return fields, layout


def derive_precip(current, previous):
    """The interval's own amount; a tiny decrease between two packings is no rain."""
    difference = np.asarray(current, dtype=float) - np.asarray(previous, dtype=float)
    return np.round(np.clip(difference, 0.0, VARIABLES["precip"]["range"][1]), 1).tolist()


def sample_variable(grid, values, lon, lat, field):
    point = sample(grid, values, lon, lat)
    if point is None:
        return None
    decimals = VARIABLES[field]["decimals"]
    return int(round(point)) if decimals == 0 else round(point, decimals)


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", help="Optional YYYYMMDDHH, cycle 00 or 12")
    parser.add_argument("--source", choices=["ecmwf", "aws", "google"], default="ecmwf",
                        help="Official ECMWF public mirror (default: ECMWF's own)")
    parser.add_argument("--hours", type=int, default=ECMWF_HOURS[-1],
                        help="Horizon; must end on a step of the IFS ladder "
                             "(3-hourly to +144h, then 6-hourly to +360h)")
    args = parser.parse_args(argv)
    if args.hours not in ECMWF_HOURS[1:]:
        parser.error("The horizon must be one of the source's own steps: 3-hourly to "
                     "+144h, then 6-hourly to +360h")
    return args


def frame_payload(run, hour, valid, grid, interval, fields):
    """One step's map frame, as ICON-EU weather's: the rain in the step's interval
    (nulls at initialization, which has none) and the cloud as seen at the hour."""
    precip = fields["precip"]
    return {"model": MODEL, "run": run, "hour": hour, "validTime": valid, "grid": grid,
            "precipIntervalHours": interval,
            "precip": [None] * (grid["width"] * grid["height"]) if precip is None else precip,
            "clct": frame_cloud(sky_cover.seen_cloud(fields["clcl"], fields["clcm"], fields["clch"]))}


def manifest_for(run, run_time, hours, grid, frames, series):
    return {
        "schemaVersion": 1, "kind": "weather", "model": MODEL,
        "modelName": "ECMWF weather", "provider": "ECMWF",
        "modelDetail": "IFS medium-range control forecast, surface fields",
        "resolutionKm": None, "resolutionLabel": "0.25° open-data grid",
        "run": run, "runTime": run_time.isoformat().replace("+00:00", "Z"),
        "generatedAt": datetime.now(timezone.utc).isoformat(), "stepHours": 3,
        "stepRanges": cadence_for(hours), "grid": grid,
        "variables": {name: {key: entry[key] for key in ("units", "label", "description")}
                      for name, entry in VARIABLES.items()},
        "frameVariables": list(FRAME_VARIABLES),
        "frames": frames, "horizonHours": hours[-1], "spotSeries": series,
        "rainChanceNote": rain_chance.NOTE,
        "cloudNote": sky_cover.NOTE,
        "precipitationNote": (
            "tp is ECMWF's own accumulation since initialization; precip is the amount in the "
            "interval ending at each step, three hours long to +144 h and six beyond, obtained by "
            "differencing it, clamped at zero and null at initialization, which has no interval. "
            "Each frame and series step declares that interval in precipIntervalHours."),
        "processing": (
            f"Six ECMWF IFS 0.25° surface fields ({', '.join(PARAMS)}) are read from one run, "
            "checked for parameter, units, statistical processing, initialization and valid time, "
            "then cropped to 18°W–2°E / 48°–61°N on the source grid, rows north-to-south and columns "
            "west-to-east. Values are converted to the published units and rounded once (0.1 °C, "
            "whole per cent, 0.1 mm); a value outside its plausible range fails the run. precip is "
            "derived by differencing tp, and pop from precip around each place (see rainChanceNote). "
            "Each frame carries precip and clct for the map, clct there as cloudNote says and "
            f"rounded to the nearest {CLOUD_FRAME_STEP} %; spotSeries carries every variable at "
            "every published hour, bilinearly sampled except pop. No hour is interpolated: only "
            "native forecast steps are published."),
        "sourceUrl": SOURCE_URL,
        "attribution": (
            f"© {run_time.year} European Centre for Medium-Range Weather Forecasts (ECMWF). This "
            "service is based on data and products of the European Centre for Medium-Range Weather "
            "Forecasts (ECMWF). Data cropped and processed by Force5 under CC BY 4.0. ECMWF provides "
            "no warranty and accepts no liability for errors, availability or consequences of use; "
            "it does not endorse Force5."),
        "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
        "termsUrl": "https://apps.ecmwf.int/datasets/licences/general/",
    }


def main(argv=None):
    args = parse_args(argv)
    hours = [hour for hour in ECMWF_HOURS if hour <= args.hours]
    timing.start("discover")
    # Probing the last step avoids the shorter 06/18 products and a run still publishing.
    run = args.run or client(args.source).latest(step=args.hours, stream="oper",
                                                 type="fc").strftime("%Y%m%d%H")
    run_time = run_datetime(run)
    if published_in_bucket(run, args.run):
        print(f"ECMWF surface weather {run} is already published; nothing to download.", flush=True)
        return UNCHANGED_EXIT
    age = (datetime.now(timezone.utc) - run_time).total_seconds() / 3600
    if not -1 <= age <= MAX_AGE_HOURS:
        raise ValueError(f"Refusing a stale/future ECMWF run (maximum age {MAX_AGE_HOURS} hours)")
    print(f"Fetching ECMWF surface weather {run} from {args.source}: {len(hours)} steps through "
          f"+{args.hours}h", flush=True)
    cache = ROOT / ".cache" / MODEL / run
    cache.mkdir(parents=True, exist_ok=True)
    # The first step's crop, reused: working it out reads the whole globe's coordinates.
    known = []

    def fetch(hour):
        layout = known[0] if known else None
        path = cache / f"{hour:03d}.grib2"
        # Revalidate cached data; a truncated cache entry must never publish.
        if path.exists():
            try:
                return hour, decode(path, run, hour, layout)
            except Exception:
                print(f"Re-fetching invalid cached step +{hour:03d}h", flush=True)
        temporary = path.with_suffix(".download")
        client(args.source).retrieve(date=run[:8], time=int(run[-2:]), step=hour, stream="oper",
                                     type="fc", param=PARAMS, target=str(temporary))
        decoded = decode(temporary, run, hour, layout)
        os.replace(temporary, path)
        print(f"  Validated +{hour:03d}h ({path.stat().st_size} bytes)", flush=True)
        return hour, decoded

    timing.start("download", workers=3)
    decoded = dict([fetch(hours[0])])
    known.append(decoded[hours[0]][1])
    with ThreadPoolExecutor(max_workers=3) as pool:
        decoded.update(pool.map(fetch, hours[1:]))
    timing.start("decode")
    spots = load_spots()
    print(f"Sampling {len(spots)} spots from {spots_file()}", flush=True)
    output = ROOT / "public" / "weather"
    prefix = f"{MODEL}-{run}-{args.hours}h-v1"
    signature = known[0][0]
    # The shared crop names one unit for a wind grid; a weather grid has many.
    grid = {key: value for key, value in known[0][2].items() if key != "units"}
    series = {spot["id"]: [] for spot in spots}
    around = {spot["id"]: rain_chance.neighbourhood(grid, spot["lon"], spot["lat"]) for spot in spots}
    previous_tp, previous_hour, frames = None, None, []
    for hour in hours:
        fields, layout = decoded[hour]
        if layout[0] != signature:
            raise ValueError("ECMWF grid changed within the run")
        fields = {**fields, "precip": None if previous_tp is None
                  else derive_precip(fields["tp"], previous_tp)}
        previous_tp = fields["tp"]
        interval = None if previous_hour is None else [previous_hour, hour]
        previous_hour = hour
        valid = (run_time + timedelta(hours=hour)).isoformat().replace("+00:00", "Z")
        name = frame_name(prefix, hour, "json")
        write_json(output / name, frame_payload(run, hour, valid, grid, interval, fields))
        frames.append({"hour": hour, "validTime": valid, "url": f"weather/{name}",
                       "precipIntervalHours": interval})
        precip = None if fields["precip"] is None else np.asarray(fields["precip"], dtype=float)
        for spot in spots:
            sampled = {name: None if name == "pop" or fields[name] is None else sample_variable(
                grid, fields[name], spot["lon"], spot["lat"], name) for name in VARIABLES}
            sampled["pop"] = rain_chance.chance(precip, around[spot["id"]])
            series[spot["id"]].append({"hour": hour, "validTime": valid,
                                       "precipIntervalHours": interval, "values": sampled})
    # Only this final operation advances the published snapshot.
    write_run(output, f"{MODEL}.json", manifest_for(run, run_time, hours, grid, frames, series),
              prefix, spots)
    print(f"Published {len(hours)} ECMWF weather steps and rain and cloud frames for "
          f"{len(spots)} spots to {output / (MODEL + '.json')}", flush=True)


if __name__ == "__main__":
    try:
        # A run that is already published exits UNCHANGED_EXIT, which the worker
        # reads as "nothing new", not as a failure and not as a bundle to validate.
        sys.exit(main() or 0)
    except Exception as error:
        print(f"ECMWF weather refresh failed: {error}. Last published snapshot preserved.",
              file=sys.stderr)
        sys.exit(1)
    finally:
        timing.finish()
