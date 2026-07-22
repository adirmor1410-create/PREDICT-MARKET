"""Regression coverage for the synthetic provider's simulated live tick.

An earlier version used an unbounded cumulative random walk clamped to
+/-2%; the walk grew past the clamp almost immediately and got stuck pinned
at the ceiling for long stretches of wall-clock time, so the chart's 'live'
badge appeared frozen. The fix is a bounded sine oscillation + small jitter
that changes every 5s window without ever saturating.
"""
from __future__ import annotations

from unittest.mock import patch

from backend.app.data.synthetic_provider import SyntheticProvider


def _price_at(provider: SyntheticProvider, symbol: str, fake_time: float) -> float:
    with patch("backend.app.data.synthetic_provider.time.time", return_value=fake_time):
        return provider.live_price(symbol)


def test_live_price_changes_between_consecutive_5s_windows():
    provider = SyntheticProvider()
    base = 1_800_000_000.0  # arbitrary epoch far from any real boundary
    prices = [_price_at(provider, "AAPL", base + i * 5.0) for i in range(20)]
    # Every consecutive window must differ — it must never look "frozen".
    changed = sum(1 for a, b in zip(prices, prices[1:]) if a != b)
    assert changed == len(prices) - 1


def test_live_price_deterministic_within_same_window():
    provider = SyntheticProvider()
    t = 1_800_000_012.3
    a = _price_at(provider, "AAPL", t)
    b = _price_at(provider, "AAPL", t + 1.0)  # same floor(t/5) window
    assert a == b


def test_live_price_never_saturates_over_a_long_span():
    """The old bug pinned the price at exactly +/-2% for long stretches.
    Over many windows, the tick should explore a range well inside that."""
    provider = SyntheticProvider()
    df = provider.fetch("AAPL", "daily")
    last = float(df["close"].iloc[-1])
    base = 1_800_000_000.0
    prices = [_price_at(provider, "AAPL", base + i * 5.0) for i in range(300)]
    max_dev = max(abs(p - last) / last for p in prices)
    at_ceiling = sum(1 for p in prices if abs(abs(p - last) / last - 0.02) < 1e-9)
    assert max_dev < 0.02          # never actually hits the old hard clamp
    assert at_ceiling == 0         # never pinned at a saturation point


def test_live_price_bounded_and_positive():
    provider = SyntheticProvider()
    df = provider.fetch("ETH-USD", "daily")
    last = float(df["close"].iloc[-1])
    for i in range(50):
        p = _price_at(provider, "ETH-USD", 1_800_000_000.0 + i * 5.0)
        assert p > 0
        assert abs(p - last) / last < 0.02


def test_live_price_different_symbols_dont_move_in_lockstep():
    provider = SyntheticProvider()
    t = 1_800_000_050.0
    a = _price_at(provider, "AAPL", t)
    b = _price_at(provider, "MSFT", t)
    # Different underlying prices/phases — extremely unlikely to collide.
    assert (a, b) != (a, a)


def test_live_price_empty_history_returns_none():
    provider = SyntheticProvider()
    with patch.object(provider, "fetch") as fetch:
        import pandas as pd

        fetch.return_value = pd.DataFrame(columns=["open", "high", "low", "close", "volume"])
        assert provider.live_price("AAPL") is None
