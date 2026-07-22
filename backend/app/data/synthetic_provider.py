"""Deterministic synthetic data provider — offline demo mode and tests.

Generates reproducible OHLCV per symbol (seeded by the symbol name), with
box-consolidation / breakout phases so the engine has real structure to find.
No network access needed. Same symbol always yields the same candles.
"""
from __future__ import annotations

import time
import zlib

import numpy as np
import pandas as pd

from .provider import MarketDataProvider

BARS = {"daily": 500, "weekly": 260, "4h": 350}
FREQ = {"daily": "B", "weekly": "W-FRI", "4h": "4h"}


class SyntheticProvider(MarketDataProvider):
    def live_price(self, symbol: str):
        """Simulated 'live' tick: last daily close nudged by a bounded
        oscillation that moves over wall-clock time, so offline/demo mode
        still shows a ticking chart instead of a frozen number.

        Deterministic per (symbol, 5s window) — same window always yields the
        same price (repeatable), but each new window ticks smoothly (a sine
        wave, so it never drifts away and gets stuck at a clamp) plus a small
        per-window jitter so it isn't perfectly periodic.
        """
        df = self.fetch(symbol, "daily")
        if df.empty:
            return None
        last = float(df["close"].iloc[-1])
        seed = zlib.crc32(symbol.upper().encode()) & 0xFFFFFFFF

        phase = np.random.default_rng(seed).uniform(0, 2 * np.pi)
        period_windows = 24 + (seed % 37)      # each symbol oscillates on its own cycle
        amplitude = 0.006 + (seed % 100) / 100 * 0.006   # 0.6%-1.2% swing

        window = int(time.time() // 5)
        smooth = amplitude * np.sin(2 * np.pi * window / period_windows + phase)
        jitter_seed = (seed ^ (window * 2654435761)) & 0xFFFFFFFF
        jitter = np.random.default_rng(jitter_seed).uniform(-1, 1) * 0.0015

        return round(last * (1 + smooth + jitter), 6)

    def next_earnings(self, symbol: str):
        """Deterministic fake earnings date: some symbols report soon, some far
        out, some have no known date — so the earnings guard is demoable."""
        import datetime as dt

        seed = zlib.crc32(symbol.upper().encode()) & 0xFFFFFFFF
        bucket = (seed >> 8) % 3
        if bucket == 0:
            return None
        days_out = 2 + (seed % 40)  # 2..41 days from today
        return dt.date.today() + dt.timedelta(days=int(days_out))

    def fetch(self, symbol: str, timeframe: str, force: bool = False) -> pd.DataFrame:
        symbol = symbol.upper()
        n = BARS[timeframe]
        seed = zlib.crc32(f"{symbol}".encode()) & 0xFFFFFFFF
        rng = np.random.default_rng(seed)

        if symbol == "^VIX":
            return self._vix(rng, n, timeframe)

        # Scenario by symbol hash: most symbols trend up with box/breakout
        # structure; some chop sideways; some trend down.
        bucket = seed % 10
        if symbol in ("SPY", "QQQ") or bucket < 6:
            drift = 0.0008
        elif bucket < 8:
            drift = 0.0
        else:
            drift = -0.0012

        base = 20.0 + (seed % 400)
        closes = np.empty(n)
        price = base
        phase_left = 0
        in_box = False
        box_center = price
        for i in range(n):
            if phase_left <= 0:
                in_box = not in_box
                phase_left = int(rng.integers(15, 40)) if in_box else int(rng.integers(8, 20))
                box_center = price
            if in_box:
                # mean-reverting consolidation: a Darvas box
                price += (box_center - price) * 0.3 + price * rng.normal(0, 0.006)
            else:
                # trending phase (breakout leg)
                price *= 1 + drift * 4 + rng.normal(0, 0.012)
            price = max(price, 1.0)
            closes[i] = price
            phase_left -= 1

        opens = np.concatenate([[closes[0]], closes[:-1]]) * (1 + rng.normal(0, 0.002, n))
        spread = np.abs(rng.normal(0, 0.008, n)) * closes
        highs = np.maximum(opens, closes) + spread
        lows = np.minimum(opens, closes) - spread
        base_vol = 1e6 * (1 + (seed % 7))
        volume = base_vol * np.exp(rng.normal(0, 0.35, n))
        # Volume expands on big up moves so breakouts carry RVOL.
        rets = np.diff(closes, prepend=closes[0]) / closes
        volume *= 1 + np.clip(rets * 40, 0, 3)

        index = pd.date_range(
            end=pd.Timestamp.now("UTC").floor("D").tz_localize(None), periods=n, freq=FREQ[timeframe]
        )
        return pd.DataFrame(
            {"open": opens, "high": highs, "low": lows, "close": closes, "volume": volume},
            index=index,
        )

    def _vix(self, rng: np.random.Generator, n: int, timeframe: str) -> pd.DataFrame:
        level = 18 + np.cumsum(rng.normal(0, 0.5, n))
        level = 14 + np.abs(level - level.mean()) % 20  # keep in a plausible 14-34 band
        index = pd.date_range(
            end=pd.Timestamp.now("UTC").floor("D").tz_localize(None), periods=n, freq=FREQ[timeframe]
        )
        return pd.DataFrame(
            {
                "open": level, "high": level * 1.03, "low": level * 0.97,
                "close": level, "volume": np.zeros(n),
            },
            index=index,
        )
