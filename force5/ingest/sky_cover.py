"""Cloud as it is seen: how much of the sky's light a model's cloud layers take.

A model's total cloud counts a veil of thin high cloud as full cover: a day of
cirrus, which a rider calls sunny, reads 100 %. So the site's cloud is made from
the three layers instead, each at the share of its cover that dulls the day
(`WEIGHTS`): low cloud whole, medium cloud nearly whole, high cloud half. The
layers are taken to overlap at random, as the total never is when one of them
is overcast, so an overcast low layer is still 100 %.

Checked on three months of hourly forecasts for Dublin and Cork airports
against their own cloud reports (docs/LIVE_FORECAST_PIPELINE.md, "The weather
mix"). The browser's half is force5/src/weatherMix.ts `seenCloud`; both are held
to tests/fixtures/sky-cover.json.
"""
import numpy as np

WEIGHTS = {"clcl": 1.0, "clcm": 0.9, "clch": 0.5}
NOTE = ("The frames' clct is the cloud as it is seen, not the model's total: 1 − (1 − low) × "
        "(1 − 0.9 × medium) × (1 − 0.5 × high), so thin high cloud counts for half. The spot "
        "series keep the model's own total and its three layers.")


def seen_cloud(low, medium, high):
    """Whole per cent per cell from the three layers' per cent."""
    clear = np.ones(len(low))
    for values, weight in zip((low, medium, high), WEIGHTS.values()):
        clear *= 1 - weight * np.asarray(values, dtype=float) / 100
    # Halves round up, as JavaScript's Math.round does.
    return [int(value) for value in np.floor(100 * (1 - clear) + 0.5 + 1e-9)]
