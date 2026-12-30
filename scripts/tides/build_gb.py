"""Harmonic constants for Britain's tide stations.

Three kinds of station, over Britain, all from open data:

- **Tide gauges**: the UK National Tide Gauge Network in England, Wales,
  Scotland and the islands, and the Environment Agency's own gauges on open
  water (LOCAL), from a year of the Agency's open 15-minute levels. A year
  separates every constituent a month cannot, and the shallow-water ones that
  bend the tide in the Bristol Channel and make it stand from Weymouth to the
  Solent.
- **The shelf model, corrected**, between Weymouth and the Solent
  (SHELF_POINTS), where the tide changes within a few kilometres and EOT20's
  cells are 14 km across: the Met Office's 1.5 km model of the North-West Shelf
  (Copernicus Marine), its constants multiplied by what the gauges on either
  side say it gets wrong.
- **EOT20 alone** at a point of open water for the coast between them: the
  satellite run's model points (scripts/satellite/stations_gb.json), without
  its lagged ones, and one off any sea spot (data/locations/
  gb-riding-places.json) more than SPOT_KM from all of those.

    PY=.venv/bin/python   # numpy, requests, numcodecs, shapely; pyTMD for eot20
    $PY scripts/tides/build_gb.py --data /tmp/wf-gb-tides fetch     # the gauges and their last month
    $PY scripts/tides/build_gb.py --data /tmp/wf-gb-tides archive   # their year: an hour or more
    $PY scripts/tides/build_gb.py --data /tmp/wf-gb-tides shelf     # the shelf model's sea level
    $PY scripts/tides/build_gb.py --data /tmp/wf-gb-tides eot20 --eot20 /path/to/eot20
    $PY scripts/tides/build_gb.py --data /tmp/wf-gb-tides constants # force5/ingest/tide_stations_gb.json
    $PY scripts/tides/build_gb.py --data /tmp/wf-gb-tides validate  # scripts/tides/validation-gb.json

Nothing reads the output yet: the tide ingest predicts Ireland's stations only.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import functools
import glob
import gzip
import json
import math
import os
import time

import numpy as np

import build_ni as ni
from build_ni import harmonics

OUT = os.path.join(ni.REPO, "force5", "ingest", "tide_stations_gb.json")
VALIDATION = os.path.join(ni.HERE, "validation-gb.json")
SPOTS = os.path.join(ni.REPO, "data", "locations", "gb-riding-places.json")
SATELLITE = os.path.join(ni.REPO, "scripts", "satellite", "stations_gb.json")
STATIONS_URL = "https://environment.data.gov.uk/flood-monitoring/id/stations?type=TideGauge&_limit=500"
# In Northern Ireland and so in tide_stations_ni.json already.
NOT_BRITAIN = {"Portrush", "Bangor"}
SPOT_KM = 25
ARCHIVE_URL = "https://environment.data.gov.uk/flood-monitoring/archive"
ARCHIVE_DAYS, ARCHIVE_EVERY, ARCHIVE_REST = 370, 3, 10
# The Environment Agency's own gauges on open water or a wide harbour mouth. Left
# out: the ones whose low water is cut off by a bar or a sluice (Padstow, West
# Bay, Teignmouth), up a river, or inside a harbour that damps the tide
# (Christchurch, Wareham).
LOCAL = {
    "St_Ives": ("St Ives", 50.215231, -5.476421, "48160-level-tidal_level-i-15_min-mAOD"),
    "Fowey": ("Fowey", 50.336116, -4.633573, "48184-level-tidal_level-i-15_min-mAOD"),
    "Dartmouth": ("Dartmouth", 50.35115, -3.577216, "46154-level-tidal_level-i-15_min-mAOD"),
    "Torquay": ("Torquay", 50.458178, -3.525069, "TORQ-level-tidal_level-i-15_min-mAOD"),
    "Exmouth": ("Exmouth", 50.616779, -3.424247, "45127-level-tidal_level-i-15_min-mAOD"),
    "Portland": ("Portland", 50.569876, -2.441027, "44106-level-tidal_level-i-15_min-mAOD"),
    "Lymington": ("Lymington", 50.763572, -1.53771, "E14521-level-tidal_level-i-15_min-mAOD"),
    "Yarmouth": ("Yarmouth", 50.705265, -1.503022, "E14980-level-tidal_level-i-15_min-mAOD"),
    "Cowes": ("Cowes", 50.763267, -1.296672, "E15040-level-tidal_level-i-15_min-mAOD"),
    "Bembridge": ("Bembridge", 50.693632, -1.107996, "E14993-level-tidal_level-i-15_min-mAOD"),
    "Shoreham": ("Shoreham", 50.828848, -0.24883, "E8980-level-tidal_level-i-15_min-mAOD"),
    "Southend": ("Southend", 51.514457, 0.723335, "0019-level-tidal_level-i-15_min-mAOD"),
    "Clacton": ("Clacton Pier", 51.784824, 1.156997, "E24861-level-tidal_level-i-15_min-mAOD"),
    "Orford_Ness": ("Orford Ness", 52.08954, 1.540693, "E24826-level-tidal_level-i-15_min-mAOD"),
    "Southwold": ("Southwold", 52.315823, 1.670054, "E42196-level-tidal_level-i-15_min-mAOD"),
    "Great_Yarmouth": ("Great Yarmouth", 52.571947, 1.738433, "E41137-level-tidal_level-i-15_min-mAOD"),
    "Spurn_Point": ("Spurn Point", 53.577909, 0.107029, "L3370-level-tidal_level-i-15_min-mAOD"),
    "Tees_Dock": ("Tees Dock", 54.603816, -1.16076, "L3901-level-tidal_level-i-15_min-mAOD"),
    "Blyth": ("Blyth", 55.12861, -1.494986, "022999-level-tidal_level-i-15_min-mAOD"),
    "Berwick": ("Berwick", 55.767093, -2.005082, "021999-level-tidal_level-i-15_min-mAOD"),
}
# A year's analysis solves everything but the pair a year cannot part (L2B, a
# cycle in 4.4 years from L2) and the long-period tides, which one year's
# weather would fill.
MIN_YEAR_DAYS = 330
YEAR = [name for name in harmonics.CONSTITUENTS if name not in ("L2B", "MSF", *ni.FIXED)]
ODD_SPREAD, MIN_ODD_SPREAD, ODD_LEVEL = 2.5, 0.25, 1.2  # times the usual, metres, metres
STORM_GAUGES = 4
MAX_SURGE = 1.5  # metres: a reading further off the fit than this is a spike
MIN_YEAR_READINGS = 5000  # about 52 whole days, spread over the year
BLOCK_DAYS, HELD_BLOCK = 14, 4  # validation: every fourth fortnight held back
# The shelf model: hourly sea level over two years and more, at one cell a place.
SHELF_PRODUCT = "NWSHELF_ANALYSISFORECAST_PHY_004_013"
SHELF_DATASET = "cmems_mod_nws_phy-ssh_anfc_1.5km-2D_PT1H-i_202511"
SHELF_STATIC = "cmems_mod_nws_phy_anfc_1.5km_static_202511--ext--bathy"
SHELF_STAC = f"https://stac.marine.copernicus.eu/metadata/{SHELF_PRODUCT}"
SHELF_DOI = "https://doi.org/10.48670/moi-00054"
SHELF_CREDIT = f"E.U. Copernicus Marine Service Information; {SHELF_DOI}"
SHELF_KM = 8
# Places between the gauges from Portland to the Solent, and the gauges whose
# observed tide over the model's says what the model gets wrong there. The gauges
# inside the Solent say nothing of the open coast west of it: corrected by
# Yarmouth, the model at Bournemouth gets worse.
SHELF_POINTS = {
    "Kimmeridge": ("Kimmeridge Bay", 50.605, -2.135, ("Weymouth", "Bournemouth")),
    "Swanage": ("Swanage", 50.612, -1.945, ("Weymouth", "Bournemouth")),
    "Mudeford": ("Mudeford", 50.722, -1.745, ("Bournemouth",)),
    "Compton_Bay": ("Compton Bay", 50.655, -1.475, ("Bournemouth", "Bembridge")),
}
# The same correction at a gauge, from its neighbours and without its own readings.
SHELF_TESTS = {
    "Weymouth": ("Portland", "Bournemouth"), "Bournemouth": ("Weymouth",),
    "Bembridge": ("Bournemouth", "Portsmouth"),
}
MIN_RATIO_AMPLITUDE = 0.01  # metres: below it a ratio of two amplitudes is noise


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


def fetch_archive(data):
    """A year of every tidal gauge in England and Wales and the national ones
    beyond, from the Environment Agency's daily files of all its readings: only
    their tidal rows are kept. The API itself holds a month. One day in
    ARCHIVE_EVERY is read, one file at a time with a rest after each: a file is
    60 MB, the server turns away anyone faster, and a year of every third day
    still separates every constituent (harmonics.YEAR)."""
    import requests
    folder = os.path.join(data, "downloads", "archive")
    os.makedirs(folder, exist_ok=True)
    today = datetime.now(timezone.utc).date()
    for ago in range(1, ARCHIVE_DAYS, ARCHIVE_EVERY):
        day = today - timedelta(days=ago)
        path = os.path.join(folder, f"{day}.csv.gz")
        if os.path.exists(path):
            continue
        for wait in (60, 120, 300, None):
            with requests.get(f"{ARCHIVE_URL}/readings-{day}.csv", stream=True, timeout=(20, 120),
                              headers={"User-Agent": ni.UA}) as response:
                if response.status_code == 429 and wait:
                    print(f"  asked to slow down: waiting {wait} s", flush=True)
                    time.sleep(wait)
                    continue
                if response.status_code == 404:
                    break
                response.raise_for_status()
                rows = [line for line in response.iter_lines(1 << 20) if b"tidal_level" in line]
                with gzip.open(path + ".part", "wb") as fh:
                    fh.write(b"\n".join(rows))
                os.replace(path + ".part", path)
                print(f"  {day}: {len(rows)} tidal readings", flush=True)
                break
        time.sleep(ARCHIVE_REST)


def year_series(data, measure):
    """One measure's readings from the archive and the last month: (times, mAOD)."""
    readings = {}
    for path in sorted(glob.glob(os.path.join(data, "downloads", "archive", "*.csv.gz"))):
        for at, value in archive_day(path).get(measure, ()):
            readings[at] = value
    for path in glob.glob(os.path.join(data, "downloads", "ea", f"{measure}-*.json")):
        for item in json.load(open(path))["items"]:
            readings[ni.epoch(item["dateTime"])] = float(item["value"])
    t = np.array(sorted(readings))
    v = np.array([readings[at] for at in t])
    # A stuck gauge repeats one value; two hours of it is no stand of the tide.
    stuck, start = np.zeros(len(v), bool), 0
    for i in range(1, len(v) + 1):
        if i == len(v) or v[i] != v[start]:
            if i - start >= 8:
                stuck[start:i] = True
            start = i
    return t[~stuck], v[~stuck]


