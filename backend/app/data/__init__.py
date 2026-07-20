"""Data layer: provider registry + factory."""
from __future__ import annotations

import os

from .provider import CachedProvider, DataUnavailableError, MarketDataProvider


def make_provider(cfg: dict) -> MarketDataProvider:
    """Build the configured provider wrapped in the TTL/SQLite cache.

    Provider is chosen by env DATA_PROVIDER, falling back to data.provider in
    config.yaml. 'synthetic' runs fully offline (demo/tests).
    """
    name = (os.environ.get("DATA_PROVIDER") or cfg["data"].get("provider", "yfinance")).lower()
    if name == "synthetic":
        from .synthetic_provider import SyntheticProvider

        inner: MarketDataProvider = SyntheticProvider()
    elif name == "yfinance":
        from .yfinance_provider import YFinanceProvider

        inner = YFinanceProvider(cfg)
    else:
        raise ValueError(f"unknown data provider: {name!r} (expected 'yfinance' or 'synthetic')")
    return CachedProvider(inner, cfg)


__all__ = ["make_provider", "MarketDataProvider", "CachedProvider", "DataUnavailableError"]
