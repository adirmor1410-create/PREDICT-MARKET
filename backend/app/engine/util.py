"""Shared numeric helpers for the engine."""
from __future__ import annotations

import math


def round_price(x: float) -> float:
    """Round a price to a sensible number of decimals for its magnitude.

    Stocks (>= $1) keep 2 decimals; low-priced crypto (SHIB, PEPE, …) keep
    enough decimals to stay meaningful instead of collapsing to $0.00.
    """
    if x is None or not math.isfinite(x):
        return 0.0
    ax = abs(x)
    if ax >= 1:
        return round(x, 2)
    if ax >= 0.01:
        return round(x, 4)
    if ax >= 0.0001:
        return round(x, 6)
    return round(x, 10)


def price_decimals(x: float) -> int:
    """How many decimals a price of this magnitude should display."""
    ax = abs(x or 0.0)
    if ax >= 1:
        return 2
    if ax >= 0.01:
        return 4
    if ax >= 0.0001:
        return 6
    return 10
