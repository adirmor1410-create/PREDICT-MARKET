"""Steps 4, 5 & 7: multi-timeframe alignment, RVOL validation, confidence scoring.

Every signal is normalized to a 0-100 sub-score, then combined with the
weighted sum defined by `confidence_score_weights` in config. The market
context adjustment (Step 6) is applied last and the result clamped to [0, 100].
Scoring is fully deterministic — same inputs, same score.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from .boxes import BreakoutSignal
from .context import MarketContext
from .trend import TrendState, WeeklyTrend


def clamp(x: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, x))


@dataclass
class Alignment:
    weekly_up: bool
    daily_up: bool
    tactical_up: bool           # 4H box breakout (or 4H close above its box top)
    count: int
    full: bool


def assess_alignment(
    weekly: WeeklyTrend, daily: TrendState, breakout_4h: BreakoutSignal
) -> Alignment:
    weekly_up = weekly.up
    daily_up = daily.aligned_long
    tactical_up = breakout_4h.status == "breakout"
    count = sum([weekly_up, daily_up, tactical_up])
    return Alignment(weekly_up, daily_up, tactical_up, count, count == 3)


def breakout_speed_score(sig: BreakoutSignal) -> float:
    """Fresh, decisive breakouts score high; stale or absent ones score low."""
    if sig.status != "breakout" or sig.bars_since is None:
        return 0.0
    # Freshness: 100 at the breakout candle, fading ~12.5 pts per bar.
    freshness = clamp(100.0 - sig.bars_since * 12.5)
    # Decisiveness: how far past the box top the close is, relative to box height.
    strength = clamp((sig.strength or 0.0) * 200.0)  # 0.5 box-heights beyond = 100
    return 0.6 * freshness + 0.4 * strength


def rvol_score(rvol_value: float | None, threshold: float) -> float:
    """50 at the configured threshold, 100 at 2x threshold, 0 at zero volume."""
    if rvol_value is None or rvol_value != rvol_value:  # NaN check
        return 0.0
    return clamp((rvol_value / threshold) * 50.0)


def alignment_score(a: Alignment) -> float:
    return {0: 0.0, 1: 33.0, 2: 66.0, 3: 100.0}[a.count]


def rsi_score(rsi_value: float | None) -> float:
    """Favor bullish momentum without chasing overbought extremes.

    <30 oversold (weak for a breakout): 20; 50-70 sweet spot: up to 100;
    >80 overheated: taper back down.
    """
    if rsi_value is None or rsi_value != rsi_value:
        return 50.0  # neutral when unavailable
    r = rsi_value
    if r < 30:
        return 20.0
    if r < 50:
        return 20.0 + (r - 30) / 20.0 * 40.0     # 20 -> 60
    if r <= 70:
        return 60.0 + (r - 50) / 20.0 * 40.0     # 60 -> 100
    if r <= 80:
        return 100.0 - (r - 70) / 10.0 * 30.0    # 100 -> 70
    return 40.0


def macd_score(macd_line: float | None, signal_line: float | None, histogram: float | None,
               price: float) -> float:
    """Bullish MACD posture scores high: line above signal and above zero."""
    if macd_line is None or signal_line is None or histogram is None:
        return 50.0
    score = 0.0
    score += 40.0 if macd_line > signal_line else 0.0
    score += 30.0 if macd_line > 0 else 0.0
    if price > 0 and histogram > 0:
        # Histogram magnitude relative to price, saturating at 0.5% of price.
        score += clamp(histogram / (0.005 * price) * 30.0, 0.0, 30.0)
    return clamp(score)


@dataclass
class ConfidenceBreakdown:
    sub_scores: dict[str, float]
    weights: dict[str, float]
    weighted_total: float          # before market context adjustment
    context_adjustment: float
    final_score: float             # 0-100


# Friendly labels for the confidence sub-scores, shown in the "why" breakdown.
FACTOR_LABELS = {
    "mtf_alignment": "Trend",
    "rvol": "Volume",
    "breakout_speed": "Breakout",
    "rsi": "Momentum",
    "macd": "MACD",
}


def quality_breakdown(
    confidence: ConfidenceBreakdown, earnings_penalty: float = 0.0
) -> list[dict[str, Any]]:
    """Turn the weighted confidence into a signed, human-readable point breakdown:

        [{"factor": "mtf_alignment", "label": "Trend", "points": +26.0}, ...]

    so a user can see *why* a signal scored what it did (Trend +26, Volume +18,
    Breakout +20, Market Context +3, Earnings Risk -15). Each factor's points are
    its 0-100 sub-score times its weight; market context and the earnings guard
    are applied as flat adjustments, exactly as `final_score` is computed.
    """
    items: list[dict[str, Any]] = []
    for key, weight in confidence.weights.items():
        pts = confidence.sub_scores.get(key, 0.0) * weight
        items.append({"factor": key, "label": FACTOR_LABELS.get(key, key),
                      "points": round(pts, 1)})
    items.sort(key=lambda d: d["points"], reverse=True)
    if confidence.context_adjustment:
        items.append({"factor": "market_context", "label": "Market Context",
                      "points": round(confidence.context_adjustment, 1)})
    if earnings_penalty:
        items.append({"factor": "earnings", "label": "Earnings Risk",
                      "points": -round(abs(earnings_penalty), 1)})
    return items


def confidence_score(
    sub_scores: dict[str, float], context: MarketContext, cfg: dict
) -> ConfidenceBreakdown:
    weights = {k: float(v) for k, v in cfg["confidence_score_weights"].items()}
    missing = set(weights) - set(sub_scores)
    if missing:
        raise ValueError(f"missing sub-scores for weights: {missing}")
    weighted = sum(sub_scores[k] * w for k, w in weights.items())
    final = clamp(weighted + context.adjustment)
    return ConfidenceBreakdown(
        sub_scores={k: round(v, 1) for k, v in sub_scores.items()},
        weights=weights,
        weighted_total=round(weighted, 1),
        context_adjustment=context.adjustment,
        final_score=round(final, 1),
    )


def recommend(
    score: float,
    alignment: Alignment,
    breakout_daily: BreakoutSignal,
    daily: TrendState,
    cfg: dict,
) -> str:
    """Map score + structure to Strong Buy / Buy / Stay / Sell.

    Strong Buy is gated on full MTF agreement and a confirmed breakout, not on
    score alone; a breakdown or broken trend forces Sell regardless of score.
    """
    bands = cfg["recommendation"]
    strong_min = float(bands["strong_buy_min"])
    buy_min = float(bands["buy_min"])
    stay_min = float(bands["stay_min"])

    breakdown = breakout_daily.status == "breakdown"
    trend_broken = daily.enough_history and daily.price < daily.ema_slow
    if breakdown or trend_broken:
        return "Sell"

    if (
        score >= strong_min
        and alignment.full
        and breakout_daily.status == "breakout"
        and daily.adx_ok
    ):
        return "Strong Buy"
    if score >= buy_min and alignment.count >= 2 and breakout_daily.status == "breakout":
        return "Buy"
    if score >= stay_min or breakout_daily.status in ("inside_box", "no_box"):
        return "Stay"
    return "Sell"
