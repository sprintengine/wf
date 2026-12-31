"""The copy of Britain's satellite pictures to the bucket."""
import json
import unittest
from types import SimpleNamespace

import spot_pictures as job

FILES = {"gb-a-high.webp": b"high", "gb-a-low.webp": b"low", "gb-lake.webp": b"lake"}


def index(files=FILES):
    return {"kind": "satellite-spots", "base": f"satellite/{job.version_of(files)}/",
            "spots": [{"id": "gb-a", "high": "gb-a-high.webp", "low": "gb-a-low.webp"},
                      {"id": "gb-lake", "high": "gb-lake.webp", "low": "gb-lake.webp"}]}


class Missing(Exception):
    response = {"Error": {"Code": "404"}}


class Bucket:
    def __init__(self):
        self.objects = {}

    def head_object(self, Bucket, Key):
        if Key not in self.objects:
            raise Missing()

    def put_object(self, Bucket, Key, Body, **about):
        self.objects[Key] = (Body, about)


def site(files=FILES):
    def get(url, timeout):
        return SimpleNamespace(content=files[url.rsplit("/", 1)[1]], raise_for_status=lambda: None)
    return get


class SpotPicturesTests(unittest.TestCase):
    def test_a_set_is_copied_once(self):
        bucket, listed = Bucket(), index()
        self.assertEqual(job.copy(bucket, "b", listed, get=site()), 3)
        body, about = bucket.objects[listed["base"] + "gb-a-low.webp"]
        self.assertEqual((body, about["ContentType"]), (b"low", "image/webp"))
        self.assertEqual(list(bucket.objects)[-1], listed["base"] + "spots.json")
        self.assertEqual(job.copy(bucket, "b", listed, get=None), 0)

    def test_another_set_is_not_published(self):
        bucket = Bucket()
        with self.assertRaisesRegex(ValueError, "build the UK preview again"):
            job.copy(bucket, "b", index(), get=site({**FILES, "gb-lake.webp": b"other"}))
        self.assertEqual(bucket.objects, {})

    def test_a_list_naming_anything_else_is_refused(self):
        for change in ({"base": "weather/"}, {"spots": []},
                       {"spots": [{"high": "../x.webp", "low": "x.webp"}]}):
            with self.assertRaises(ValueError):
                job.wanted({**index(), **change})

    def test_the_sites_own_list_is_one(self):
        base, names = job.wanted(json.loads(job.LIST.read_text()))
        self.assertGreater(len(names), 600)


if __name__ == "__main__":
    unittest.main()
