"""ICON-EU's native grid: finding a run, reading its cells and putting them on the lattice.

Offline. The messages are real GRIB2 on an unstructured grid, with the headers DWD's
files carried on 30 December 2026.
"""
from contextlib import redirect_stderr, redirect_stdout
import io
import unittest

import eccodes as ec
import numpy as np

import icon_eu

RUN = "2026123006"
GRID_ID = "832c1507fbc73eb384139890094d2c60"
BBOX = (-10.0, 52.0, -9.0, 53.0)


def cells():
    """Scattered cell centres about as far apart as ICON-EU's, past the crop's edges."""
    lats, lons = np.meshgrid(np.arange(51.4, 53.6, 0.058), np.arange(-10.8, -8.2, 0.096), indexing="ij")
    shift = np.random.default_rng(1).uniform(-0.015, 0.015, (2, lats.size))
    return lats.ravel() + shift[0], lons.ravel() + shift[1]


def grib(values, category, number, grid_id=GRID_ID, **changes):
    handle = ec.codes_grib_new_from_samples("GRIB2")
    try:
        keys = {"centre": "edzw", "localTablesVersion": 1, "dataDate": 20261230, "dataTime": 600,
                "gridDefinitionTemplateNumber": 101, "numberOfDataPoints": len(values),
                "numberOfValues": len(values), "uuidOfHGrid": grid_id, "stepUnits": 1, "bitsPerValue": 24,
                "parameterCategory": category, "parameterNumber": number, **changes}
        for key, value in keys.items():
            ec.codes_set(handle, key, value)
        ec.codes_set_values(handle, np.asarray(values, dtype=float))
        return ec.codes_get_message(handle)
    finally:
        ec.codes_release(handle)


class GridTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lats, cls.lons = cells()
        cls.clat, cls.clon = grib(cls.lats, 191, 1), grib(cls.lons, 191, 2)
        cls.layout = icon_eu.native_grid(cls.clat, cls.clon, RUN, BBOX)
        grid = cls.layout[2]
        ys, xs = np.meshgrid(grid["north"] - grid["dy"] * np.arange(grid["height"]),
                             grid["west"] + grid["dx"] * np.arange(grid["width"]), indexing="ij")
        cls.ys, cls.xs = ys.ravel(), xs.ravel()

    def decode(self, values, nearest=False, **changes):
        return icon_eu.decode(grib(values, 2, 2, **changes), self.layout, lambda metadata: None, nearest)[0]

    def test_the_lattice_is_the_one_dwd_used_to_publish(self):
        grid = self.layout[2]
        self.assertEqual((grid["width"], grid["height"], grid["dx"], grid["dy"]), (17, 17, 0.0625, 0.0625))
        self.assertEqual((grid["west"], grid["south"], grid["east"], grid["north"]), BBOX)

    def test_an_evenly_varying_field_is_read_exactly_north_to_south_and_west_to_east(self):
        slope = 3 * self.lats - 2 * self.lons
        np.testing.assert_allclose(self.decode(slope), 3 * self.ys - 2 * self.xs, atol=1e-3)

    def test_no_point_leaves_the_range_of_the_cells_around_it(self):
        spikes = np.where(np.arange(len(self.lats)) % 7 == 0, 100.0, 0.0)
        values = self.decode(spikes)
        self.assertGreaterEqual(values.min(), 0)
        self.assertLessEqual(values.max(), 100 + 1e-4)

    def test_each_triangle_is_a_tight_one(self):
        chosen = self.layout[1][0]
        self.assertLess(np.abs(self.lats[chosen] - self.ys[:, None]).max(), 0.13)

    def test_a_code_is_one_cells_own_never_a_mixture(self):
        codes = np.where(np.arange(len(self.lats)) % 2 == 0, 45.0, 61.0)
        self.assertEqual(set(np.rint(self.decode(codes, nearest=True))), {45.0, 61.0})
        cell = np.argmin((self.lats - self.ys[40]) ** 2
                         + ((self.lons - self.xs[40]) * np.cos(np.radians(self.ys[40]))) ** 2)
        self.assertEqual(self.layout[1][2][40], cell)

    def test_a_field_on_another_grid_or_from_another_centre_is_refused(self):
        values = np.zeros(len(self.lats))
        for change in ({"grid_id": "0" * 32}, {"centre": "ecmf"}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.decode(values, **change)
        with self.assertRaises(ValueError):
            self.decode(values[:-1])

    def test_the_callers_own_check_is_applied(self):
        def refuse(metadata):
            self.assertEqual((metadata["gridType"], metadata["dataTime"]), ("unstructured_grid", 600))
            raise ValueError("not this one")
        with self.assertRaisesRegex(ValueError, "not this one"):
            icon_eu.decode(self.clat, self.layout, refuse)

    def test_coordinates_that_are_swapped_old_or_too_few_are_refused(self):
        for clat, clon, run in [(self.clon, self.clat, RUN), (self.clat, self.clon, "2026123000"),
                                (self.clat, grib(self.lons, 191, 2, grid_id="0" * 32), RUN)]:
            with self.subTest(run=run), self.assertRaises(ValueError):
                icon_eu.native_grid(clat, clon, run, BBOX)
        with self.assertRaisesRegex(ValueError, "do not"):
            icon_eu.native_grid(self.clat, self.clon, RUN, (-14.0, 52.0, -9.0, 53.0))


class DiscoverTests(unittest.TestCase):
    """DWD's own index pages: a directory a run, a file an hour."""

    PARAMETERS = {"u": "U_10M", "gust": "VMAX_10M"}

    def site(self, files):
        """`files` is {(parameter, run directory): hours}; a missing page raises, as a 404 does."""
        def get(url):
            tail = url.removeprefix(icon_eu.BASE + "/")
            parameter, rest = tail.split("/r/")
            if not rest:
                names = [f"{run}/" for name, run in files if name == parameter]
            else:
                names = [f"PT{hour:03d}H00M.grib2" for hour in files[(parameter, rest.removesuffix("/s/"))]]
            return "".join(f'<a href="{name}">{name}</a>\n' for name in ["../", *names]).encode()
        return get

    def discover(self, files, hours=(0, 3), run=None):
        with redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            return icon_eu.discover(self.site(files), self.PARAMETERS, hours, run)

    def test_the_newest_main_run_with_every_field_at_every_hour_wins(self):
        both = ("U_10M", "VMAX_10M")
        files = {**{(name, "2026-12-30T00:00"): (0, 1, 2, 3) for name in both},
                 **{(name, "2026-12-30T06:00"): (0, 3) for name in both},
                 **{(name, "2026-12-30T09:00"): (0, 3) for name in both},  # A short run.
                 ("U_10M", "2026-12-30T12:00"): (0, 3), ("VMAX_10M", "2026-12-30T12:00"): (0,)}
        run, urls = self.discover(files)
        self.assertEqual((run, len(urls)), (RUN, 4))
        self.assertEqual(urls[(3, "gust")],
                         f"{icon_eu.BASE}/VMAX_10M/r/2026-12-30T06:00/s/PT003H00M.grib2")
        self.assertEqual(self.discover(files, run="2026123000")[0], "2026123000")

    def test_a_run_whose_index_cannot_be_read_is_passed_over(self):
        files = {("U_10M", "2026-12-30T06:00"): (0, 3), ("U_10M", "2026-12-30T00:00"): (0, 3),
                 ("VMAX_10M", "2026-12-30T00:00"): (0, 3)}
        self.assertEqual(self.discover(files)[0], "2026123000")

    def test_no_whole_run_is_a_failure(self):
        with self.assertRaisesRegex(RuntimeError, "No complete"):
            self.discover({("U_10M", "2026-12-30T06:00"): (0,), ("VMAX_10M", "2026-12-30T06:00"): (0,)})


class DownloadTests(unittest.TestCase):
    def test_only_one_whole_message_is_kept(self):
        whole = grib([1.0, 2.0, 3.0], 2, 2)
        self.assertEqual(icon_eu.check_grib(whole, "url"), whole)
        for data in (b"<html>error</html>", whole[:-20], b"", whole + whole):
            with self.subTest(size=len(data)), self.assertRaises(ValueError):
                icon_eu.check_grib(data, "url")


if __name__ == "__main__":
    unittest.main()
