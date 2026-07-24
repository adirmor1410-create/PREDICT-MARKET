"""Directional trade-signal builder.

Turns a fresh Darvas breakout / breakdown into an actionable signal telling the
user what to do:

  - breakout  -> BUY  (enter long above the box top; stop below the box floor)
  - breakdown -> SELL (exit longs / short below the box floor; stop above the box)

Each signal carries an entry zone, take-profit, stop-loss, a 0-100 confidence,
a timeframe label, plain-English reasons, and a stable de-dupe key (so the same
breakout candle only alerts once).
"""
from __future__ import annotations

from typing import Any

from .scoring import clamp, rvol_score
from .util import round_price


def _bull_reasons(lookback, daily, alignment, rvol_value, rsi_value,
                  macd_line, signal_line, threshold) -> list[str]:
    reasons = [f"Closed above the {lookback}-day Darvas box top"]
    if rvol_value is not None and rvol_value == rvol_value:
        confirm = "confirms" if rvol_value >= threshold else "below average"
        reasons.append(f"RVOL {rvol_value:.1f}× — volume {confirm}")
    if daily.aligned_long:
        reasons.append("Uptrend intact: price > EMA50 > EMA200")
    else:
        reasons.append("Price not yet above all key EMAs")
    reasons.append(f"Multi-timeframe alignment {alignment.count}/3")
    if macd_line > signal_line:
        reasons.append("MACD bullish crossover")
    if rsi_value is not None and rsi_value == rsi_value:
        reasons.append(f"RSI {rsi_value:.0f}")
    return reasons[:5]


def _bear_reasons(lookback, daily, weekly, rvol_value, macd_line, signal_line) -> list[str]:
    reasons = [f"Closed below the {lookback}-day Darvas box floor"]
    if rvol_value is not None and rvol_value == rvol_value:
        reasons.append(f"RVOL {rvol_value:.1f}× on the breakdown")
    if daily.enough_history and daily.price < daily.ema_slow:
        reasons.append("Downtrend: price below EMA200")
    else:
        reasons.append("Trend weakening")
    if macd_line < signal_line:
        reasons.append("MACD bearish crossover")
    if not weekly.up:
        reasons.append("Weekly trend not up")
    return reasons[:5]


def _bearish_confidence(box, daily, weekly, rvol_value, macd_line, signal_line, cfg):
    """A genuine bearish-conviction score for a breakdown (mirror of the bullish
    scoring), 0-100, plus a signed point breakdown (Breakdown +X, Volume +X, ...)
    so the SELL signal can explain itself the same way a BUY does."""
    height = max(box.top - box.bottom, 1e-9)
    decisiveness = clamp((box.bottom - daily.price) / height * 200.0)
    rvol_s = rvol_score(rvol_value, float(cfg["rvol_threshold"]))
    if daily.price < daily.ema_fast < daily.ema_slow:
        trend = 100.0
    elif daily.enough_history and daily.price < daily.ema_slow:
        trend = 60.0
    else:
        trend = 20.0
    if macd_line < signal_line and macd_line < 0:
        macd_s = 100.0
    elif macd_line < signal_line:
        macd_s = 50.0
    else:
        macd_s = 0.0
    parts = [
        ("Breakdown", 0.35 * decisiveness),
        ("Volume", 0.25 * rvol_s),
        ("Trend", 0.25 * trend),
        ("MACD", 0.15 * macd_s),
    ]
    score = sum(p for _, p in parts)
    breakdown = [{"factor": lbl.lower(), "label": lbl, "points": round(p, 1)}
                 for lbl, p in parts]
    if weekly.up:
        score -= 15.0  # a still-rising weekly reduces bearish conviction
        breakdown.append({"factor": "weekly", "label": "Weekly Uptrend", "points": -15.0})
    return clamp(score), breakdown


def build_event_signal(
    *,
    ticker: str,
    breakout_daily,
    daily,
    weekly,
    alignment,
    rvol_value,
    rsi_value,
    macd_line: float,
    signal_line: float,
    atr_value: float,
    bull_confidence: float,
    current_price: float,
    event_date: str | None,
    lookback: int,
    cfg: dict,
    bull_quality: list[dict] | None = None,
) -> dict[str, Any] | None:
    """Return a directional signal dict for a fresh breakout/breakdown, else None."""
    status = breakout_daily.status
    box = breakout_daily.box
    if status not in ("breakout", "breakdown") or box is None:
        return None

    atr = float(atr_value)
    atr_mult = float(cfg["atr_multiplier"])
    max_risk_atr = float(cfg.get("max_risk_atr", 0) or 0)
    target_r = float(cfg["target_r_multiple"])
    entry_ref = float(current_price)
    # Tight actionable entry band around the current price (like "118,200-118,350"
    # around 118,250). A fraction of ATR, but never wider than a fraction of the
    # risk, so the band can never overlap the stop.
    half_band = float(cfg.get("signal_entry_zone_atr", 0.05)) * atr

    if status == "breakout":
        action = "BUY"
        # Stop below the box floor, risk-capped from the entry (same rule as the
        # trade plan so TP/SL aren't absurdly wide on volatile boxes).
        box_stop = box.bottom - atr_mult * atr
        stop = box_stop if max_risk_atr <= 0 else max(box_stop, entry_ref - max_risk_atr * atr)
        risk = entry_ref - stop
        take_profit = entry_ref + risk * target_r
        confidence = bull_confidence
        quality = list(bull_quality or [])
        reasons = _bull_reasons(lookback, daily, alignment, rvol_value, rsi_value,
                                macd_line, signal_line, float(cfg["rvol_threshold"]))
    else:  # breakdown
        action = "SELL"
        box_stop = box.top + atr_mult * atr
        stop = box_stop if max_risk_atr <= 0 else min(box_stop, entry_ref + max_risk_atr * atr)
        risk = stop - entry_ref
        take_profit = entry_ref - risk * target_r
        confidence, quality = _bearish_confidence(box, daily, weekly, rvol_value,
                                                  macd_line, signal_line, cfg)
        reasons = _bear_reasons(lookback, daily, weekly, rvol_value, macd_line, signal_line)

    band = min(half_band, abs(risk) * 0.25)   # never overlap the stop
    lo, hi = entry_ref - band, entry_ref + band
    timeframe = str(cfg.get("signal_timeframe", "1D"))
    # Uniquely identify the breakout event by symbol + direction + timeframe +
    # candle timestamp (spec #3). The same breakout candle alerts once; a NEW
    # breakout candle (new date) is always a new event.
    return {
        "event": status,
        "action": action,
        "symbol": ticker,
        "current_price": round_price(entry_ref),
        "entry_low": round_price(lo),
        "entry_high": round_price(hi),
        "take_profit": round_price(max(take_profit, 0.0)),
        "stop_loss": round_price(stop),
        "confidence": round(float(confidence)),
        "timeframe": timeframe,
        "reasons": reasons,
        "quality": quality,
        "is_fresh": bool(breakout_daily.is_fresh),
        "dedupe_key": f"{ticker}:{action}:{timeframe}:{event_date or 'na'}",
    }
