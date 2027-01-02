"""The cards' readings job: what it reads from the bucket, and what the publisher accepts of it.

Published as a run like the blends (test_wave_blend.py): the pointer
weather/readings.json carries its times, the steps its series have, the models it
read and its spot squares, and each place's readings are `spotReadings` in its
square. The reading is force5/src/spotReadings.ts's, tested in tests/readings.test.ts.
"""
import copy
from datetime import datetime, timezone
from pathlib import Path
import tempfile
import unittest

import fetch_readings
from publish_s3 import validate_bundle
from registry import MODELS
from runfixtures import publish_whole, read_whole

NOW = datetime(2026, 11, 4, 18, 20, tzinfo=timezone.utc)
TIMES = ["2026-11-04T18:00:00Z", "2026-11-04T19:00:00Z", "2026-11-04T21:00:00Z"]
PREFIX = "readings-2026110418-3h-v2"


def readings(**changes):
    """The readings as the job holds them before they are cut into squares."""
    value = {
        "schemaVersion": 2, "kind": "readings", "model": "readings",
        "run": "2026110418", "runTime": "2026-11-04T18:00:00Z",
        "generatedAt": "2026-11-04T18:20:00Z",
        "coverage": {"from": TIMES[0], "to": TIMES[-1]},
        "times": TIMES, "axes": [[0, 1, 2], [0, 2]],
        "sources": [{"id": "gfs-wave", "kind": "wave", "run": "2026110406"},
                    {"id": "gfs-weather", "kind": "weather", "run": "2026110406"}],
        "spotReadings": {
            "brandon": {
                "weather": {"axis": 0, "code": [3, 61, None], "air": [-12, 95, 101],
                            "cloud": [100, 96, 0], "rain": [None, 3, 0]},
                "sea": {"axis": 1, "height": [150, None], "period": [95, None],
                        "from": [359, None]},
            },
            "dollymount": {
                "weather": {"axis": 1, "code": [0, 0], "air": [90, 90], "cloud": [0, 0],
                            "rain": [None, 0]},
            },
        },
    }
    value.update(changes)
    return value


class ReadingsRunTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.public = Path(self.directory.name)
        self.weather = self.public / "weather"
        self.weather.mkdir()

    def check(self, whole):
        pointer = publish_whole(self.weather, "readings.json", whole, prefix=PREFIX)
        validate_bundle(self.public, "readings", MODELS["readings"]["maxAgeHours"], now=NOW)
        return pointer

    def test_readings_are_a_pointer_and_one_square_per_place(self):
        pointer = self.check(readings())
        self.assertNotIn("spotReadings", pointer)
        self.assertEqual(pointer["spots"]["keys"], ["spotReadings"])
        self.assertEqual(read_whole(self.weather / "readings.json")["spotReadings"],
                         readings()["spotReadings"])

    def test_refuses_readings_that_do_not_hold_together(self):
        def changed(edit):
            value = copy.deepcopy(readings())
            edit(value["spotReadings"]["brandon"])
            return value

        cases = {
            "a short series": changed(lambda b: b["weather"].update(air=[1, 2])),
            "a part of a degree": changed(lambda b: b["weather"].update(air=[1.5, 2, 3])),
            "a cloud past the sky": changed(lambda b: b["weather"].update(cloud=[101, 0, 0])),
            "a sea past the limit": changed(lambda b: b["sea"].update(height=[3001, 0])),
            "an unknown reading": changed(lambda b: b["sea"].update(swell=[1, 1])),
            "steps that are not there": changed(lambda b: b["sea"].update(axis=2)),
            "a place with nothing": changed(lambda b: b.clear()),
            "steps out of order": readings(axes=[[0, 1, 2], [2, 0]]),
            "a step past the times": readings(axes=[[0, 1, 2], [0, 3]]),
            "unordered times": readings(times=[TIMES[1], TIMES[0], TIMES[2]],
                                        coverage={"from": TIMES[1], "to": TIMES[2]}),
            "no weather model": readings(sources=readings()["sources"][:1]),
            "no places": readings(spotReadings={}),
            "an old run": readings(run="2026110412", runTime="2026-11-04T12:00:00Z"),
        }
        for name, manifest in cases.items():
            with self.subTest(name), self.assertRaises(ValueError):
                self.check(manifest)

    def test_reads_every_wave_and_weather_model_and_neither_blend(self):
        models = fetch_readings.reading_models()
        self.assertEqual({MODELS[model]["kind"] for model in models}, {"wave", "weather"})
        self.assertNotIn("wave-blend", models)


if __name__ == "__main__":
    unittest.main()
