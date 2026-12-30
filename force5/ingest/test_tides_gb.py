"""Britain's committed tide constants (scripts/tides/build_gb.py). Nothing publishes them yet."""
from datetime import datetime, timedelta, timezone
import json
import math
from pathlib import Path
import unittest

import tides_ni

HERE = Path(__file__).resolve().parent
SPOTS = HERE.parents[1] / "data/locations/gb-riding-places.json"


def km(a, b):
    return 111.2 * math.hypot((a["lon"] - b["lon"]) * math.cos(math.radians(a["lat"])), a["lat"] - b["lat"])


class BritishTideTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.stations = tides_ni.load(HERE / "tide_stations_gb.json")["stations"]

    def test_every_sea_spot_has_a_station_near_enough(self):
        for spot in json.loads(SPOTS.read_text())["records"]:
            if spot["waterType"] in ("sea", "estuary"):
                nearest = min(km(spot, station) for station in self.stations.values())
                self.assertLess(nearest, 40, spot["id"])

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
