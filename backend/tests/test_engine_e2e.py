"""End-to-end engine test with a hand-built 'perfect setup' scenario: a clear
uptrend, a tight Darvas box, and a high-volume closing breakout must yield a
high score and a Buy/Strong Buy; the mirrored breakdown must yield Sell."""
import numpy as np
import pandas as pd
import pytest

from backend.app.config import load_config
from backend.app.data.provider import MarketDataProvider
from backend.app.engine.analyzer import analyze_ticker

CFG = load_config()


def _frame(closes, volumes, freq="B", spread=0.004):
    closes = np.asarray(closes, dtype=float)
    n = len(closes)
    opens = np.concatenate([[closes[0]], closes[:-1]])
    highs = np.maximum(opens, closes) * (1 + spread)
    lows = np.minimum(opens, closes) * (1 - spread)
    idx = pd.date_range(end="2026-07-17", periods=n, freq=freq)
    return pd.DataFrame(
        {"open": opens, "high": highs, "low": lows, "close": closes,
         "volume": np.asarray(volumes, dtype=float)},
        index=idx,
    )


def _uptrend_with_box_breakout(n=300, base=50.0):
    """Steady uptrend, then a ~25-bar flat box, then a breakout candle on 3x volume."""
    trend = base * (1.004 ** np.arange(n - 30))
    box_level = trend[-1]
    rng = np.random.default_rng(42)
    box = box_level * (1 + rng.normal(0, 0.0015, 29))
    breakout_close = box_level * 1.05
    closes = np.concatenate([trend, box, [breakout_close]])
    volumes = np.full(len(closes), 1e6)
    volumes[-1] = 3e6
    return closes, volumes


def _downtrend_with_breakdown(n=300, base=200.0):
    trend = base * (0.997 ** np.arange(n - 30))
    box_level = trend[-1]
    rng = np.random.default_rng(43)
    box = box_level * (1 + rng.normal(0, 0.0015, 29))
    closes = np.concatenate([trend, box, [box_level * 0.93]])
    volumes = np.full(len(closes), 1e6)
    volumes[-1] = 2.5e6
    return closes, volumes


class ScenarioProvider(MarketDataProvider):
    """Serves the engineered ticker plus supportive SPY/QQQ/VIX context."""

    def __init__(self, bullish=True):
        self.bullish = bullish

    def fetch(self, symbol, timeframe, force=False):
        if symbol == "^VIX":
            level = 16.0 if self.bullish else 33.0
            closes = np.full(60, level)
            return _frame(closes, np.zeros(60))
        if symbol in ("SPY", "QQQ"):
            n = 260
            closes = (
                400 * (1.002 ** np.arange(n)) if self.bullish else 400 * (0.998 ** np.arange(n))
            )
            return _frame(closes, np.full(n, 1e6))
        if self.bullish:
            closes, volumes = _uptrend_with_box_breakout()
        else:
            closes, volumes = _downtrend_with_breakdown()
        if timeframe == "weekly":
            df = _frame(closes, volumes)
            return (
                df.resample("W-FRI")
                .agg(open=("open", "first"), high=("high", "max"), low=("low", "min"),
                     close=("close", "last"), volume=("volume", "sum"))
                .dropna()
            )
        if timeframe == "4h":
            return _frame(closes, volumes, freq="4h")
        return _frame(closes, volumes)


def test_perfect_setup_scores_high_and_buys():
    result = analyze_ticker("TEST", ScenarioProvider(bullish=True), CFG)
    assert result["math"]["breakout"]["daily"]["status"] == "breakout"
    assert result["math"]["trend"]["aligned_long"]
    assert result["math"]["alignment"]["full"]
    assert result["math"]["rvol"] == pytest.approx(3.0, rel=0.1)
    assert result["confidence_score"] >= 75
    assert result["recommendation"] == "Strong Buy"

    risk = result["risk"]
    assert risk["valid"]
    assert risk["stop"] < risk["entry"] < risk["target"]
    assert risk["reward_risk"] >= CFG["risk_reward_min"]
    assert risk["shares"] >= 0

    # Explanation carries the actual computed values (auditable template).
    assert "Strong Buy" in result["explanation"]
    assert "Darvas box" in result["explanation"]


def test_breakdown_scenario_sells():
    result = analyze_ticker("TEST", ScenarioProvider(bullish=False), CFG)
    assert result["recommendation"] == "Sell"
    assert result["confidence_score"] < 50


def test_engine_is_deterministic():
    a = analyze_ticker("TEST", ScenarioProvider(True), CFG)
    b = analyze_ticker("TEST", ScenarioProvider(True), CFG)
    assert a == b
