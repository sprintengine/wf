"""Copernicus Marine's record stores, read over plain HTTPS: no toolbox, no account.

The Marine Data Store's catalogue names each dataset's stores, and the stores are
public objects: consolidated zarr v2, the same ones the Copernicus Marine Toolbox
reads. force5/ingest/fetch_ibi_wave.py reads the forecast's the same way; this is the
little the climate build needs, without the forecast worker's packages.
"""
import itertools
import json
import math
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

import numpy as np

CONFIG = "https://stac.marine.copernicus.eu/clients-config-v1"
TIMEOUT = (15, 90)
ATTEMPTS = 5
_local = threading.local()


def get(url, missing_ok=False):
    """Bytes of one public object, retried; None for a missing one when allowed."""
    import requests  # here, so the tests need numpy only
    if not hasattr(_local, "session"):
        _local.session = requests.Session()
    for attempt in range(ATTEMPTS):
        try:
            r = _local.session.get(url, timeout=TIMEOUT)
            if r.status_code in (403, 404) and missing_ok:
                return None
            r.raise_for_status()
            return r.content
        except Exception:
            if attempt == ATTEMPTS - 1:
                raise
            time.sleep(2 ** attempt)


def store(product, dataset, asset):
    """The address of one of a dataset's stores ("geoChunked", "static"), in its newest version."""
    root = json.loads(get(CONFIG))["catalogues"][0]["stacRoot"]
    links = json.loads(get(f"{root}{product}/product.stac.json"))["links"]
    items = sorted(x["href"] for x in links
                   if x.get("rel") == "item" and re.match(rf"{re.escape(dataset)}_\d{{6}}", x["href"]))
    if not items:
        raise ValueError(f"{dataset} is no longer in the catalogue under {product}")
    return json.loads(get(f"{root}{product}/{items[-1]}"))["assets"][asset]["href"]


def epoch_seconds(values, units):
    """A CF time axis ("seconds since 1990-01-01") as unix seconds."""
    match = re.match(r"(seconds|minutes|hours|days) since (\d{4}-\d{2}-\d{2})(?:[T ]00:00(?::00)?)?(?:Z|\+00:00)?$", units)
    if not match:
        raise ValueError(f"Unreadable time units {units!r}")
    step = {"seconds": 1, "minutes": 60, "hours": 3600, "days": 86400}[match[1]]
    start = datetime.fromisoformat(match[2]).replace(tzinfo=timezone.utc).timestamp()
    return np.round(np.asarray(values, float) * step + start).astype(np.int64)


class Store:
    def __init__(self, url):
        self.url = url.rstrip("/")
        self.meta = json.loads(get(f"{self.url}/.zmetadata"))["metadata"]

    def axis(self, name):
        values = self.read(name, [(0, self.meta[f"{name}/.zarray"]["shape"][0])])
        return epoch_seconds(values, self.meta[f"{name}/.zattrs"]["units"]) if name == "time" else values

    def chunk(self, name, index):
        import numcodecs
        layout = self.meta[f"{name}/.zarray"]
        key = (layout.get("dimension_separator") or ".").join(map(str, index))
        body = get(f"{self.url}/{name}/{key}", missing_ok=True)
        if body is None:
            return None  # a chunk the store does not hold is all fill
        if layout["compressor"]:
            body = numcodecs.get_codec(layout["compressor"]).decode(body)
        return np.frombuffer(body, dtype=layout["dtype"]).reshape(layout["chunks"])

    def read(self, name, ranges, workers=8):
        """The array over `ranges` ([start, stop) in each dimension) as floats, NaN where unset."""
        layout, attrs = self.meta[f"{name}/.zarray"], self.meta.get(f"{name}/.zattrs", {})
        if layout["zarr_format"] != 2 or layout.get("filters") or layout["order"] != "C":
            raise ValueError(f"{name}: a store layout this does not read")
        if len(ranges) != len(layout["shape"]) or any(not 0 <= a < b <= n for (a, b), n in zip(ranges, layout["shape"])):
            raise ValueError(f"{name}: {ranges} lies outside its shape {layout['shape']}")
        chunks = layout["chunks"]
        out = np.full([b - a for a, b in ranges], np.nan)
        wanted = list(itertools.product(*[range(a // c, (b - 1) // c + 1) for (a, b), c in zip(ranges, chunks)]))
        with ThreadPoolExecutor(min(workers, len(wanted))) as pool:
            for index, raw in zip(wanted, pool.map(lambda i: self.chunk(name, i), wanted)):
                if raw is None:
                    continue
                source, target = [], []
                for (a, b), c, i in zip(ranges, chunks, index):
                    low, high = max(a, i * c), min(b, (i + 1) * c)
                    source.append(slice(low - i * c, high - i * c))
                    target.append(slice(low - a, high - a))
                part = raw[tuple(source)]
                values = part.astype(float)
                for fill in (layout.get("fill_value"), attrs.get("_FillValue")):
                    if fill is not None and not (isinstance(fill, str) or math.isnan(fill)):
                        values[part == fill] = np.nan
                out[tuple(target)] = values * attrs.get("scale_factor", 1.0) + attrs.get("add_offset", 0.0)
        return out


def seconds(text):
    return int(datetime.fromisoformat(text).replace(tzinfo=timezone.utc).timestamp())


def inside(axis, low, high):
    """[start, stop) of an ascending axis's values from low to high, both included."""
    return int(np.searchsorted(axis, low, "left")), int(np.searchsorted(axis, high, "right"))
