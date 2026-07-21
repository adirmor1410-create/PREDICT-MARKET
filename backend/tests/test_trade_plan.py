"""Trade-plan features: order type (market/limit), TP/SL levels, profit:loss
ratio, dollar profit vs loss, and leverage identification."""
import numpy as np
import pandas as pd
import pytest

from backend.app.config import load_config
from backend.app.data.provider import MarketDataProvider
from backend.app.engine.analyzer import analyze_ticker
from backend.app.engine.risk import build_risk_plan

CFG = load_config()


# --- build_risk_plan directly --------------------------------------------

def test_market_order_plan_money_and_ratio():
    # Tight box so the box-floor stop is used: entry 100, floor 99, ATR 1,
    # atr_multiplier 1 -> stop 98, risk 2, target 104.
    plan = build_risk_plan(
        100.0, 99.0, 1.0, CFG, account_equity=10_000, risk_pct=1.0,
        order_type="market", entry_note="fresh breakout", asset_type="stock",
    )
    assert plan.order_type == "market"
    assert plan.stop_loss == plan.stop == 98.0
    assert plan.take_profit == plan.target == pytest.approx(100 + 2 * CFG["target_r_multiple"])
    assert plan.reward_risk == pytest.approx(2.0)
    assert plan.profit_loss_ratio == "1 : 2.0"
    # 50 shares * $2 risk = $100 loss; profit = 50 * $4 = $200 => 2:1
    assert plan.potential_loss == pytest.approx(100.0)
    assert plan.potential_profit == pytest.approx(200.0)
    assert plan.potential_profit == pytest.approx(plan.potential_loss * plan.reward_risk)


def test_tall_box_risk_is_capped():
    """Regression: a tall box must not produce an absurdly wide stop/target.
    Entering near a tall box top, the stop is capped at max_risk_atr from entry."""
    entry = 102_000.0
    plan = build_risk_plan(
        entry, 92_000.0, 2_500.0, CFG, account_equity=10_000, risk_pct=1.0,
        order_type="market", asset_type="crypto", fractional=True,
    )
    risk_pct = (entry - plan.stop) / entry * 100
    assert risk_pct < 9.0                 # was ~15% before the cap
    assert "cap" in plan.stop_basis.lower()
    # target distance is just 2x the (now sane) risk
    assert (plan.target - entry) / entry * 100 < 18.0


def test_limit_order_uses_given_entry():
    plan = build_risk_plan(
        108.0, 95.0, 2.0, CFG, order_type="limit",
        entry_note="pending buy-stop above box top",
    )
    assert plan.order_type == "limit"
    assert plan.entry == 108.0
    assert "buy-stop" in plan.entry_note


def test_none_order_is_invalid():
    plan = build_risk_plan(
        100.0, 95.0, 2.0, CFG, order_type="none", entry_note="breakdown",
    )
    assert plan.order_type == "none"
    assert not plan.valid
    assert plan.shares == 0


def test_leverage_reported_stock_and_crypto():
    stock = build_risk_plan(100.0, 95.0, 2.0, CFG, asset_type="stock")
    crypto = build_risk_plan(100.0, 95.0, 2.0, CFG, asset_type="crypto", fractional=True)
    assert stock.leverage["available"] is True
    assert stock.leverage["typical_max"] == 2
    assert crypto.leverage["available"] is True
    assert crypto.leverage["typical_max"] >= 2
    assert "1x" in stock.leverage["sized_at"]


# --- end-to-end via analyze_ticker ---------------------------------------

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


class BreakoutProvider(MarketDataProvider):
    """Uptrend, flat box, then a confirmed breakout candle on high volume."""

    def fetch(self, symbol, timeframe, force=False):
        if symbol == "^VIX":
            return _frame(np.full(60, 16.0), np.zeros(60))
        if symbol in ("SPY", "QQQ"):
            return _frame(400 * (1.002 ** np.arange(260)), np.full(260, 1e6))
        n = 300
        trend = 50 * (1.004 ** np.arange(n - 30))
        rng = np.random.default_rng(5)
        box = trend[-1] * (1 + rng.normal(0, 0.0015, 29))
        closes = np.concatenate([trend, box, [trend[-1] * 1.05]])
        vols = np.full(len(closes), 1e6)
        vols[-1] = 3e6
        if timeframe == "weekly":
            df = _frame(closes, vols)
            return (df.resample("W-FRI")
                    .agg(open=("open", "first"), high=("high", "max"),
                         low=("low", "min"), close=("close", "last"),
                         volume=("volume", "sum")).dropna())
        return _frame(closes, vols, freq="4h" if timeframe == "4h" else "B")


class InsideBoxProvider(MarketDataProvider):
    """Uptrend then a flat box with NO breakout — price sits inside the box."""

    def fetch(self, symbol, timeframe, force=False):
        if symbol == "^VIX":
            return _frame(np.full(60, 16.0), np.zeros(60))
        if symbol in ("SPY", "QQQ"):
            return _frame(400 * (1.002 ** np.arange(260)), np.full(260, 1e6))
        n = 300
        trend = 50 * (1.004 ** np.arange(n - 30))
        rng = np.random.default_rng(9)
        box = trend[-1] * (1 + rng.normal(0, 0.0015, 30))
        closes = np.concatenate([trend, box])
        vols = np.full(len(closes), 1e6)
        if timeframe == "weekly":
            df = _frame(closes, vols)
            return (df.resample("W-FRI")
                    .agg(open=("open", "first"), high=("high", "max"),
                         low=("low", "min"), close=("close", "last"),
                         volume=("volume", "sum")).dropna())
        return _frame(closes, vols, freq="4h" if timeframe == "4h" else "B")


def test_confirmed_breakout_is_market_order():
    r = analyze_ticker("TEST", BreakoutProvider(), CFG, asset_type="stock")
    assert r["math"]["breakout"]["daily"]["status"] == "breakout"
    risk = r["risk"]
    assert risk["order_type"] == "market"
    assert risk["valid"]
    assert risk["stop_loss"] < risk["entry"] < risk["take_profit"]
    assert risk["potential_profit"] > risk["potential_loss"] > 0
    assert risk["leverage"]["available"] is True


def test_inside_box_is_limit_order_above_box_top():
    r = analyze_ticker("TEST", InsideBoxProvider(), CFG, asset_type="stock")
    assert r["math"]["breakout"]["daily"]["status"] == "inside_box"
    risk = r["risk"]
    assert risk["order_type"] == "limit"
    box_top = r["math"]["breakout"]["daily"]["box_top"]
    # pending entry sits just above the box top
    assert risk["entry"] > box_top
    assert risk["entry"] == pytest.approx(box_top * (1 + CFG["entry_breakout_buffer"]), rel=1e-3)


def test_crypto_leverage_higher_than_stock_via_api():
    r = analyze_ticker("BTC-USD", BreakoutProvider(), CFG, asset_type="crypto")
    assert r["risk"]["fractional"] is True
    assert r["risk"]["leverage"]["typical_max"] >= 2


def test_response_exposes_all_five_requested_fields():
    """TP/SL, order type + entry, ratio, profit-vs-loss, leverage."""
    risk = analyze_ticker("TEST", BreakoutProvider(), CFG)["risk"]
    for key in ("take_profit", "stop_loss", "order_type", "entry", "entry_note",
                "reward_risk", "profit_loss_ratio", "potential_profit",
                "potential_loss", "leverage"):
        assert key in risk, f"missing {key}"
