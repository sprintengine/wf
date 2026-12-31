# The forecast jobs on Home Compute

[Home Compute](https://github.com/sprintengine/home-compute)'s hosted control plane
(`hc-core` and `hc-web` on Cloudflare) schedules every forecast job and runs each in a
Cloudflare Container, from the released worker image. Each run is published to the R2
bucket, and visitors only ever read the bucket: if the jobs stop, the site keeps serving
the last forecasts. No job needs a computer of anyone's, and nor does looking after them:
the *Forecast jobs* workflow shows them, updates them and starts them
(docs/RELEASES.md, "The forecast jobs").

`home-compute.json` is the timetable the control plane imports. `deploy/schedules.py`
generates it from `deploy/local/jobs.toml`: edit the TOML, then rerun the script. A
changed timetable reaches the plane by an import, from a Home Compute checkout, dry run
first:

```sh
home-compute cloud import ../wf/deploy/home-compute/home-compute.json --preset wingfoil --dry-run
```

The `wingfoil` preset says where the jobs run, their secrets and their stale alerts.
Edits made on the dashboard are kept unless you pass `--force`.

**A job argument the pinned image does not know fails every run at once.** The worker
parses its arguments strictly, so a timetable that passes a new flag must not reach the
plane before the jobs run the release that carries it.

## What a slot costs

Every forecast importer except tides and sea temperature first reads the run the
bucket already serves and exits at once if its source has nothing newer
(`readsPublishedRun` in `force5/ingest/registry.py`), so ECMWF's 10:20 retry after
its 08:20 slot has published, or a SWAN slot that finds the same day's run, costs a
listing, not an import.

A daylight-gated slot outside the riding window (`--daylight-only`,
`force5/ingest/daylight.py`) costs less still: the worker exits before it reads the
bucket, with a `forecast_unchanged` event whose `reason` is `dark`, so the run counts as
`unchanged`. No job in the shipped timetable uses the gate now: HARMONIE runs at 05:35,
08:35, 11:35, 16:35, 19:35 and 23:35 UTC and fetches at each. A fetching HARMONIE slot
is ~826 MB and about 3½ minutes.

## What a job uses

Every job's event now carries `resources`: its CPU seconds and the peak resident
memory of the worker and its adapter (docs/LIVE_FORECAST_PIPELINE.md, "Where a job's
time goes"), so the Home Compute log shows what each run really took. The ceilings
come from measuring each enabled job on 11 October 2026, natively on macOS with the
repository's `.venv` and a scratch `FORCE5_WORK_DIR`, never with a bucket:

| Job | Ceiling | Peak, MB | CPU s | How it was measured |
| --- | --- | --- | --- | --- |
| `gfs-wave` | 1 GB | 360 | 2.5 | a live run, local output only |
| `ecmwf-wave` | 1 GB | 350 | 38 | three live 85-step runs in the worker image under `--cpus 0.25 --memory 1g`, local output only (4 November 2026): adapter 269-276, worker 48 without the S3 client; 154-157 s, 330 MB downloaded, 325 MB on disk. Its first Cloudflare run, publishing: 280 + 81 = 361 MB, 117 s |
| `gfs-weather` | 1 GB | 355 | 7 | a live 384 h run, local output only (22 October 2026) |
| `ecmwf-weather` | 1 GB | 270 | 9 | the whole cached 2026123100 run, 85 steps, natively on Linux (31 December 2026): 198 for the adapter and 72 for the worker. 200 MB downloaded. Not yet measured in the image |
| `icon-eu` | 1 GB | 335 | 16 | 73 hourly frames decoded from cached GRIB (*) |
| `ecmwf` | 1 GB | 510 | 20 | the North Atlantic crop (30 December 2026): the whole cached 2026123000 run, 85 frames, natively on Linux; 460 for the adapter and about 48 for the worker. Not yet measured in the image |
| `harmonie` | 1 GB | 290 | 5 | 61 hourly frames from cached GRIB (*); two whole files downloaded at once peaked at 171 |
| `gfs` | 512 MB | 230 | 2 | a live run |
| `icon-eu-weather` | 512 MB | 225 | 13 | a cached run, 25 steps (three-hourly, as scheduled then; hourly since 24 October 2026 is 73 steps and not yet measured) |
| `verify` | 512 MB | 225 | 23 | a 30-day archive made from today's archived runs |
| `mi-swan` | 512 MB | 190 | 4 | a live run; again with its three-hourly wave-height frames (7 November 2026), local output only: adapter 182, worker 66, 53 s, 23 MB downloaded |
| `ibi-wave` | 1 GB | 290 | 3 | a live read of the 216 hours then published of the 4 November 2026 run (its second half had not landed), local output only; 186 MB for the adapter in the image. A whole 240-hour run is still to be measured |
| `met-office-wave` | 1 GB | 390 | 5 | a live run, local output only (4 November 2026); in the image at a quarter of a CPU under a 1 GiB limit, 263 MB for the adapter and 47 for the worker |
| `currents` | 512 MB | 240 | 4 | a live run (22 October 2026) |
| `blend` | 512 MB | 185 | 0.4 | the site's current runs, read over public HTTPS; includes Node |
| `wave-blend` (in the `blend` job) | 512 MB | 225 | 0.2 | not yet measured in the image: the worker's 72 MB plus Node's 148 MB peak over a full-size synthetic run, natively (4 November 2026) |
| `forecast-archive` | 512 MB | 140 | 1.4 | archiving four new runs at once from that copy |
| `tides`, `sea-temperature`, `wind-obs` | 512 MB | 135 | 0.2-0.4 | live runs |
| `warnings` | 512 MB | 135 | 0.1 | the adapter's 62 MB measured natively on a live run (25 October 2026), plus the worker |
| `water-quality` | 512 MB | 155 | 0.3 | the adapter's 80 MB measured natively on a live run (27 October 2026), most of it pyproj, plus the worker |
| `prune` (bucket sweep) | 512 MB | under 100 | - | the local sweep; the bucket listing adds little |

The peak is the worker with its S3 client (72 MB) plus the adapter's own peak, which
is what a container holds while the adapter runs; the worker's later upload phase
peaked lower (HARMONIE 172, ICON-EU 207 MB). (*) The cache held every third hour, so
the hours between were copies with their step rewritten: the same work as a real run
without downloading 785 MB of HARMONIE. macOS figures; the same adapters in the
worker image read 10-25% lower (HARMONIE 180, ICON-EU
201, ECMWF 211 MB) and each finished under a 384 MB limit. Docker adds nothing to
speak of: a sea-temperature container peaked at 55 MB in its cgroup. A container's
cgroup also counts the page cache of the files it reads and writes, but Linux
reclaims that at the limit instead of killing the job (ECMWF under 384 MB met the
limit 248 times, with no OOM kill).

The ceilings (`RESOURCES` in `deploy/schedules.py`) are at least twice those peaks,
and every enabled job fits Cloudflare's `basic` container (1/4 vCPU, 1 GiB, 4 GB).
`deploy/schedules.py --set` refuses one below 1.5 times a job's measured peak, because a
job killed for memory stops its model updating without saying why. After a change
that may make a job bigger, check the `resources` in its next events before lowering
anything. The retired models were never measured and keep 4 GB, more than
that container has: measure one before enabling it.
ECMWF waves, the one brought back so far, were measured first.
