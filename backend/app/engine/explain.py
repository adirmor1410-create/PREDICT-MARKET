"""Step 9: template-based explanation generator.

Deterministic sentence templates filled with the actual computed values — never
free-form generation — so every explanation is reproducible and auditable.
Explanation generation never influences the score (it only reads results).
"""
from __future__ import annotations

from .boxes import BreakoutSignal
from .context import MarketContext
from .scoring import Alignment, ConfidenceBreakdown
from .trend import TrendState
from .util import price_decimals


def _macro_phrase(ctx: MarketContext) -> str:
    if ctx.spy_bullish is None and ctx.vix_level is None:
        return "an unknown market backdrop"
    tape = "a bullish tape" if ctx.spy_bullish else "a bearish tape"
    if ctx.vix_regime == "low":
        return f"{tape} with calm volatility (VIX {ctx.vix_level:.1f})"
    if ctx.vix_regime == "spike":
        return f"{tape} during a volatility spike (VIX {ctx.vix_level:.1f})"
    if ctx.vix_level is not None:
        return f"{tape} (VIX {ctx.vix_level:.1f})"
    return tape


def _alignment_phrase(a: Alignment) -> str:
    if a.full:
        return "weekly, daily and 4H timeframes all aligned"
    parts = []
    parts.append("weekly trend up" if a.weekly_up else "weekly trend not up")
    parts.append("daily EMAs aligned" if a.daily_up else "daily EMAs not aligned")
    parts.append("4H breakout active" if a.tactical_up else "no 4H breakout")
    return "; ".join(parts)


def build_explanation(
    ticker: str,
    recommendation: str,
    breakout_daily: BreakoutSignal,
    daily: TrendState,
    alignment: Alignment,
    rvol_value: float | None,
    confidence: ConfidenceBreakdown,
    ctx: MarketContext,
    box_periods: int,
    nested: bool,
) -> str:
    rvol_txt = f"{rvol_value:.1f}x" if rvol_value is not None and rvol_value == rvol_value else "n/a"
    sentences: list[str] = []

    def px(v: float) -> str:
        return f"{v:.{price_decimals(v)}f}"

    if breakout_daily.status == "breakout":
        sentences.append(
            f"{recommendation} issued: {ticker} cleared its {box_periods}-day Darvas box top "
            f"({px(breakout_daily.box.top)}) on {rvol_txt} relative volume, "
            f"{'verified by' if daily.aligned_long else 'but lacking'} daily EMA alignment, in {_macro_phrase(ctx)}."
        )
    elif breakout_daily.status == "breakdown":
        sentences.append(
            f"{recommendation} issued: {ticker} closed below its Darvas box floor "
            f"({px(breakout_daily.box.bottom)}), a breakdown signal, in {_macro_phrase(ctx)}."
        )
    elif breakout_daily.status == "inside_box":
        sentences.append(
            f"{recommendation} issued: {ticker} is consolidating inside a Darvas box "
            f"({px(breakout_daily.box.bottom)}-{px(breakout_daily.box.top)}) with no confirmed "
            f"closing breakout yet, in {_macro_phrase(ctx)}."
        )
    else:
        sentences.append(
            f"{recommendation} issued: {ticker} shows no completed Darvas box structure in the "
            f"recent data, so there is no actionable box signal, in {_macro_phrase(ctx)}."
        )

    if nested:
        sentences.append(
            "The current box overlaps a prior box range — a multilayered accumulation zone that "
            "strengthens the structure."
        )

    sentences.append(f"Multi-timeframe check: {_alignment_phrase(alignment)}.")

    if daily.adx is not None:
        sentences.append(
            f"ADX {daily.adx:.1f} indicates {'a trending' if daily.adx_ok else 'a choppy, non-trending'} market."
        )

    sentences.append(
        f"Confidence {confidence.final_score:.0f}/100 "
        f"(weighted signals {confidence.weighted_total:.0f} "
        f"{'+' if confidence.context_adjustment >= 0 else '-'} {abs(confidence.context_adjustment):.0f} market context)."
    )
    return " ".join(sentences)
