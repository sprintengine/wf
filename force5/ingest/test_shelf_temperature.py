"""Shelf sea temperature adapter tests, against a made-up store; no network access."""
from datetime import datetime, timedelta, timezone
import json
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import numpy as np

import fetch_shelf_temperature as shelf
from fetch_ibi_wave import Arco
from publish_s3 import validate_bundle
from registry import MODELS, PUBLISHED_RUN_ENV, UNCHANGED_EXIT
from runfixtures import read_whole

RUN = datetime(2026, 12, 30, tzinfo=timezone.utc)
NOW = datetime(2026, 12, 30, 9, 20, tzinfo=timezone.utc)
SPOTS = [{"id": "beach", "name": "Beach", "lat": 50.0, "lon": -4.0},
         {"id": "lake", "name": "Lake", "lat": 50.5, "lon": -3.0}]
LATITUDES, LONGITUDES = 49.9 + 0.0135 * np.arange(60), -4.1 + 0.03 * np.arange(50)


class Store(Arco):
    """An uncompressed store held in memory, read by the adapter's own chunk reader."""

    def __init__(self, arrays):
        self.arrays, self.reads = arrays, []

    def array(self, name):
        values, chunks, attributes = self.arrays[name]
        return {"shape": list(values.shape), "chunks": list(chunks), "fill_value": None}, attributes

    def chunk(self, name, index):
        self.reads.append((name, index))
        values, chunks, _ = self.arrays[name]
        out = np.full(chunks, np.nan)
        part = values[tuple(slice(i * c, (i + 1) * c) for i, c in zip(index, chunks))]
        out[tuple(slice(0, n) for n in part.shape)] = part
        return out


def coordinates():
    return {"latitude": (LATITUDES, (60,), {}), "longitude": (LONGITUDES, (50,), {})}


def day_files(base, modified="2026-12-30T08:32:00+00:00"):
    return [{"name": f"metoffice_foam1_amm15_NWS_SST_b{base:%Y%m%d}_hi{base + timedelta(days=d):%Y%m%d}.nc",
             "modified": modified} for d in range(-1, 7)]


class Marine:
    def __init__(self, files=None, updated="2026-12-30T08:52:00.000Z", hours=400, updating=None):
        self.files = day_files(RUN) if files is None else files
        self.states = [{"version": "202511", "updated": updated, "updating": updating,
                        "series": "series", "static": "static", "native": "native"}]
        # Land north of 50.2: the lake's nearest sea is more than 8 km off. The
        # beach's own cell is land too, so it reads the one beside it.
        self.sea = np.tile((LATITUDES < 50.2)[:, None], (1, 50)).astype(float)
        self.sea[self.cell()] = 0
        start = RUN - timedelta(days=3)
        times = start.timestamp() + 3600.0 * np.arange(hours)
        # 8 °C rising by 0.01 an hour from the run's first.
        values = 8 + 0.01 * (np.arange(hours) - 72)[:, None, None] * np.ones((1, 60, 50))
        values[:, self.sea == 0] = np.nan
        mask = np.stack([np.zeros((60, 50)), self.sea])
        self.stores = {
            "static": Store({**coordinates(), "elevation": (np.array([-5000.0, 0.0]), (2,), {}),
                             "mask": (mask, (1, 60, 50), {})}),
            "series": Store({**coordinates(), "thetao": (values, (100, 16, 16), {}),
                             "time": (times, (hours,), {"units": "seconds since 1970-01-01"})})}

    @staticmethod
    def cell():
        return (int(np.argmin(np.abs(LATITUDES - 50.0))), int(np.argmin(np.abs(LONGITUDES + 4.0))))

    def describe(self, now):
        return self.states.pop(0) if len(self.states) > 1 else self.states[0]

    def listing(self, state, months):
        self.months = months
        return self.files

    def store(self, url):
        return self.stores[url]


class ShelfTemperatureTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.public = Path(folder.name) / "public"
        for patcher in (patch.object(shelf, "ROOT", Path(folder.name)),
                        patch.dict(os.environ)):
            patcher.start()
            self.addCleanup(patcher.stop)
        os.environ.pop(PUBLISHED_RUN_ENV, None)
        spots = Path(folder.name) / "spots.json"
        spots.write_text(json.dumps(SPOTS))
        os.environ["FORCE5_SPOTS_FILE"] = str(spots)

    def run_adapter(self, marine, now=NOW):
        return shelf.main([], marine, now)

    def test_a_run_is_published_and_passes_the_bucket_contract(self):
        marine = Marine()
        self.run_adapter(marine)
        path = self.public / MODELS["shelf-temperature"]["manifest"]
        validate_bundle(self.public, "shelf-temperature", now=NOW)
        manifest = read_whole(path)
        self.assertEqual(manifest["run"], "2026123000")
        beach = manifest["spotSeries"]["beach"]
        self.assertEqual([step["hour"] for step in beach], list(range(0, 169, 3)))
        self.assertEqual(beach[0]["values"], {"sst": 8.0})
        self.assertEqual(beach[-1]["values"], {"sst": 9.7})
        self.assertIn("10.48670/moi-00054", manifest["attribution"])
        self.assertIn("E.U. Copernicus Marine Service Information", manifest["attribution"])
        self.assertEqual(marine.months, ["2026/12", "2027/01"])

    def test_the_nearest_sea_cell_is_read_and_a_lake_is_null_with_a_reason(self):
        self.run_adapter(Marine())
        manifest = read_whole(self.public / "marine" / "shelf-temperature.json")
        beach, lake = (manifest["spotCoverage"][spot] for spot in ("beach", "lake"))
        self.assertTrue(beach["resolved"])
        self.assertTrue(0 < beach["nearestOffsetKm"] < 3)
        self.assertFalse(lake["resolved"])
        self.assertIn("no sea within 8 km", lake["note"])
        self.assertEqual({step["values"]["sst"] for step in manifest["spotSeries"]["lake"]}, {None})

    def test_only_the_tiles_holding_a_place_are_read(self):
        marine = Marine()
        self.run_adapter(marine)
        tiles = {index[1:] for name, index in marine.stores["series"].reads if name == "thetao"}
        self.assertEqual(len(tiles), 1)

    def test_a_half_listed_run_gives_way_to_the_whole_one_before(self):
        before = RUN - timedelta(days=1)
        whole = day_files(before)
        # Today's base has written only its last day, a new one.
        run, files = shelf.newest_run(whole + day_files(RUN)[-1:])
        self.assertEqual((run, len(files)), (before, 8))
        # Half its days overwritten, neither run is whole.
        with self.assertRaisesRegex(ValueError, "No whole run"):
            shelf.newest_run(whole + day_files(RUN)[:4])

    def test_a_store_behind_its_files_or_mid_update_is_refused(self):
        for marine, reason in ((Marine(updated="2026-12-30T08:00:00Z"), "before the run's newest"),
                               (Marine(updating="2026-12-30T08:40:00Z"), "being updated"),
                               (Marine(hours=100), "does not hold every hour")):
            with self.subTest(reason), self.assertRaisesRegex(ValueError, reason):
                self.run_adapter(marine)
        self.assertFalse((self.public / "marine" / "shelf-temperature.json").exists())

    def test_a_store_that_changes_during_the_read_is_refused(self):
        marine = Marine()
        marine.states.append({**marine.states[0], "updated": "2026-12-30T09:21:00Z"})
        with self.assertRaisesRegex(ValueError, "changed while it was read"):
            self.run_adapter(marine)

    def test_a_gap_in_a_sea_cell_is_refused(self):
        marine = Marine()
        marine.stores["series"].arrays["thetao"][0][80] = np.nan
        marine.stores["series"].arrays["thetao"][0][81] = np.nan
        with self.assertRaisesRegex(ValueError, "no plausible temperature"):
            self.run_adapter(marine)

    def test_an_old_run_is_refused_and_a_published_one_is_unchanged(self):
        with self.assertRaisesRegex(ValueError, "h old"):
            self.run_adapter(Marine(), NOW + timedelta(days=3))
        os.environ[PUBLISHED_RUN_ENV] = "2026123000"
        self.assertEqual(self.run_adapter(Marine()), UNCHANGED_EXIT)


if __name__ == "__main__":
    unittest.main()
