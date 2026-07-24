"""Directional signal builder: breakout -> BUY, breakdown -> SELL, with correct
level ordering, confidence, reasons, and a stable de-dupe key."""
import numpy as np
import pandas as pd
import pytest

from backend.app.config import load_config
from backend.app.data.provider import MarketDataProvider
from backend.app.engine.analyzer import analyze_ticker

CFG = load_config()


def _frame(closes, vols, freq="B", spread=0.004):
    closes = np.asarray(closes, float)
    n = len(closes)
    o = np.concatenate([[closes[0]], closes[:-1]])
    return pd.DataFrame(
        {"open": o, "high": np.maximum(o, closes) * (1 + spread),
         "low": np.minimum(o, closes) * (1 - spread), "close": closes,
         "volume": np.asarray(vols, float)},
        index=pd.date_range(end="2026-07-17", periods=n, freq=freq),
    )


def _resample_weekly(df):
    return (df.resample("W-FRI")
            .agg(open=("open", "first"), high=("high", "max"), low=("low", "min"),
                 close=("close", "last"), volume=("volume", "sum")).dropna())


class BreakoutProvider(MarketDataProvider):
    def fetch(self, s, tf, force=False):
        if s == "^VIX":
            return _frame(np.full(60, 16.0), np.zeros(60))
        if s in ("SPY", "QQQ"):
            return _frame(400 * (1.002 ** np.arange(260)), np.full(260, 1e6))
        n = 300
        trend = 50 * (1.004 ** np.arange(n - 30))
        rng = np.random.default_rng(5)
        box = trend[-1] * (1 + rng.normal(0, 0.0015, 29))
        closes = np.concatenate([trend, box, [trend[-1] * 1.05]])
        v = np.full(len(closes), 1e6)
        v[-1] = 3e6
        df = _frame(closes, v, freq="4h" if tf == "4h" else "B")
        return _resample_weekly(df) if tf == "weekly" else df


class BreakdownProvider(BreakoutProvider):
    def fetch(self, s, tf, force=False):
        if s in ("^VIX", "SPY", "QQQ"):
            return super().fetch(s, tf, force)
        n = 300
        trend = 200 * (0.997 ** np.arange(n - 30))
        rng = np.random.default_rng(7)
        box = trend[-1] * (1 + rng.normal(0, 0.0015, 29))
        closes = np.concatenate([trend, box, [trend[-1] * 0.93]])
        v = np.full(len(closes), 1e6)
        v[-1] = 2.5e6
        df = _frame(closes, v, freq="4h" if tf == "4h" else "B")
        return _resample_weekly(df) if tf == "weekly" else df


class InsideBoxProvider(BreakoutProvider):
    def fetch(self, s, tf, force=False):
        if s in ("^VIX", "SPY", "QQQ"):
            return super().fetch(s, tf, force)
        n = 300
        trend = 50 * (1.004 ** np.arange(n - 30))
        rng = np.random.default_rng(9)
        box = trend[-1] * (1 + rng.normal(0, 0.0015, 30))
        closes = np.concatenate([trend, box])
        v = np.full(len(closes), 1e6)
        df = _frame(closes, v, freq="4h" if tf == "4h" else "B")
        return _resample_weekly(df) if tf == "weekly" else df


def test_breakout_produces_buy_with_correct_ordering():
    sig = analyze_ticker("BTC-USD", BreakoutProvider(), CFG, asset_type="crypto")["signal"]
    assert sig is not None
    assert sig["event"] == "breakout"
    assert sig["action"] == "BUY"
    # SL below the entry band, TP above it
    assert sig["stop_loss"] < sig["entry_low"] <= sig["entry_high"] < sig["take_profit"]
    assert 0 <= sig["confidence"] <= 100
    assert sig["reasons"]
    assert sig["dedupe_key"].startswith("BTC-USD:BUY:")


def test_breakdown_produces_sell_with_correct_ordering():
    sig = analyze_ticker("BTC-USD", BreakdownProvider(), CFG, asset_type="crypto")["signal"]
    assert sig is not None
    assert sig["event"] == "breakdown"
    assert sig["action"] == "SELL"
    # For a short: TP below the entry band, SL above it
    assert sig["take_profit"] < sig["entry_low"] <= sig["entry_high"] < sig["stop_loss"]
    assert 0 <= sig["confidence"] <= 100
    assert any("box floor" in r for r in sig["reasons"])
    assert sig["dedupe_key"].startswith("BTC-USD:SELL:")


def test_inside_box_has_no_event_signal():
    result = analyze_ticker("BTC-USD", InsideBoxProvider(), CFG, asset_type="crypto")
    assert result["signal"] is None


def test_entry_band_never_overlaps_stop():
    for prov in (BreakoutProvider(), BreakdownProvider()):
        sig = analyze_ticker("BTC-USD", prov, CFG, asset_type="crypto")["signal"]
        lo, hi, sl = sig["entry_low"], sig["entry_high"], sig["stop_loss"]
        if sig["action"] == "BUY":
            assert sl < lo
        else:
            assert sl > hi


def test_dedupe_key_stable_across_calls():
    a = analyze_ticker("BTC-USD", BreakoutProvider(), CFG, asset_type="crypto")["signal"]
    b = analyze_ticker("BTC-USD", BreakoutProvider(), CFG, asset_type="crypto")["signal"]
    assert a["dedupe_key"] == b["dedupe_key"]


# --- signal quality breakdown (#10) --------------------------------------

def test_buy_signal_has_quality_breakdown():
    sig = analyze_ticker("BTC-USD", BreakoutProvider(), CFG, asset_type="crypto")["signal"]
    q = sig["quality"]
    assert q, "expected a non-empty quality breakdown"
    labels = {item["label"] for item in q}
    # bullish factors should be present
    assert {"Trend", "Volume", "Breakout"} <= labels
    for item in q:
        assert "points" in item and isinstance(item["points"], (int, float))


def test_sell_signal_has_bearish_breakdown():
    sig = analyze_ticker("BTC-USD", BreakdownProvider(), CFG, asset_type="crypto")["signal"]
    q = sig["quality"]
    assert q
    labels = {item["label"] for item in q}
    assert "Breakdown" in labels


def test_quality_breakdown_helper_signs_and_order():
    from backend.app.engine.scoring import ConfidenceBreakdown, quality_breakdown

    cb = ConfidenceBreakdown(
        sub_scores={"mtf_alignment": 100.0, "rvol": 50.0, "breakout_speed": 80.0,
                    "rsi": 60.0, "macd": 40.0},
        weights={"mtf_alignment": 0.30, "rvol": 0.20, "breakout_speed": 0.20,
                 "rsi": 0.15, "macd": 0.15},
        weighted_total=0.0, context_adjustment=5.0, final_score=0.0,
    )
    items = quality_breakdown(cb, earnings_penalty=15.0)
    by_label = {i["label"]: i["points"] for i in items}
    assert by_label["Trend"] == 30.0          # 100 * 0.30
    assert by_label["Market Context"] == 5.0
    assert by_label["Earnings Risk"] == -15.0  # penalty is negative
    # weighted factors are sorted high -> low before the flat adjustments
    weighted = [i["points"] for i in items if i["factor"]
                in ("mtf_alignment", "rvol", "breakout_speed", "rsi", "macd")]
    assert weighted == sorted(weighted, reverse=True)
