#!/usr/bin/env python3
"""Work out the cards' readings: every riding place's sky, air, rain and sea.

Like fetch_wave_blend.py, not an importer: it reads what the wave and weather
importers have already published and writes a run of its own for the worker to
validate and publish, the pointer weather/readings.json and beside it a run
directory named for its content holding each riding place's readings in its 2°
spot square, `readings-<run>-<hours>h-v2-<hash>/spots/<square>.json`. The finder
then reads one small file a square where it read every model's own. The reading
and the writing are the site's own, in TypeScript (force5/src/spotReadings.ts,
run by force5/blend/readings.ts); this gathers its inputs and starts it.

With a bucket the inputs are the wave and weather pointers the bucket serves
right now, each with every spot square of its run; a pointer past its model's
`maxAgeHours` is left out before its squares are read. Without a bucket they are
the manifests already under public/.
"""
import argparse
from datetime import datetime, timezone
import subprocess
import sys
import tempfile
from pathlib import Path

from fetch_blend import builder, read_bucket
from fetch_forecast import PROJECT_ROOT, ROOT, spots_file
from publish_s3 import make_client
from registry import MANIFESTS, MODELS
import timing

BUNDLE = Path(__file__).resolve().parents[1] / "blend" / "dist" / "readings.mjs"
SOURCE = PROJECT_ROOT / "force5" / "blend" / "readings.ts"


def reading_models():
    return [model for model, entry in MODELS.items() if entry["kind"] in ("wave", "weather")]


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--bucket", help="Read the wave and weather manifests the bucket serves")
    parser.add_argument("--prefix", default="")
    parser.add_argument("--endpoint-url")
    parser.add_argument("--region")
    args = parser.parse_args()
    out = ROOT / "public" / MANIFESTS["readings"]
    out.parent.mkdir(parents=True, exist_ok=True)
    catalogue = ["--spots", str(spots_file())]
    command = builder(BUNDLE, SOURCE)
    if not args.bucket:
        timing.start("decode")
        subprocess.run([*command, "--root", str(ROOT / "public"), "--out", str(out),
                        *catalogue], check=True, cwd=PROJECT_ROOT)
        return
    s3 = make_client(args.endpoint_url, args.region)
    with tempfile.TemporaryDirectory(prefix="readings-") as scratch:
        timing.start("download")
        found = read_bucket(s3, args.bucket, args.prefix, Path(scratch), models=reading_models(),
                            now=datetime.now(timezone.utc))
        if not found:
            raise RuntimeError("The bucket serves no current wave or weather manifests")
        print(f"Reading the waves and weather the bucket serves: {', '.join(found)}", flush=True)
        timing.start("decode")
        subprocess.run([*command, "--root", scratch, "--out", str(out), *catalogue],
                       check=True, cwd=PROJECT_ROOT)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"Readings failed: {error}. Last published readings preserved.", file=sys.stderr)
        sys.exit(1)
    finally:
        timing.finish()
