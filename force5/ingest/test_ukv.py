"""Met Office UKV adapter tests, against a fake bucket; no network.

The files are built here with h5py in the layout the Met Office publishes (checked
against the runs of 30 December 2026): one NetCDF4 file per field per valid time on
the 2 km equal-area grid. Only the grid is smaller.
"""
from datetime import datetime, timedelta, timezone
import io
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import h5py
import numpy as np

import fetch_ukv as ukv
from publish_s3 import validate_bundle
from registry import MODELS, PUBLISHED_RUN_ENV, UNCHANGED_EXIT
from runfixtures import read_whole, use_catalogue

# A corner of the real crop, near the projection's origin, and the native cells round it.
REAL_GRID, REAL_MAP_GRID, REAL_MAP_STRIDE = ukv.GRID, ukv.MAP_GRID, ukv.MAP_STRIDE
GRID = {**ukv.GRID, "west": -3.0, "east": -2.8, "north": 55.0, "south": 54.9,
        "width": 9, "height": 6}
AXIS = np.arange(-60000.0, 60001.0, 2000.0)
SPOTS = [{"id": "gb-a", "name": "A", "lat": 54.95, "lon": -2.9},
         {"id": "gb-b", "name": "B", "lat": 54.93, "lon": -2.85}]
NOW = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
RUN = NOW - timedelta(hours=NOW.hour % 3 + 3)


def netcdf(field, run, hour, values, *, units=None, height=10.0, reference=None,
           period=None, window=None, lon0=-2.5):
    _, variable, standard = ukv.FIELDS[field]
    buffer = io.BytesIO()
    with h5py.File(buffer, "w") as handle:
        handle["projection_x_coordinate"] = AXIS.astype(np.float32)
        handle["projection_y_coordinate"] = AXIS.astype(np.float32)
        handle["height"] = np.float32(height)
        handle["forecast_reference_time"] = np.int64((reference or run).timestamp())
        handle["forecast_period"] = np.int32((hour if period is None else period) * 3600)
        handle["time"] = np.int64((run + timedelta(hours=hour)).timestamp())
        mapping = handle.create_dataset("lambert_azimuthal_equal_area", data=np.int32(0))
        for key, item in {**ukv.PROJECTION, "longitude_of_projection_origin": lon0}.items():
            mapping.attrs[key] = item
        data = np.broadcast_to(np.asarray(values, np.float32), (len(AXIS), len(AXIS)))
        dataset = handle.create_dataset(variable, data=data)
        dataset.attrs["units"] = np.bytes_(units or standard)
        dataset.attrs["grid_mapping"] = np.bytes_("lambert_azimuthal_equal_area")
        if field == "gust":
            dataset.attrs["cell_methods"] = np.bytes_("time: maximum")
            handle["forecast_period_bnds"] = np.array(
                window or [(hour - 1) * 3600, hour * 3600], np.int32)
    return buffer.getvalue()


class FakeBucket:
    def __init__(self):
        self.objects, self.requests = {}, []

    def add_run(self, run, hours, values=None, skip=()):
        values = {"speed": 10.0, "direction": 270.0, "gust": 15.0, **(values or {})}
        for (hour, field), key in ukv.wanted(run, range(hours + 1)).items():
            if (hour, field) not in skip:
                self.objects[key] = netcdf(field, run, hour, values[field])

    def get(self, url):
        self.requests.append(url)
        if "/?list-type=2" not in url:
            return self.objects[url.split(".amazonaws.com/", 1)[1]]
        prefix = url.split("prefix=", 1)[1].split("&", 1)[0]
        keys = sorted(key for key in self.objects if key.startswith(prefix))
        # Two keys a page, so that a reader ignoring the token would miss files.
        start = int(url.split("continuation-token=", 1)[1]) if "continuation-token" in url else 0
        more = start + 2 < len(keys)
        return ('<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">'
                + "".join(f"<Contents><Key>{key}</Key></Contents>" for key in keys[start:start + 2])
                + f"<IsTruncated>{str(more).lower()}</IsTruncated>"
                + (f"<NextContinuationToken>{start + 2}</NextContinuationToken>" if more else "")
                + "</ListBucketResult>").encode()

    @property
    def downloads(self):
        return [url for url in self.requests if "list-type" not in url]


class UkvTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        for patcher in (patch.object(ukv, "GRID", GRID), patch.object(ukv, "MAP_GRID", GRID),
                        patch.object(ukv, "MAP_STRIDE", (1, 1)), patch.object(ukv, "ROOT", self.root),
                        patch.object(ukv, "load_spots", return_value=SPOTS)):
            patcher.start()
            self.addCleanup(patcher.stop)
        use_catalogue(self, SPOTS)
        self.bucket = FakeBucket()

    def run_main(self, *argv):
        with patch.object(ukv, "get", side_effect=self.bucket.get):
            result = ukv.main(["--hours", "3", *argv], now=NOW)
        return result or read_whole(self.root / "public/weather/ukv.json")

    def decode(self, **values):
        fields = {"speed": 10.0, "direction": 270.0, "gust": 15.0, **values}
        return ukv.decode({name: netcdf(name, RUN, 1, value)
                           for name, value in fields.items()}, RUN, 1)[0]

    def test_a_run_publishes_a_bundle_the_publisher_accepts(self):
        self.bucket.add_run(RUN, 3)
        manifest = self.run_main()
        self.assertEqual((manifest["model"], manifest["run"]), ("ukv", RUN.strftime("%Y%m%d%H")))
        self.assertEqual([frame["gustIntervalHours"] for frame in manifest["frames"]],
                         [None, [0, 1], [1, 2], [2, 3]])
        first, second = manifest["spotForecasts"]["gb-a"][:2]
        self.assertIsNone(first["gust"])
        self.assertAlmostEqual(second["u"], 10.0, places=2)
        self.assertAlmostEqual(second["v"], 0.0, places=2)
        self.assertAlmostEqual(second["gust"], 15.0, places=2)
        self.assertIn("CC BY-SA 4.0", manifest["attribution"])
        validate_bundle(self.root / "public", "ukv", MODELS["ukv"]["maxAgeHours"],
                        now=RUN + timedelta(hours=1))

    def test_a_bearing_is_where_the_wind_comes_from(self):
        for bearing, u, v in ((0, 0, -10), (90, -10, 0), (180, 0, 10), (270, 10, 0)):
            frame = self.decode(direction=float(bearing))
            self.assertTrue(np.allclose(frame["u"], u, atol=0.01), bearing)
            self.assertTrue(np.allclose(frame["v"], v, atol=0.01), bearing)

    def test_the_map_keeps_the_points_its_grid_names(self):
        g, m = REAL_GRID, REAL_MAP_GRID
        lon = np.tile(g["west"] + np.arange(g["width"]) * g["dx"], g["height"])
        lat = np.repeat(g["north"] - np.arange(g["height"]) * g["dy"], g["width"])
        with patch.object(ukv, "GRID", g), patch.object(ukv, "MAP_STRIDE", REAL_MAP_STRIDE):
            east, north = ukv.thinned(lon), ukv.thinned(lat)
        self.assertEqual(len(east), m["width"] * m["height"])
        self.assertTrue(np.allclose(east[:m["width"]], np.linspace(m["west"], m["east"], m["width"])))
        self.assertTrue(np.allclose(north[::m["width"]], np.linspace(m["north"], m["south"], m["height"])))
        self.assertAlmostEqual(m["west"] + (m["width"] - 1) * m["dx"], m["east"])
        self.assertAlmostEqual(m["north"] - (m["height"] - 1) * m["dy"], m["south"])

    def test_neighbours_either_side_of_north_stay_northerly(self):
        columns = np.where(np.arange(len(AXIS)) % 2, 350.0, 10.0)
        frame = self.decode(direction=columns)
        self.assertLess(max(frame["v"]), -9.8)
        self.assertLess(np.abs(frame["u"]).max(), 1.8)

    def test_each_cell_reads_its_own_place_on_the_native_grid(self):
        # Speed grows by 1 m/s for each 10 km east of the projection's origin.
        frame = self.decode(speed=20 + AXIS / 10000)
        x, _ = ukv.Proj(proj="laea", lat_0=54.9, lon_0=-2.5, a=6378137.0,
                        b=6356752.314140356)(GRID["west"], GRID["north"])
        self.assertAlmostEqual(frame["u"][0], 20 + x / 10000, places=2)
        self.assertGreater(frame["u"][GRID["width"] - 1], frame["u"][0])

    def test_an_incomplete_run_gives_way_to_the_one_before(self):
        older = RUN - timedelta(hours=3)
        self.bucket.add_run(older, 3)
        self.bucket.add_run(RUN, 3, skip={(3, "gust")})
        self.assertEqual(self.run_main()["run"], older.strftime("%Y%m%d%H"))

    def test_no_complete_run_leaves_the_published_forecast_alone(self):
        with self.assertRaisesRegex(RuntimeError, "has not been changed"):
            self.run_main()
        self.assertFalse((self.root / "public/weather/ukv.json").exists())

    def test_a_published_run_downloads_nothing(self):
        self.bucket.add_run(RUN, 3)
        with patch.dict("os.environ", {PUBLISHED_RUN_ENV: RUN.strftime("%Y%m%d%H")}):
            self.assertEqual(self.run_main(), UNCHANGED_EXIT)
        self.assertEqual(self.bucket.downloads, [])

    def test_only_three_hourly_runs_can_be_asked_for(self):
        for bad in ("2026123001", "20261230", "junk"):
            with self.assertRaises(ValueError):
                ukv.candidates(NOW, bad)

    def test_a_file_that_is_not_what_was_asked_for_is_refused(self):
        cases = {"units": ("speed", {"units": "knots"}, 10.0),
                 "10 m": ("speed", {"height": 50.0}, 10.0),
                 "another run": ("speed", {"reference": RUN - timedelta(hours=3)}, 10.0),
                 "another hour": ("speed", {"period": 2}, 10.0),
                 "hour before": ("gust", {"window": [0, 7200]}, 10.0),
                 "projection": ("speed", {"lon0": 0.0}, 10.0),
                 "implausible": ("speed", {}, np.nan)}
        for words, (field, changes, value) in cases.items():
            with self.subTest(words), self.assertRaisesRegex(ValueError, words):
                ukv.read_field(netcdf(field, RUN, 1, value, **changes), field, RUN, 1)

    def test_a_spot_outside_the_crop_fails_the_run(self):
        self.bucket.add_run(RUN, 3)
        far = [{"id": "gb-far", "name": "Far", "lat": 40.0, "lon": -3.0}]
        with patch.object(ukv, "load_spots", return_value=far), \
                self.assertRaisesRegex(ValueError, "outside"):
            self.run_main()

    def test_the_real_crop_is_whole_cells_on_the_tile_lattice(self):
        grid = REAL_GRID
        self.assertAlmostEqual((grid["west"] + 180) / grid["dx"] % 1, 0)
        self.assertAlmostEqual(grid["west"] + (grid["width"] - 1) * grid["dx"], grid["east"])
        self.assertAlmostEqual(grid["north"] - (grid["height"] - 1) * grid["dy"], grid["south"])


if __name__ == "__main__":
    unittest.main()
