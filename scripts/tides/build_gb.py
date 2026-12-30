"""Harmonic constants for Britain's tide stations, by Northern Ireland's method.

build_ni.py's two kinds of station, over Britain:

- **Every tide gauge of the UK National Tide Gauge Network** in England, Wales,
  Scotland and the islands, from a month of the Environment Agency's open
  15-minute levels, with EOT20's ratios for what a month cannot separate.
- **EOT20 alone** at a point of open water for the coast between them: the
  satellite run's model points (scripts/satellite/stations_gb.json), without
  its lagged ones, and one off any sea spot (data/locations/
  gb-riding-places.json) more than SPOT_KM from all of those.

    PY=.venv/bin/python   # numpy, requests, shapely; pyTMD for eot20
    $PY scripts/tides/build_gb.py --data /tmp/wf-gb-tides fetch
    $PY scripts/tides/build_gb.py --data /tmp/wf-gb-tides eot20 --eot20 /path/to/eot20
    $PY scripts/tides/build_gb.py --data /tmp/wf-gb-tides constants   # force5/ingest/tide_stations_gb.json
    $PY scripts/tides/build_gb.py --data /tmp/wf-gb-tides validate    # scripts/tides/validation-gb.json

Nothing reads the output yet: the tide ingest predicts Ireland's stations only.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import json
import math
import os

import numpy as np

import build_ni as ni

OUT = os.path.join(ni.REPO, "force5", "ingest", "tide_stations_gb.json")
VALIDATION = os.path.join(ni.HERE, "validation-gb.json")
SPOTS = os.path.join(ni.REPO, "data", "locations", "gb-riding-places.json")
SATELLITE = os.path.join(ni.REPO, "scripts", "satellite", "stations_gb.json")
STATIONS_URL = "https://environment.data.gov.uk/flood-monitoring/id/stations?type=TideGauge&_limit=500"
# In Northern Ireland and so in tide_stations_ni.json already.
NOT_BRITAIN = {"Portrush", "Bangor"}
SPOT_KM = 25
MIN_READINGS = 1500  # about 16 days of 15-minute levels
TEST_DAYS = 8  # held back from the fit, to test a gauge's constants on


def km(a, b):
    return 111.2 * math.hypot((a[0] - b[0]) * math.cos(math.radians((a[1] + b[1]) / 2)), a[1] - b[1])


def slug(text):
    return "".join(c if c.isalnum() else "_" for c in text)


def fetch(data):
    """The gauges, their measures and a month of readings of each."""
    items = json.loads(ni.get(STATIONS_URL))["items"]
    gauges = {}
    for item in items:
        if item["label"] in NOT_BRITAIN:
            continue
        measures = item["measures"] if isinstance(item["measures"], list) else [item["measures"]]
        for measure in measures:
            identifier = measure["@id"].rsplit("/", 1)[1]
            which = ("aod" if identifier.endswith("-mAOD") else
                     "local" if identifier.endswith("-15_min-m") else None)
            if which:
                gauge = gauges.setdefault(slug(item["label"]), {"name": item["label"]})
                gauge.update({which: identifier, "lat": item["lat"], "lon": item["long"]})
    gauges = {key: g for key, g in gauges.items() if "aod" in g and "local" in g}
    ni.save(os.path.join(data, "work", "gauges.json"), json.dumps(gauges, indent=1))
    now = datetime.now(timezone.utc)
    since = (now - timedelta(days=31)).strftime("%Y-%m-%dT00:00:00Z")

    def month(measure):
        doc = json.loads(ni.get(f"{ni.EA}/{measure}/readings?since={since}&_sorted&_limit=10000"))
        readings = [i for i in doc["items"] if isinstance(i.get("value"), (int, float))]
        ni.save(os.path.join(data, "downloads", "ea", f"{measure}-{now:%Y%m%d}.json"),
                json.dumps({"licence": doc["meta"].get("licence"), "items": readings}))
        return measure, len(readings)

    with ThreadPoolExecutor(4) as pool:
        for measure, count in pool.map(month, [g[w] for g in gauges.values() for w in ("local", "aod")]):
            print(f"  {measure}: {count} readings", flush=True)


def stations(data):
    """The gauges, then a model point wherever no station is near enough."""
    gauges = json.load(open(os.path.join(data, "work", "gauges.json")))
    ni.GAUGES = {key: {"local": g["local"], "aod": g["aod"]} for key, g in gauges.items()}
    out = {key: {"name": g["name"], "lat": g["lat"], "lon": g["lon"], "model": [g["lon"], g["lat"]],
                 "gauge": key} for key, g in gauges.items()}
    # A gauge that has been silent for the month is a model point like any other.
    for key in list(ni.GAUGES):
        if min(len(ni.ea_series(data, key, which)[0]) for which in ("local", "aod")) < MIN_READINGS:
            del ni.GAUGES[key], out[key]["gauge"]
            out[f"{key}_MODELLED"] = out.pop(key)
    spots = [s for s in json.load(open(SPOTS))["records"] if s["waterType"] in ("sea", "estuary")]

    def add(lon, lat):
        near = min(spots, key=lambda s: km((s["lon"], s["lat"]), (lon, lat)))
        name = f"Off {near['name']}" if km((near["lon"], near["lat"]), (lon, lat)) < SPOT_KM else f"{lat:.2f} N {abs(lon):.2f} {'W' if lon < 0 else 'E'}"
        key = f"{slug(name[4:] if name.startswith('Off ') else name)}_MODELLED"
        while key in out:
            key = key.replace("_MODELLED", "_2_MODELLED")
        out[key] = {"name": name, "lat": lat, "lon": lon, "model": [lon, lat]}

    for s in json.load(open(SATELLITE))["stations"].values():
        lon, lat = s["model"]
        # The satellite run's lagged copies share their parent's point.
        if "modelled" in s["name"] and "min" not in s["name"] and all(
                km((lon, lat), (o["lon"], o["lat"])) > 10 for o in out.values()):
            add(lon, lat)
    for s in spots:
        if all(km((s["lon"], s["lat"]), (o["lon"], o["lat"])) > SPOT_KM for o in out.values()):
            add(s["lon"], s["lat"])
    ni.STATIONS, ni.TESTS = out, {}
    return out


def constants(data):
    ni.OUT = OUT
    doc = ni.build_constants(data)
    for entry in doc["stations"].values():
        if entry["kind"] == "model":
            lon, lat = entry["model"]
            entry["method"] = entry["method"].replace(
                f"{abs(lon):.3f} W", f"{abs(lon):.3f} {'W' if lon < 0 else 'E'}")
    doc["about"] = ("Tide stations for Britain (scripts/tides/build_gb.py), not predicted or shown yet. Harmonic "
                    "constants (amplitude metres, Greenwich phase lag degrees); the gauges' from a month of the "
                    "Environment Agency's open levels, the rest from EOT20. Validation: "
                    "scripts/tides/validation-gb.json.")
    doc["sources"].pop("Sentinel-2")
    doc["sources"]["Environment Agency"]["what"] = "Gauge levels, 15-minute, chart datum and mAOD"
    with open(OUT, "w") as fh:
        json.dump(doc, fh, indent=1)
        fh.write("\n")


def validate(data):
    """Each gauge's month against EOT20 alone, and against constants fitted
    without its last TEST_DAYS days: what a rider gets between the gauges and at one."""
    ref = json.load(open(os.path.join(data, "work", "eot20.json")))
    results = {}
    for key in ni.GAUGES:
        t, v = ni.ea_series(data, key, "local")
        entry = {"constituents": ref[key]["constituents"], "z0": 0.0}
        result = {"eot20Only": ni.against_series(ni.predictor(entry), t, v, 900, "observed month, 15-minute")}
        early = t < t[-1] - TEST_DAYS * 86400
        if early.sum() > MIN_READINGS:
            fitted, z0, _, _ = ni.month_analysis(t[early], v[early], ref[key])
            entry = {"constituents": ni.tidy(fitted), "z0": z0}
            result["gaugeHeldBack"] = ni.against_series(
                ni.predictor(entry), t[~early], v[~early], 900, f"last {TEST_DAYS} days, not in the fit")
        results[key] = result
        print(f"{key:22}", *(f"{name}: height {r['heightRmsMetres']:.2f} m, high {(r['highTimeMinutes'] or {}).get('mean')}"
                             f" +/- {(r['highTimeMinutes'] or {}).get('rms')} min;" for name, r in result.items()), flush=True)
    with open(VALIDATION, "w") as fh:
        json.dump({"generatedAt": datetime.now(timezone.utc).isoformat()[:19] + "Z", "gauges": results}, fh, indent=1)
        fh.write("\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--data", required=True)
    parser.add_argument("command", choices=["fetch", "eot20", "constants", "validate"])
    parser.add_argument("--eot20")
    args = parser.parse_args()
    if args.command == "fetch":
        return fetch(args.data)
    found = stations(args.data)
    print(f"{len(ni.GAUGES)} gauges, {len(found) - len(ni.GAUGES)} model points")
    if args.command == "eot20":
        ni.eot20(args.data, args.eot20)
    elif args.command == "constants":
        constants(args.data)
    else:
        validate(args.data)


if __name__ == "__main__":
    main()
