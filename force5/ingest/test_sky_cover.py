"""Cloud as it is seen, held with the browser's half to one fixture."""
import json
from pathlib import Path
import unittest

import sky_cover

FIXTURE = Path(__file__).resolve().parents[2] / "tests/fixtures/sky-cover.json"


class SkyCoverTests(unittest.TestCase):
    def test_every_case_the_browser_is_held_to(self):
        cases = json.loads(FIXTURE.read_text())["cases"]
        self.assertEqual(
            sky_cover.seen_cloud(*([case[layer] for case in cases]
                                   for layer in ("low", "medium", "high"))),
            [case["seen"] for case in cases])


if __name__ == "__main__":
    unittest.main()
