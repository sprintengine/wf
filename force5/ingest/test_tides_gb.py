"""Britain's committed tide constants (scripts/tides/build_gb.py). Nothing publishes them yet."""
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import statistics
import unittest

import numpy as np

import harmonics
import tides_ni

HERE = Path(__file__).resolve().parent
VALIDATION = HERE.parent.parent / "scripts" / "tides" / "validation-gb.json"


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

    def test_a_station_says_how_it_was_made_and_credits_its_source(self):
        kinds = {"gauge": 0, "shelf": 0, "eot20": 0}
        for identifier, station in self.stations.items():
            method, credit = station["method"], station["attribution"]
            kind = ("gauge" if station["kind"] == "gauge" else
                    "shelf" if "shelf model" in method else "eot20")
            kinds[kind] += 1
            with self.subTest(identifier):
                self.assertIn({"gauge": "Environment Agency", "shelf": "10.48670/moi-00054",
                               "eot20": "EOT20"}[kind], credit)
                self.assertEqual(station["modelled"], kind != "gauge")
        self.assertGreaterEqual(kinds["gauge"], 50)
        self.assertEqual(kinds["shelf"], 4)

    @unittest.skipUnless(VALIDATION.exists(), "scripts/tides is not in the worker image")
    def test_a_year_at_a_gauge_beats_the_global_model_on_fortnights_it_never_saw(self):
        gauges = json.loads(VALIDATION.read_text())["gauges"]

        def middle(method, *path):
            values = []
            for result in gauges.values():
                value = result[method]
                for key in path:
                    value = value[key]
                values.append(value)
            return statistics.median(values)

        self.assertLess(middle("gaugeHeldBack", "heightRmsMetres"), 0.19)
        self.assertLess(middle("gaugeHeldBack", "highTimeMinutes", "rms"), 8)
        self.assertLess(middle("gaugeHeldBack", "heightRmsMetres"), middle("eot20Only", "heightRmsMetres"))
        # The Bristol Channel, half a metre out on a month's fit.
        for gauge in ("Hinkley_Point", "Newport", "Avonmouth_Portbury"):
            self.assertLess(gauges[gauge]["gaugeHeldBack"]["heightRmsMetres"], 0.35, gauge)

    def test_a_year_of_every_third_day_finds_the_shallow_water_tides(self):
        start = datetime(2026, 1, 1, tzinfo=timezone.utc).timestamp()
        t = np.concatenate([start + day * 86400 + np.arange(0, 86400, 900) for day in range(0, 370, 3)])
        true = {"M2": (4.0, 190.0), "S2": (1.4, 240.0), "K2": (0.4, 238.0), "M4": (0.2, 10.0),
                "2SM2": (0.1, 60.0), "MSN2": (0.08, 300.0), "3MS4": (0.05, 120.0), "2MK6": (0.04, 80.0)}
        found, _, _ = harmonics.analyse(t, harmonics.predict(true, 0.0, t), list(true))
        for name, (amplitude, phase) in true.items():
            self.assertAlmostEqual(found[name][0], amplitude, 3, name)
            self.assertAlmostEqual((found[name][1] - phase + 180) % 360 - 180, 0, 1, name)


if __name__ == "__main__":
    unittest.main()
