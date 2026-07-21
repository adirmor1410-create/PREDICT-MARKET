import pytest

from backend.app.config import load_config
from backend.app.engine.boxes import Box, BreakoutSignal
from backend.app.engine.context import MarketContext
from backend.app.engine.risk import build_risk_plan
from backend.app.engine.scoring import (
    Alignment,
    confidence_score,
    recommend,
    rvol_score,
)
from backend.app.engine.trend import TrendState

CFG = load_config()


def neutral_context(adjustment=0.0):
    return MarketContext(
        spy_bullish=True, qqq_bullish=True, vix_level=18.0,
        vix_regime="low", adjustment=adjustment, description="test",
    )


def test_risk_plan_math_box_floor_stop():
    # Tight box (floor close to entry): stop = box_floor - atr_multiplier*ATR.
    # entry 100, box floor 99, ATR 1, atr_multiplier 1 -> box stop 98 (risk 2).
    # Cap (entry - max_risk_atr*ATR = 100 - 3*1 = 97) is looser, so box stop wins.
    plan = build_risk_plan(100.0, 99.0, 1.0, CFG, account_equity=10000, risk_pct=1.0)
    assert plan.stop == pytest.approx(98.0)
    assert plan.risk_per_share == pytest.approx(2.0)
    assert "box floor" in plan.stop_basis
    assert plan.target == pytest.approx(100 + 2 * CFG["target_r_multiple"])
    # $100 risk budget / $2 per share = 50 shares
    assert plan.shares == 50
    assert plan.risk_amount == pytest.approx(100.0)
    assert plan.valid


def test_risk_capped_for_wide_box():
    # Tall box: box_floor 80 would give a huge stop; the cap tightens it.
    # entry 100, ATR 2, max_risk_atr 3 -> cap stop = 100 - 3*2 = 94 (risk 6),
    # far tighter than box stop (80 - 1*2 = 78, risk 22).
    plan = build_risk_plan(100.0, 80.0, 2.0, CFG, account_equity=10000, risk_pct=1.0)
    assert plan.stop == pytest.approx(94.0)
    assert plan.risk_per_share == pytest.approx(6.0)
    assert "cap" in plan.stop_basis.lower()
    # risk is bounded by the cap, not the box height
    assert (plan.entry - plan.stop) <= CFG["max_risk_atr"] * 2.0 + 1e-9


def test_risk_plan_never_exceeds_buying_power():
    plan = build_risk_plan(500.0, 499.0, 0.1, CFG, account_equity=1000, risk_pct=50.0)
    assert plan.shares * plan.entry <= 1000


def test_risk_plan_invalid_when_stop_above_entry():
    plan = build_risk_plan(100.0, 120.0, 1.0, CFG)
    assert not plan.valid
    assert plan.shares == 0


def test_rvol_score_anchors():
    thr = CFG["rvol_threshold"]
    assert rvol_score(None, thr) == 0.0
    assert rvol_score(thr, thr) == pytest.approx(50.0)
    assert rvol_score(thr * 2, thr) == pytest.approx(100.0)
    assert rvol_score(thr * 10, thr) == 100.0  # clamped


def test_confidence_weighted_sum_and_clamp():
    subs = {"breakout_speed": 100, "rvol": 100, "mtf_alignment": 100, "rsi": 100, "macd": 100}
    out = confidence_score(subs, neutral_context(adjustment=10.0), CFG)
    assert out.weighted_total == pytest.approx(100.0)
    assert out.final_score == 100.0  # clamped at 100 despite +10 context

    subs0 = {k: 0 for k in subs}
    out0 = confidence_score(subs0, neutral_context(adjustment=-10.0), CFG)
    assert out0.final_score == 0.0


def test_confidence_requires_all_weighted_subscores():
    with pytest.raises(ValueError):
        confidence_score({"rvol": 50}, neutral_context(), CFG)


def _trend(aligned=True, price=110.0, ema_fast=105.0, ema_slow=100.0, adx=30.0):
    return TrendState(
        price=price, ema_fast=ema_fast, ema_slow=ema_slow, aligned_long=aligned,
        adx=adx, adx_ok=adx >= CFG["adx_min"], enough_history=True,
    )


def _breakout(status="breakout"):
    box = Box(top=100.0, bottom=90.0, top_index=10, confirmed_index=15,
              end_index=20, outcome="breakout" if status == "breakout" else None)
    if status == "breakdown":
        box.outcome = "breakdown"
    return BreakoutSignal(status=status, box=box, bars_since=1, strength=0.3, is_fresh=True)


def test_strong_buy_requires_full_alignment():
    full = Alignment(True, True, True, 3, True)
    partial = Alignment(True, True, False, 2, False)
    assert recommend(90, full, _breakout(), _trend(), CFG) == "Strong Buy"
    # Same score, partial alignment -> downgraded to Buy.
    assert recommend(90, partial, _breakout(), _trend(), CFG) == "Buy"


def test_breakdown_forces_sell_even_with_high_score():
    full = Alignment(True, True, True, 3, True)
    assert recommend(90, full, _breakout("breakdown"), _trend(), CFG) == "Sell"


def test_price_below_ema200_forces_sell():
    full = Alignment(True, True, True, 3, True)
    below = _trend(aligned=False, price=95.0, ema_slow=100.0)
    assert recommend(90, full, _breakout(), below, CFG) == "Sell"


def test_mid_score_no_breakout_is_stay():
    partial = Alignment(True, True, False, 2, False)
    sig = BreakoutSignal("inside_box", _breakout().box, None, None, False)
    assert recommend(50, partial, sig, _trend(), CFG) == "Stay"


def test_weights_sum_validated():
    total = sum(CFG["confidence_score_weights"].values())
    assert total == pytest.approx(1.0)