@functools.lru_cache(maxsize=None)
def archive_day(path):
    wanted = {gauge["aod"] for gauge in ni.GAUGES.values()}
    out = {}
    with gzip.open(path, "rt") as fh:
        for line in fh:
            at, measure, value = line.rstrip("\n").split(",")[:3]
            measure = measure.rsplit("/", 1)[-1]
            if measure in wanted:
                try:
                    out.setdefault(measure, []).append((ni.epoch(at), float(value)))
                except ValueError:
                    pass  # A reading the gauge sent twice comes as "1.23|1.24".
    return out


def odd_days(t, v, reference):
    """The days (since 1970) on which a gauge's departure from EOT20's tide varies
    far more than on its usual day, or sits far off."""
    ref = {k: tuple(x) for k, x in reference["constituents"].items()}
    departure = v - harmonics.predict(ref, 0.0, t)
    departure -= np.median(departure)
    days, which = np.unique(t // 86400, return_inverse=True)
    spread = np.array([np.std(departure[which == i]) for i in range(len(days))])
    level = np.array([abs(np.median(departure[which == i])) for i in range(len(days))])
    return days[(spread > max(ODD_SPREAD * np.median(spread), MIN_ODD_SPREAD)) | (level > ODD_LEVEL)]


def gauge_years(data, ref):
    """{gauge: (times, mAOD, days dropped)}: each year without the gauge's faulty
    days. A failing gauge drifts or loses its range for days on end (Tobermory and
    Holyhead, January and February 2026), which no spike filter sees. A day odd at
    STORM_GAUGES of them or more was a storm, and stays."""
    series = {key: year_series(data, ALL[key]["aod"]) for key in ni.GAUGES}
    odd = {key: odd_days(t, v, ref[key]) for key, (t, v) in series.items()}
    days, count = np.unique(np.concatenate(list(odd.values())), return_counts=True)
    storms = days[count >= STORM_GAUGES]
    out = {}
    for key, (t, v) in series.items():
        faulty = np.setdiff1d(odd[key], storms)
        good = ~np.isin(t // 86400, faulty)
        out[key] = t[good], v[good], len(faulty)
    return out


def year_analysis(t, v, reference):
    """A year's harmonic constants: L2B by EOT20's ratio to M2, the long-period
    tides EOT20's own, spikes off the first fit dropped."""
    ref = {k: tuple(x) for k, x in reference["constituents"].items()}
    inferred = {"L2B": ("M2", ref["L2B"][0] / ref["M2"][0], (ref["L2B"][1] - ref["M2"][1]) % 360)} \
        if "L2B" in ref else {}
    fixed = {k: ref[k] for k in ni.FIXED if k in ref}
    keep = np.abs(v - np.median(v)) < 10
    for _ in range(3):
        fitted, z0, _ = harmonics.analyse(t[keep], v[keep], YEAR, inferred, fixed)
        keep = np.abs(v - harmonics.predict(fitted, z0, t)) < MAX_SURGE
    fitted, z0, residual = harmonics.analyse(t[keep], v[keep], YEAR, inferred, fixed)
    return fitted, z0, residual, keep


def shelf_places():
    """{key: (lat, lon)} of every place the shelf model is read at."""
    gauges = {g for *_, near in SHELF_POINTS.values() for g in near}
    gauges |= set(SHELF_TESTS) | {g for near in SHELF_TESTS.values() for g in near}
    out = {key: (lat, lon) for key, (_, lat, lon, _) in SHELF_POINTS.items()}
    out.update({f"gauge {key}": (ALL[key]["lat"], ALL[key]["lon"]) for key in sorted(gauges)})
    return out


def fetch_shelf(data):
    """The shelf model's hourly sea level at the nearest sea cell to each place."""
    import requests
    from fetch_ibi_wave import Arco, axis, hours_since
    from fetch_shelf_temperature import choose_cell, surface_mask
    session = requests.Session()

    def store(dataset, asset):
        doc = json.loads(ni.get(f"{SHELF_STAC}/{dataset}/dataset.stac.json"))
        return Arco(doc["assets"][asset]["href"], session)

    level, static = store(SHELF_DATASET, "geoChunked"), store(SHELF_STATIC, "static")
    latitudes, longitudes = axis(level, "latitude"), axis(level, "longitude")
    sea = surface_mask(static)
    seconds, epoch = hours_since(level.array("time")[1]["units"])
    t = axis(level, "time") * seconds + epoch.timestamp()
    os.makedirs(os.path.join(data, "downloads", "shelf"), exist_ok=True)
    for key, (lat, lon) in shelf_places().items():
        path = os.path.join(data, "downloads", "shelf", f"{slug(key)}.npz")
        if os.path.exists(path):
            continue
        row, column, away = choose_cell({"lat": lat, "lon": lon}, latitudes, longitudes, sea)
        z = level.read(["zos"], [(0, len(t)), (row, row + 1), (column, column + 1)])["zos"][:, 0, 0]
        np.savez(path, t=t, z=z, cell=[latitudes[row], longitudes[column], away])
        print(f"  {key}: {np.isfinite(z).sum()} hours, {away:.1f} km away", flush=True)


@functools.lru_cache(maxsize=None)
def shelf_constants(data, key):
    """The shelf model's own constants at a place: ({name: complex}, its cell, hours)."""
    held = np.load(os.path.join(data, "downloads", "shelf", f"{slug(key)}.npz"))
    good = np.isfinite(held["z"])
    fitted, _, _ = harmonics.analyse(held["t"][good], held["z"][good], YEAR)
    return as_complex(fitted), [round(float(x), 3) for x in held["cell"]], int(good.sum())


def as_complex(constants):
    return {k: a * np.exp(1j * math.radians(g)) for k, (a, g) in constants.items()}


def shelf_corrected(data, key, lat, lon, observed):
    """The model's constants at a place, each times the gauges' observed over
    modelled there, nearer gauges counting for more; `observed` is {gauge:
    constants}. A constituent too small to divide by is the gauges' own, averaged."""
    here, cell, hours = shelf_constants(data, key)
    weight = {g: 1 / max(km((lon, lat), (ALL[g]["lon"], ALL[g]["lat"])), 1) for g in observed}
    total = sum(weight.values())
    seen = {g: as_complex(c) for g, c in observed.items()}
    model = {g: shelf_constants(data, f"gauge {g}")[0] for g in observed}
    out = {}
    for name in YEAR:
        if min(abs(m[name]) for m in (here, *model.values())) >= MIN_RATIO_AMPLITUDE:
            value = here[name] * sum(w * seen[g][name] / model[g][name] for g, w in weight.items()) / total
        else:
            value = sum(w * seen[g][name] for g, w in weight.items()) / total
        out[name] = (abs(value), math.degrees(np.angle(value)) % 360)
    return out, cell, hours


def all_gauges(data):
    """Every gauge we know a measure of, whether or not it has a year of readings."""
    gauges = json.load(open(os.path.join(data, "work", "gauges.json")))
    gauges.update({key: {"name": name, "lat": lat, "lon": lon, "aod": measure}
                   for key, (name, lat, lon, measure) in LOCAL.items()})
    return gauges


ALL = {}


def stations(data):
    """The gauges, the shelf points, then a model point wherever none is near enough."""
    ni.GAUGES = dict(ALL)
    out, silent = {}, {}
    for key, g in ALL.items():
        place = {"name": g["name"], "lat": g["lat"], "lon": g["lon"], "model": [g["lon"], g["lat"]]}
        t, _ = year_series(data, g["aod"])
        if len(t) >= MIN_YEAR_READINGS and t[-1] - t[0] >= MIN_YEAR_DAYS * 86400:
            out[key] = {**place, "gauge": key}
        elif key not in LOCAL:  # A national gauge that has been silent is a model point.
            silent[f"{key}_MODELLED"] = place
    ni.GAUGES = {key: ALL[key] for key in out}
    for key, (name, lat, lon, near) in SHELF_POINTS.items():
        if all(g in ni.GAUGES for g in near):
            out[f"{key}_MODELLED"] = {"name": name, "lat": lat, "lon": lon, "model": [lon, lat], "shelf": near}
    out.update(silent)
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


def chart_datum(data, gauge):
    """Chart datum above Ordnance Datum at a national gauge, which reports both; else None."""
    if "local" not in ALL[gauge]:
        return None
    (t, v), (ta, va) = (ni.ea_series(data, gauge, which) for which in ("local", "aod"))
    both = np.intersect1d(t, ta)
    return float(np.median(va[np.isin(ta, both)] - v[np.isin(t, both)])) if len(both) > 100 else None


def constants(data):
    ref = json.load(open(os.path.join(data, "work", "eot20.json")))
    fits, built = {}, {}
    for key, (t, v, dropped) in gauge_years(data, ref).items():
        fits[key] = (t, dropped, *year_analysis(t, v, ref[key]))
    for sid, s in ni.STATIONS.items():
        entry = {"name": s["name"], "lat": s["lat"], "lon": s["lon"]}
        model = ref[sid]
        eot20 = {k: tuple(x) for k, x in model["constituents"].items()}
        if s.get("gauge"):
            t, dropped, fitted, z0_aod, residual, keep = fits[sid]
            url, used = f"{ni.EA}/{ALL[sid]['aod']}", t[keep]
            entry.update({
                "modelled": False, "kind": "gauge",
                "method": (f"Harmonic analysis of the Environment Agency's 15-minute levels at the {s['name']} "
                           f"gauge, {ni.iso(used[0])[:10]} to {ni.iso(used[-1])[:10]} ({len(used)} readings, about "
                           f"one day in {ARCHIVE_EVERY}; {int((~keep).sum())} spikes and {dropped} days of a "
                           f"faulty gauge left out), solving {len(YEAR)} constituents; L2B by EOT20's ratio to M2, "
                           "and SA, SSA, MM and MF EOT20's."),
                "gauge": {"provider": "Environment Agency", "measure": url, "from": ni.iso(used[0]),
                          "to": ni.iso(used[-1]), "readings": int(len(used)),
                          "residualRmsMetres": round(float(np.sqrt(np.mean(residual ** 2))), 3),
                          "meanLevelAboveOrdnanceDatumMetres": round(z0_aod, 3)},
                "attribution": f"Tidal predictions by wingfoil.ie from {ni.EA_CREDIT} and the {ni.EOT20_CREDIT}",
                "licenseUrl": ni.OGL, "sourceUrl": url})
        elif s.get("shelf"):
            fitted, cell, hours = shelf_corrected(data, sid.removesuffix("_MODELLED"), s["lat"], s["lon"],
                                                  {g: fits[g][2] for g in s["shelf"]})
            fitted.update({k: x for k, x in eot20.items() if k not in fitted})
            entry.update({
                "modelled": True, "kind": "model", "model": [cell[1], cell[0]],
                "method": (f"The Met Office's 1.5 km shelf model at {cell[0]:.3f} N {abs(cell[1]):.3f} W ({hours} "
                           "hourly sea levels, harmonic analysis), each constituent times the observed over the "
                           f"modelled one at {', '.join(ALL[g]['name'] for g in s['shelf'])}, the nearer counting "
                           "for more; L2B, SA, SSA, MM and MF EOT20's."),
                "attribution": f"Generated using {SHELF_CREDIT}. Tidal predictions by wingfoil.ie, corrected with "
                               f"{ni.EA_CREDIT} and the {ni.EOT20_CREDIT}",
                "licenseUrl": "https://marine.copernicus.eu/user-corner/service-commitments-and-licence",
                "sourceUrl": SHELF_DOI})
        else:
            fitted, (lon, lat) = eot20, model["model"]
            entry.update({
                "modelled": True, "kind": "model", "model": [lon, lat],
                "method": (f"EOT20 at {lat:.3f} N {abs(lon):.3f} {'W' if lon < 0 else 'E'}: its constants read off a "
                           "two-year pyTMD prediction there (minor constituents inferred) by harmonic analysis "
                           f"(fit {model['fitRms'] * 1000:.1f} mm RMS)."),
                "attribution": f"Tidal predictions by wingfoil.ie from the {ni.EOT20_CREDIT}",
                "licenseUrl": ni.CCBY, "sourceUrl": ni.EOT20_DOI})
        tidied = ni.tidy(fitted)
        z0, hat = ni.datum(tidied)
        entry.update({"z0": round(z0, 4), "hatMetres": round(hat, 3), "constituents": tidied})
        if s.get("gauge"):
            entry["gauge"]["ordnanceDatumAboveLatMetres"] = round(z0 - z0_aod, 3)
            cd = chart_datum(data, sid)
            if cd is not None:
                entry["gauge"]["chartDatumAboveOrdnanceDatumMetres"] = round(cd, 3)
                entry["gauge"]["chartDatumAboveLatMetres"] = round(z0 - z0_aod + cd, 3)
        built[sid] = entry
        print(f"  {sid}: z0 {z0:.3f} HAT {hat:.3f} M2 {tidied['M2']}", flush=True)
    doc = {
        "about": ("Tide stations for Britain (scripts/tides/build_gb.py), not predicted or shown yet. Harmonic "
                  "constants (amplitude metres, Greenwich phase lag degrees): the gauges' from a year of the "
                  "Environment Agency's open levels, the points between Weymouth and the Solent from the Met "
                  "Office's shelf model corrected by the gauges, the rest from EOT20. Validation: "
                  "scripts/tides/validation-gb.json."),
        "datum": (f"LAT: each station's z0 is its mean level above the lowest level its constants predict every 10 "
                  f"minutes over the {ni.NODAL_YEARS} years from {ni.DATUM_FROM.date()} (a full nodal cycle)."),
        "generatedAt": datetime.now(timezone.utc).isoformat()[:19] + "Z",
        "sources": {
            "Environment Agency": {
                "what": "Tide gauge levels, 15-minute, from the daily archive and the API",
                "url": ARCHIVE_URL, "licence": ni.OGL,
                "attribution": "This uses Environment Agency flood and river level data from the real-time data API "
                               "(Beta). Contains public sector information licensed under the Open Government "
                               "Licence v3.0."},
            "Copernicus Marine": {
                "what": f"{SHELF_PRODUCT}, the Met Office's 1.5 km shelf model, hourly sea level", "url": SHELF_DOI,
                "licence": "https://marine.copernicus.eu/user-corner/service-commitments-and-licence",
                "attribution": f"Generated using {SHELF_CREDIT}"},
            "EOT20": {
                "what": "Global ocean tide model, 1/8 degree, 17 constituents (pyTMD infers the minor ones)",
                "url": ni.EOT20_DOI, "licence": ni.CCBY,
                "attribution": "Hart-Davis, M. G., Piccioni, G., Dettmering, D., Schwatke, C., Passaro, M., Seitz, F. "
                               "(2021): EOT20: a global ocean tide model from multi-mission satellite altimetry. "
                               "Earth System Science Data 13, 3869-3884."}},
        "stations": built}
    with open(OUT, "w") as fh:
        json.dump(doc, fh, indent=1)
        fh.write("\n")


def validate(data):
    """At each gauge, on every fourth fortnight of its year, which no fit here saw:
    a fit to the rest of the year, EOT20 alone, and in the shelf model's waters the
    model raw and as its neighbouring gauges correct it."""
    ref = json.load(open(os.path.join(data, "work", "eot20.json")))
    series, fits, results = {}, {}, {}
    for key, (t, v, _) in gauge_years(data, ref).items():
        held = (t // (BLOCK_DAYS * 86400)) % HELD_BLOCK == 0
        series[key] = t[held], v[held]
        fits[key] = year_analysis(t[~held], v[~held], ref[key])
    for key, (t, v) in series.items():
        tried = {"gaugeHeldBack": fits[key][0], "eot20Only": ref[key]["constituents"]}
        if key in SHELF_TESTS and all(g in fits for g in SHELF_TESTS[key]):
            raw = shelf_constants(data, f"gauge {key}")[0]
            tried["shelfRaw"] = {k: (abs(x), math.degrees(np.angle(x)) % 360) for k, x in raw.items()}
            tried["shelfCorrected"] = shelf_corrected(
                data, f"gauge {key}", ALL[key]["lat"], ALL[key]["lon"],
                {g: fits[g][0] for g in SHELF_TESTS[key]})[0]
        results[key] = result = {name: ni.against_series(
            ni.predictor({"constituents": ni.tidy(c), "z0": 0.0}), t, v, 900,
            f"every fourth fortnight, {'' if name == 'eot20Only' else 'not in the fit'}".rstrip(", "))
            for name, c in tried.items()}
        print(f"{key:22}", *(f"{name}: height {r['heightRmsMetres']:.2f} m, high {(r['highTimeMinutes'] or {}).get('mean')}"
                             f" +/- {(r['highTimeMinutes'] or {}).get('rms')} min;" for name, r in result.items()), flush=True)
    with open(VALIDATION, "w") as fh:
        json.dump({"generatedAt": datetime.now(timezone.utc).isoformat()[:19] + "Z", "gauges": results}, fh, indent=1)
        fh.write("\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--data", required=True)
    parser.add_argument("command", choices=["fetch", "archive", "shelf", "eot20", "constants", "validate"])
    parser.add_argument("--eot20")
    args = parser.parse_args()
    if args.command == "fetch":
        return fetch(args.data)
    if args.command == "archive":
        return fetch_archive(args.data)
    ALL.update(all_gauges(args.data))
    ni.MAX_RESIDUAL = MAX_SURGE  # A spike is further off than a Bristol Channel surge.
    if args.command == "shelf":
        return fetch_shelf(args.data)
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
