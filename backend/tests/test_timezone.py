"""Regression tests for the tz-naive/tz-aware mismatch that made the backtest
harness fail with live yfinance data (tz-aware intraday, tz-naive daily)."""
import sys
from pathlib import Path

import pandas as pd

from backend.app.data.provider import normalize_ohlcv

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from backtest.backtest import ReplayProvider  # noqa: E402


def _frame(periods, tz, freq="D"):
    idx = pd.date_range("2024-01-01", periods=periods, freq=freq, tz=tz)
    return pd.DataFrame(
        {"open": 1.0, "high": 1.0, "low": 1.0, "close": 1.0, "volume": 1.0},
        index=idx,
    )


def test_normalize_strips_timezone():
    aware = _frame(10, tz="America/New_York")
    assert aware.index.tz is not None
    out = normalize_ohlcv(aware)
    assert out.index.tz is None


def test_replay_provider_slices_mixed_tz_without_error():
    # Daily tz-naive, 4H tz-aware — the exact live-data shape that crashed.
    frames = {
        ("AAPL", "daily"): _frame(300, tz=None, freq="D"),
        ("AAPL", "4h"): _frame(300, tz="America/New_York", freq="4h"),
    }
    provider = ReplayProvider(frames)
    provider.cutoff = frames[("AAPL", "daily")].index[200]  # tz-naive cutoff
    # Must not raise "Cannot compare tz-naive and tz-aware".
    daily = provider.fetch("AAPL", "daily")
    intraday = provider.fetch("AAPL", "4h")
    assert daily.index.tz is None
    assert intraday.index.tz is None
    assert len(daily) == 201
    assert len(intraday) > 0
