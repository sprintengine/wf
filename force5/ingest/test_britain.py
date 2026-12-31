"""Britain's riding places beside Ireland's: what each job makes of the longer list."""
import json
from pathlib import Path
import unittest
from datetime import datetime, timedelta, timezone

import fetch_tides
from fetch_forecast import irish
import publish_s3
import tides_ni

HERE = Path(__file__).resolve().parent
ALL = json.loads((HERE / "riding-locations-all.json").read_text())


class BritishPlacesTests(unittest.TestCase):
    def test_the_list_is_irelands_then_britains(self):
        site = json.loads((HERE.parent.parent / "public" / "riding-locations.json").read_text())
        self.assertEqual(irish(ALL), site)
        self.assertEqual(ALL[:len(site)], site)
        self.assertGreater(len(ALL), len(site) + 300)

    def test_every_british_place_on_the_sea_has_a_tide_near_it(self):
        british = [spot for spot in ALL if spot["id"].startswith("gb-")]
        gb = tides_ni.load(fetch_tides.GB_CONSTANTS)
        links = fetch_tides.assign_stations(british, fetch_tides.ni_catalogue(gb))
        for spot in british:
            link = links[spot["id"]]
            with self.subTest(spot["id"]):
                if spot.get("tidal") is False:
                    self.assertTrue(link["noTide"])
                else:
                    self.assertIn(link["station"], gb["stations"])

    def test_a_british_station_says_how_its_tide_was_made(self):
        stations = tides_ni.load(fetch_tides.GB_CONSTANTS)["stations"]
        self.assertIn("a year of the gauge", fetch_tides.ni_datum_note(stations["Lowestoft"], stations))
        ni = tides_ni.load()["stations"]
        self.assertIn("a month of the gauge", fetch_tides.ni_datum_note(ni["Portrush"], ni))

    def test_the_largest_british_tide_may_be_published(self):
        stations = tides_ni.load(fetch_tides.GB_CONSTANTS)["stations"]
        # A spring tide at the equinox.
        start = datetime(2027, 3, 22, tzinfo=timezone.utc)
        end = start + timedelta(days=5)
        coverage = {"from": start.isoformat(), "to": end.isoformat()}

        def file(identifier):
            curve, events = tides_ni.station_series(stations, "Avonmouth_Portbury", start, end, 10)
            return {"station": identifier, "datum": "LAT", **coverage, "stepMinutes": 10,
                    "curve": curve, "events": events}

        highest = file("Avonmouth_Portbury")
        self.assertGreater(max(highest["curve"]), 12)
        publish_s3.validate_station_file(highest, "Avonmouth_Portbury", coverage)
        with self.assertRaisesRegex(ValueError, "Implausible"):
            publish_s3.validate_station_file(file("Dublin_Port"), "Dublin_Port", coverage)
