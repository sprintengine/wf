"""Britain's committed tide constants (scripts/tides/build_gb.py). Nothing publishes them yet."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
import unittest

import tides_ni

HERE = Path(__file__).resolve().parent


class BritishTideTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.stations = tides_ni.load(HERE / "tide_stations_gb.json")["stations"]

    def test_no_station_shares_an_id_with_northern_ireland(self):
        self.assertFalse(set(self.stations) & set(tides_ni.load()["stations"]))

    def test_every_station_predicts_a_day_of_turns_above_its_lowest_tide(self):
        start = datetime(2027, 3, 1, tzinfo=timezone.utc)
        for identifier, station in self.stations.items():
            curve, events = tides_ni.station_series(self.stations, identifier, start,
                                                    start + timedelta(days=2), 30)
            with self.subTest(identifier):
                self.assertGreaterEqual(min(curve), -0.02)
                self.assertLessEqual(max(curve), station["hatMetres"] + 0.02)
                self.assertGreaterEqual(len(events), 6)


if __name__ == "__main__":
    unittest.main()
