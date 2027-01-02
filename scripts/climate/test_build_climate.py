"""The climate build's arithmetic, on made-up series: numpy only, no downloads.

    python -m unittest discover -s scripts/climate -p 'test_*.py'
"""
import os
import sys
import unittest
from datetime import datetime, timezone

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
import build_climate as b  # noqa: E402

STEP = 3 * 3600


def series(days=365 * 2, start=datetime(2001, 1, 1, tzinfo=timezone.utc)):
    t0 = int(start.timestamp())
    return t0 + np.arange(days * 8) * STEP


class Lasting(unittest.TestCase):
    def test_a_single_reading_is_not_a_swell(self):
        t = np.arange(6) * STEP
        got = b.lasting([False, True, False, True, True, False], t)
        self.assertEqual(got.tolist(), [False, False, False, True, True, False])

    def test_a_gap_in_the_record_breaks_the_run(self):
        t = np.array([0, STEP, 3 * STEP, 4 * STEP])
        self.assertEqual(b.lasting([False, True, True, False], t).tolist(), [False] * 4)

    def test_nothing_flagged(self):
        self.assertFalse(b.lasting([False, False], np.array([0, STEP])).any())


class SwellInBand(unittest.TestCase):
    def test_only_the_partitions_in_the_band_count_added_as_energy(self):
        heights = [np.array([0.6, 0.6, 0.0]), np.array([0.8, 0.8, np.nan])]
        periods = [np.array([10.0, 7.0, 0.0]), np.array([11.0, 11.0, np.nan])]
        got = b.swell_in_band(heights, periods, 9, 12)
        np.testing.assert_allclose(got, [1.0, 0.8, 0.0])


class WaveSummary(unittest.TestCase):
    def test_wind_sea_alone_is_no_swell(self):
        t = series()
        n = len(t)
        hs = np.full(n, 1.5)              # a big, steady sea, all of it wind waves
        tp = np.full(n, 7.0)
        frm = np.full(n, 90.0)
        none = [np.zeros(n), np.zeros(n)]
        w = b.wave_summary(t, hs, tp, frm, none, none)
        self.assertEqual(w["height"][0], [1.5, 1.5, 1.5])
        self.assertTrue(all(c[0] == 0 for row in w["candles"] for c in row))
        self.assertTrue(all(v == 0 for size in w["swell"] for row in size for v in row))

    def test_a_lasting_swell_is_counted_and_sized_by_its_own_height(self):
        t = series()
        n = len(t)
        hs = np.full(n, 2.0)
        tp = np.full(n, 8.0)
        frm = np.full(n, 270.0)
        sw1 = np.zeros(n)
        tm1 = np.zeros(n)
        # One January day in each year with an 11 s swell of 0.9 m all day.
        for year in (2001, 2002):
            day0 = int(datetime(year, 1, 10, tzinfo=timezone.utc).timestamp())
            k = (t >= day0) & (t < day0 + 86400)
            sw1[k], tm1[k] = 0.9, 11.0
        # And a single reading of it in February: gone by the next, so no day.
        lone = int(np.searchsorted(t, int(datetime(2001, 2, 10, tzinfo=timezone.utc).timestamp())))
        sw1[lone], tm1[lone] = 1.5, 11.0
        w = b.wave_summary(t, hs, tp, frm, [sw1, np.zeros(n)], [tm1, np.zeros(n)])
        mid = w["candles"][1]                       # 9 to 12 s
        self.assertEqual(mid[0][0], 1.0)            # a day a January
        self.assertEqual(mid[1][0], 0.0)            # none in February
        self.assertEqual(w["swell"][1][1][0], 1.0)  # sized 0.6 to 1.2 m
        self.assertEqual(w["swell"][2][1][0], 0.0)
        self.assertEqual(w["candles"][0][0][0], 0.0)  # and no 6 to 9 s swell for the 8 s wind sea


    def test_the_mean_is_of_every_reading_and_not_the_typical_one(self):
        t = series()
        n = len(t)
        hs = np.ones(n)
        january = b.months_of(t) == 1
        hs[np.flatnonzero(january)[::4]] = 3.0   # one reading in four is a big sea
        none = [np.zeros(n), np.zeros(n)]
        w = b.wave_summary(t, hs, np.full(n, 7.0), np.full(n, 90.0), none, none)
        self.assertEqual(w["mean"], [1.5] + [1.0] * 11)
        self.assertEqual(w["height"][0][1], 1.0)


