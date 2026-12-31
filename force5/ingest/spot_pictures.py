"""Copy Britain's satellite pictures to the bucket, where the site reads them.

A picture set is made on GitHub for the UK preview (scripts/satellite/spot_looks.py,
.github/workflows/uk-preview.yml), which holds no key to the bucket; the jobs do. So the
site lists a set in public/satellite/spots-gb.json, and this job, once a day, copies the
set that list names from the preview's address, if the bucket does not have it yet.

The set's folder is named by a hash over its files (scripts/satellite/publish.py,
`version_of`). It is worked out again here before anything is written, so only the very
files the site's list was made with are published. Nothing is replaced or deleted, and
the set's own list goes last, so its being there means that the whole set is.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import re
import sys

import requests

from publish_s3 import log_event, make_client, object_prefix

LIST = Path(__file__).resolve().parents[2] / "public" / "satellite" / "spots-gb.json"
SOURCE = "https://uk.wingfoil.pages.dev/"
IMMUTABLE = "public, max-age=31536000, immutable"
BASE = re.compile(r"satellite/(v[0-9a-f]{12})/")
NAME = re.compile(r"[a-z0-9-]+\.webp")


def wanted(index):
    """The set's folder and the pictures in it, or an error for a list that is not one."""
    base = index.get("base", "")
    names = sorted({spot[tide] for spot in index["spots"] for tide in ("high", "low")})
    if index.get("kind") != "satellite-spots" or not BASE.fullmatch(base) or not names:
        raise ValueError("Not a list of satellite pictures")
    if not all(NAME.fullmatch(name) for name in names):
        raise ValueError("A picture has a name it should not")
    return base, names


def version_of(files):
    """As scripts/satellite/publish.py names a set: over each name and digest, in name order."""
    digest = hashlib.sha256()
    for name, body in sorted(files.items()):
        digest.update(name.encode() + b"\0" + hashlib.sha256(body).hexdigest().encode() + b"\n")
    return "v" + digest.hexdigest()[:12]


def exists(s3, bucket, key):
    try:
        s3.head_object(Bucket=bucket, Key=key)
        return True
    except Exception as error:
        if getattr(error, "response", {}).get("Error", {}).get("Code") in ("404", "NoSuchKey", "NotFound"):
            return False
        raise


def copy(s3, bucket, index, source=SOURCE, prefix="", get=requests.get):
    """How many pictures were copied: none when the bucket has the set."""
    base, names = wanted(index)
    done = f"{prefix}{base}spots.json"
    if exists(s3, bucket, done):
        return 0

    def read(name):
        response = get(f"{source}{base}{name}", timeout=60)
        response.raise_for_status()
        return response.content

    def put(key, body, kind):
        s3.put_object(Bucket=bucket, Key=key, Body=body, ContentType=kind, CacheControl=IMMUTABLE)

    with ThreadPoolExecutor(8) as pool:
        files = dict(zip(names, pool.map(read, names)))
        if version_of(files) != BASE.fullmatch(base)[1]:
            raise ValueError(f"{source} does not hold the set the site lists: build the UK preview again")
        list(pool.map(lambda name: put(f"{prefix}{base}{name}", files[name], "image/webp"), names))
    put(done, (json.dumps(index, indent=1) + "\n").encode(), "application/json")
    return len(names)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--bucket", default=os.environ.get("S3_BUCKET"))
    parser.add_argument("--source", default=SOURCE)
    args = parser.parse_args(argv)
    if not args.bucket:
        parser.error("--bucket or S3_BUCKET is needed")
    copied = copy(make_client(os.environ.get("S3_ENDPOINT_URL"), os.environ.get("AWS_REGION")), args.bucket,
                  json.loads(LIST.read_text()), args.source, object_prefix(os.environ.get("S3_PREFIX", "")))
    log_event("spot_pictures", copied=copied, status="published" if copied else "unchanged")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"Spot pictures failed: {error}", file=sys.stderr)
        sys.exit(1)
