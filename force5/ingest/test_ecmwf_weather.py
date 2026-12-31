"""Offline ECMWF surface-weather importer tests: no network, no provider credentials."""
from contextlib import redirect_stderr
from datetime import datetime, timezone
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import eccodes as ec

import fetch_ecmwf_weather
import fetch_icon_weather
from fetch_ecmwf_weather import PARAMS, READ, VARIABLES, decode, main, parse_args
from publish_s3 import validate_bundle
from registry import MODELS, UNCHANGED_EXIT
from runfixtures import read_whole, use_catalogue

RUN = "2026091612"
# One plausible value per field, in ECMWF's own units: metres of rain, cloud as a fraction.
SOURCE = {"t2m": 283.15, "tp": 0.004, "clct": 0.9, "clcl": 0.2, "clcm": 0.0, "clch": 1.0}


class EcmwfWeatherTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def grib(self, hour=6, run=RUN, skip=(), extra=(), changes=None):
        """Real GRIB2 messages, one per field read, on a 2 × 2 corner of the open-data grid."""
        path = Path(tempfile.mkstemp(suffix=".grib2", dir=self.root)[1])
        with path.open("wb") as stream:
            for name in [*(name for name in READ if name not in skip), *extra]:
                handle = ec.codes_grib_new_from_samples("regular_ll_sfc_grib2")
                try:
                    values = {"centre": "ecmf", "dataDate": int(run[:8]),
                              "dataTime": int(run[-2:]) * 100, "stepUnits": 1,
                              "Ni": 2, "Nj": 2, "latitudeOfFirstGridPointInDegrees": 54.25,
                              "latitudeOfLastGridPointInDegrees": 54,
                              "longitudeOfFirstGridPointInDegrees": 342,
                              "longitudeOfLastGridPointInDegrees": 342.25,
                              "iDirectionIncrementInDegrees": 0.25,
                              "jDirectionIncrementInDegrees": 0.25,
                              "paramId": READ[name]["paramId"], "dataType": "fc"}
                    for key, item in values.items():
                        ec.codes_set(handle, key, item)
                    if READ[name].get("accum"):
                        ec.codes_set(handle, "startStep", 0)
                        ec.codes_set(handle, "endStep", hour)
                    else:
                        ec.codes_set(handle, "forecastTime", hour)
                    ec.codes_set_values(handle, [(changes or {}).get(name, SOURCE[name])] * 4)
                    ec.codes_write(handle, stream)
                finally:
                    ec.codes_release(handle)
        return path

    def test_it_publishes_icon_eu_weathers_names(self):
        self.assertLessEqual(set(VARIABLES), set(fetch_icon_weather.VARIABLES))
        self.assertEqual(sorted(PARAMS), ["2t", "hcc", "lcc", "mcc", "tcc", "tp"])

    def test_decode_converts_every_field(self):
        fields, layout = decode(self.grib(), RUN, 6)
        self.assertEqual({name: values[0] for name, values in fields.items()},
                         {"t2m": 10.0, "tp": 4.0, "clct": 90, "clcl": 20, "clcm": 0, "clch": 100})
        self.assertEqual((layout[2]["west"], layout[2]["north"]), (-18.0, 54.25))

    def test_decode_refuses_missing_duplicate_implausible_and_mistimed_fields(self):
        for arguments in [{"skip": ("clch",)}, {"extra": ("t2m",)}, {"changes": {"clct": 1.4}},
                          {"changes": {"t2m": 10.0}}, {"hour": 9}, {"run": "2026091600"}]:
            with self.subTest(arguments=arguments), self.assertRaises(ValueError):
                decode(self.grib(**arguments), RUN, 6)

    def test_the_horizon_is_a_step_of_the_source(self):
        self.assertEqual(parse_args([]).hours, 360)
        for hours in ("4", "147", "363"):
            with self.subTest(hours=hours), redirect_stderr(io.StringIO()), \
                 self.assertRaises(SystemExit):
                parse_args(["--hours", hours])

    def publish(self, run, environment=(), arguments=()):
        spots = self.root / "spots.json"
        spots.write_text(json.dumps([{"id": "brandon", "lat": 54.1, "lon": -17.9}]))
        use_catalogue(self, spots)

        def retrieve(step, target, **_):
            Path(target).write_bytes(self.grib(
                hour=step, run=run, changes={"tp": 0.001 * step}).read_bytes())
        with patch("fetch_ecmwf_weather.ROOT", self.root), \
             patch.dict("os.environ", {"FORCE5_SPOTS_FILE": str(spots), **dict(environment)},
                        clear=True), \
             patch("fetch_ecmwf_weather.client") as factory, patch("sys.stdout", io.StringIO()):
            factory.return_value.retrieve.side_effect = retrieve
            factory.return_value.latest.return_value = datetime.strptime(run, "%Y%m%d%H")
            return main(["--hours", "9", *arguments]), factory

    def fresh_cycle(self):
        now = datetime.now(timezone.utc)
        return now.replace(hour=now.hour // 12 * 12).strftime("%Y%m%d%H")

    def test_publishes_a_weather_bundle_the_publisher_accepts(self):
        run = self.fresh_cycle()
        self.publish(run)
        manifest = read_whole(self.root / "public/weather/ecmwf-weather.json")
        self.assertEqual((manifest["kind"], manifest["stepHours"], manifest["stepRanges"]),
                         ("weather", 3, [{"throughHour": 9, "stepHours": 3}]))
        self.assertEqual(manifest["frameVariables"], ["precip", "clct"])
        frames = [json.loads((self.root / "public/weather" / manifest["base"] / info["url"])
                             .read_text()) for info in manifest["frames"]]
        self.assertEqual([frame["precipIntervalHours"] for frame in frames],
                         [None, [0, 3], [3, 6], [6, 9]])
        # The frames' cloud is as it is seen: 20 % low cloud under a full high veil.
        self.assertEqual((frames[0]["precip"], frames[1]["precip"], frames[1]["clct"]),
                         ([None] * 4, [3.0] * 4, [60] * 4))
        step = manifest["spotSeries"]["brandon"][1]
        self.assertEqual(step["values"], {"t2m": 10.0, "tp": 3.0, "precip": 3.0, "pop": 100,
                                          "clct": 90, "clcl": 20, "clcm": 0, "clch": 100})
        validate_bundle(self.root / "public", "ecmwf-weather",
                        max_age_hours=MODELS["ecmwf-weather"]["maxAgeHours"],
                        # As the run starts: the real clock is past its nine hours
                        # late in each half of the day.
                        now=datetime.strptime(run, "%Y%m%d%H").replace(tzinfo=timezone.utc))

    def test_the_run_the_bucket_serves_is_not_downloaded_again(self):
        run = self.fresh_cycle()
        result, factory = self.publish(run, {"FORCE5_PUBLISHED_RUN": run})
        self.assertEqual(result, UNCHANGED_EXIT)
        factory.return_value.retrieve.assert_not_called()

    def test_a_stale_run_is_refused(self):
        with self.assertRaisesRegex(ValueError, "stale"):
            self.publish(RUN)


if __name__ == "__main__":
    unittest.main()
