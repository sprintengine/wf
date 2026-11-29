"""Copy a model's run, as production serves it, into a volume.

Run inside the worker image, beside the volume, by scripts/release/acceptance.sh
when acceptance leaves HARMONIE out because Met Éireann is down:

    python seed_from_production.py --base URL --public /data/public MODEL...

The site boots from HARMONIE, so without it the smoke suite finds only the
"forecast could not be loaded" page. Production still serves its last run;
copying the pointer and every object it names (status.published_objects, what
verify_bucket.py checks too) lets the site image draw real HARMONIE files while
the run under test fetches only the other models.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys
import urllib.request

# As verify_bucket.py: the ingest code is at /app in the image, two levels up in
# a checkout.
HERE = Path(__file__).resolve()
CHECKOUT = HERE.parents[2] / "force5" / "ingest" if len(HERE.parents) > 2 else None
for ingest in (Path("/app/force5/ingest"), CHECKOUT):
    if ingest is not None and ingest.is_dir():
        sys.path.insert(0, str(ingest))
        break

from registry import MANIFESTS  # noqa: E402
from status import published_objects  # noqa: E402


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "wingfoil-acceptance"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


def seed(base, public, model):
    pointer = MANIFESTS[model]
    body = fetch(base + pointer)
    manifest = json.loads(body)
    objects = sorted(str(path).lstrip("/") for path in published_objects(manifest, pointer))

    def copy(path):
        target = public / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(fetch(base + path))

    with ThreadPoolExecutor(max_workers=16) as pool:
        list(pool.map(copy, objects))
    # The pointer last, as a worker publishes: it names only files already there.
    (public / pointer).parent.mkdir(parents=True, exist_ok=True)
    (public / pointer).write_bytes(body)
    print(f"Seeded {model} run {manifest.get('run')} from production: {len(objects)} objects")


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--base", required=True, help="production's forecast data address")
    parser.add_argument("--public", type=Path, default=Path("/data/public"))
    parser.add_argument("models", nargs="+")
    args = parser.parse_args()
    base = args.base.rstrip("/") + "/"
    for model in args.models:
        seed(base, args.public, model)


if __name__ == "__main__":
    main()