class WindDays(unittest.TestCase):
    HOUR = 3600

    def year(self, windy, year=2001, knots=12.0):
        """A calm year's hourly series, `knots` at the given (month, day, UTC hour)s."""
        t0 = int(datetime(year, 1, 1, tzinfo=timezone.utc).timestamp())
        t = t0 + np.arange(365 * 24) * self.HOUR
        kn = np.full(len(t), 5.0)
        for m, d, h in windy:
            kn[(int(datetime(year, m, d, h, tzinfo=timezone.utc).timestamp()) - t0) // self.HOUR] = knots
        return t, kn

    def test_three_hours_in_a_row_make_a_day_and_two_do_not(self):
        t, kn = self.year([(1, 5, h) for h in (10, 11, 12)] + [(1, 9, h) for h in (10, 11, 13, 14)])
        self.assertEqual(b.wind_days(t, kn), [1.0] + [0.0] * 11)

    def test_just_under_twelve_knots_does_not_count(self):
        t, kn = self.year([(1, 5, h) for h in range(8, 20)], knots=11.9)
        self.assertEqual(b.wind_days(t, kn), [0.0] * 12)

    def test_the_daytime_is_eight_to_eight_in_winter(self):
        inside = [(1, 5, h) for h in (8, 9, 10)] + [(1, 6, h) for h in (17, 18, 19)]
        outside = [(1, 9, h) for h in (6, 7, 8, 9)] + [(1, 10, h) for h in (18, 19, 20, 21)]
        self.assertEqual(b.wind_days(*self.year(inside))[0], 2.0)
        self.assertEqual(b.wind_days(*self.year(outside))[0], 0.0)

    def test_the_daytime_is_an_hour_earlier_by_utc_in_summer(self):
        inside = [(7, 5, h) for h in (7, 8, 9)] + [(7, 6, h) for h in (16, 17, 18)]
        outside = [(7, 9, h) for h in (5, 6, 7, 8)] + [(7, 10, h) for h in (17, 18, 19, 20)]
        self.assertEqual(b.wind_days(*self.year(inside))[6], 2.0)
        self.assertEqual(b.wind_days(*self.year(outside))[6], 0.0)

    def test_a_part_month_counts_for_the_days_it_holds(self):
        t, kn = self.year([(1, d, h) for d in range(22, 27) for h in (10, 11, 12)])
        k = t >= int(datetime(2001, 1, 22, tzinfo=timezone.utc).timestamp())
        self.assertEqual(b.wind_days(t[k], kn[k])[0], 15.5)   # five days of the ten on record

    def test_a_day_with_a_missing_daytime_hour_is_left_out(self):
        t, kn = self.year([(1, 5, h) for h in (10, 11, 12)])
        k = np.ones(len(t), bool)
        k[4 * 24 + 15] = False
        self.assertEqual(b.wind_days(t[k], kn[k])[0], 0.0)


class Overrides(unittest.TestCase):
    def test_no_spot_is_both_sheltered_and_open(self):
        self.assertFalse(set(b.SHELTERED) & set(b.OPEN))

    def test_every_named_spot_is_a_spot(self):
        import json
        path = os.path.join(os.path.dirname(__file__), "..", "..", "force5", "ingest", "riding-locations-all.json")
        ids = {s["id"] for s in json.load(open(path))}
        self.assertEqual(set(b.SHELTERED) - ids, set())
        self.assertEqual(set(b.OPEN) - ids, set())


if __name__ == "__main__":
    unittest.main()
