"""Decision engine orchestrator: runs Steps 1-9 for one ticker and returns the
full result (score, recommendation, explanation, risk plan, and the raw math
for the transparency panel). Fully deterministic given the input candles.
"""
from __future__ import annotations

from dataclasses import asdict
from typing import Any

import pandas as pd

from ..data.provider import MarketDataProvider
from . import indicators
from .boxes import BreakoutSignal, detect_boxes, evaluate_breakout
from .context import assess_market_context
from .explain import build_explanation
from .risk import build_risk_plan
from .scoring import (
    Alignment,
    assess_alignment,
    alignment_score,
    breakout_speed_score,
    confidence_score,
    macd_score,
    quality_breakdown,
    recommend,
    rsi_score,
    rvol_score,
)
from .signal import build_event_signal
from .trend import daily_trend, weekly_trend
from .util import round_price


def _box_payload(scan, df: pd.DataFrame) -> list[dict[str, Any]]:
    out = []
    for b in scan.boxes:
        d = asdict(b)
        d["top"] = round_price(b.top)
        d["bottom"] = round_price(b.bottom)
        d["top_date"] = str(df.index[b.top_index].date())
        # Unix times (seconds) so the chart can draw the box as a rectangle.
        d["start_time"] = int(df.index[b.top_index].timestamp())
        d["end_time"] = int(df.index[b.end_index].timestamp()) if b.end_index is not None else None
        out.append(d)
    return out


def _breakout_payload(sig: BreakoutSignal) -> dict[str, Any]:
    return {
        "status": sig.status,
        "bars_since": sig.bars_since,
        "strength": round(sig.strength, 3) if sig.strength is not None else None,
        "is_fresh": sig.is_fresh,
        "box_top": round(sig.box.top, 2) if sig.box else None,
        "box_bottom": round(sig.box.bottom, 2) if sig.box else None,
        "nested": sig.box.nested_in_previous if sig.box else False,
    }


def _earnings_guard(ticker: str, provider: MarketDataProvider, cfg: dict) -> dict[str, Any]:
    """Step 6b: earnings-proximity check. A breakout right before earnings is
    one of the riskiest setups, so score gets penalized inside the window."""
    e_cfg = cfg.get("earnings", {})
    warning_days = int(e_cfg.get("warning_days", 5))
    penalty = float(e_cfg.get("penalty", 15))
    info: dict[str, Any] = {"date": None, "trading_days_until": None,
                            "warning": False, "penalty": 0.0}
    next_date = provider.next_earnings(ticker)
    if next_date is None:
        return info
    import numpy as np

    today = pd.Timestamp.now("UTC").tz_localize(None).normalize().date()
    trading_days = int(np.busday_count(today, next_date))
    info["date"] = str(next_date)
    info["trading_days_until"] = trading_days
    if 0 <= trading_days <= warning_days:
        info["warning"] = True
        info["penalty"] = penalty
    return info


def _entry_plan(breakout_daily, daily_state, recommendation, cfg):
    """Decide order type and entry price (Darvas order logic):

    - Confirmed breakout (price already closed above the box top): MARKET —
      enter now at the current price.
    - Still inside the box (no breakout yet): LIMIT — a pending buy-stop just
      above the box top; it only fills if the breakout actually triggers.
    - Breakdown / broken trend / no box: NONE — no long entry.
    """
    buffer = float(cfg.get("entry_breakout_buffer", 0.002))
    price = daily_state.price
    box = breakout_daily.box
    status = breakout_daily.status

    if recommendation == "Sell" or status == "breakdown":
        return "none", price, "No long entry: breakdown / bearish structure — stand aside."

    if status == "breakout":
        if breakout_daily.is_fresh:
            return "market", price, (
                "Breakout already confirmed and fresh — enter at market (current price)."
            )
        return "market", price, (
            "Breakout confirmed but extended (price has run from the box top) — a market "
            "entry here chases the move; consider waiting for a pullback to the box top."
        )

    if status == "inside_box" and box is not None:
        entry = round_price(box.top * (1 + buffer))
        return "limit", entry, (
            f"No breakout yet — place a pending buy-stop (stop-limit) at {entry}, just above "
            f"the box top ({round_price(box.top)}). It fills only if price breaks out."
        )

    return "none", price, "No completed box structure — no actionable entry."


def analyze_ticker(
    ticker: str,
    provider: MarketDataProvider,
    cfg: dict,
    account_equity: float | None = None,
    risk_pct: float | None = None,
    refresh: bool = False,
    fractional: bool = False,
    asset_type: str | None = None,
) -> dict[str, Any]:
    ticker = ticker.strip().upper()
    if asset_type is None:
        asset_type = "crypto" if fractional else "stock"
    fractional = fractional or asset_type == "crypto"

    # --- Market data (weekly / daily / 4H); refresh bypasses the TTL cache ---
    daily_df = provider.fetch(ticker, "daily", force=refresh)
    weekly_df = provider.fetch(ticker, "weekly", force=refresh)
    h4_df = provider.fetch(ticker, "4h", force=refresh)
    if len(daily_df) < int(cfg["box_candle_periods"]) + int(cfg["box_confirm_candles"]) * 2:
        raise ValueError(f"not enough daily history for {ticker} ({len(daily_df)} bars)")

    # --- Step 1 & 2: boxes + breakout per timeframe ---
    lookback = int(cfg["box_candle_periods"])
    confirm = int(cfg["box_confirm_candles"])
    max_hist = int(cfg.get("box_max_history", 12))
    scan_daily = detect_boxes(daily_df, lookback, confirm, max_hist)
    scan_h4 = detect_boxes(h4_df, lookback, confirm, max_hist)
    breakout_daily = evaluate_breakout(daily_df, scan_daily)
    breakout_h4 = evaluate_breakout(h4_df, scan_h4)

    # --- Step 3: trend filters (daily) ---
    daily_state = daily_trend(daily_df, cfg)

    # --- Step 4: multi-timeframe alignment ---
    weekly_state = weekly_trend(weekly_df, cfg)
    alignment: Alignment = assess_alignment(weekly_state, daily_state, breakout_h4)

    # --- Step 5: RVOL on the daily (structural) timeframe ---
    rvol_series = indicators.rvol(daily_df["volume"], int(cfg["rvol_period"]))
    rvol_now = rvol_series.iloc[-1]
    rvol_value = None if pd.isna(rvol_now) else float(rvol_now)

    # --- Step 6: market context (SPY/QQQ/VIX), reused across requests via cache ---
    mc_cfg = cfg["market_context"]

    def _ctx(sym: str) -> pd.DataFrame | None:
        try:
            return provider.fetch(sym, "daily")
        except Exception:
            return None

    ctx = assess_market_context(
        _ctx(mc_cfg["spy_symbol"]), _ctx(mc_cfg["qqq_symbol"]), _ctx(mc_cfg["vix_symbol"]), cfg
    )

    # --- Step 7: confidence scoring ---
    close = daily_df["close"]
    rsi_series = indicators.rsi(close, int(cfg["rsi_period"]))
    rsi_now = rsi_series.iloc[-1]
    rsi_value = None if pd.isna(rsi_now) else float(rsi_now)
    macd_line, signal_line, hist = indicators.macd(
        close, int(cfg["macd_fast"]), int(cfg["macd_slow"]), int(cfg["macd_signal"])
    )
    sub_scores = {
        "breakout_speed": breakout_speed_score(breakout_daily),
        "rvol": rvol_score(rvol_value, float(cfg["rvol_threshold"])),
        "mtf_alignment": alignment_score(alignment),
        "rsi": rsi_score(rsi_value),
        "macd": macd_score(
            float(macd_line.iloc[-1]), float(signal_line.iloc[-1]), float(hist.iloc[-1]),
            daily_state.price,
        ),
    }
    confidence = confidence_score(sub_scores, ctx, cfg)

    # --- Step 6b: earnings-proximity penalty (applied before recommendation) ---
    earnings = _earnings_guard(ticker, provider, cfg)
    if earnings["penalty"]:
        confidence.final_score = round(max(0.0, confidence.final_score - earnings["penalty"]), 1)

    # --- Recommendation ---
    recommendation = recommend(confidence.final_score, alignment, breakout_daily, daily_state, cfg)

    # --- Step 8: order plan + risk plan ---
    atr_series = indicators.atr(daily_df, int(cfg["atr_period"]))
    atr_value = float(atr_series.iloc[-1])
    ref_box = breakout_daily.box
    if ref_box is not None:
        box_floor = ref_box.bottom
    else:
        box_floor = float(daily_df["low"].tail(int(cfg["box_candle_periods"])).min())

    order_type, entry_price, entry_note = _entry_plan(
        breakout_daily, daily_state, recommendation, cfg
    )
    risk = build_risk_plan(
        entry=entry_price,
        box_floor=box_floor,
        atr_value=atr_value,
        cfg=cfg,
        account_equity=account_equity,
        risk_pct=risk_pct,
        fractional=fractional,
        order_type=order_type,
        entry_note=entry_note,
        asset_type=asset_type,
    )

    # --- Step 9: explanation (reads results only; never influences the score) ---
    nested = bool(ref_box.nested_in_previous) if ref_box else False
    explanation = build_explanation(
        ticker, recommendation, breakout_daily, daily_state, alignment,
        rvol_value, confidence, ctx, lookback, nested,
    )

    # --- Data freshness (per timeframe) for the UI timestamp display ---
    closed_price = round_price(daily_state.price)
    meta: dict[str, Any] = {
        "last_candle": {
            "daily": str(daily_df.index[-1]),
            "weekly": str(weekly_df.index[-1]) if len(weekly_df) else None,
            "4h": str(h4_df.index[-1]) if len(h4_df) else None,
        },
        # Signals use the last CLOSED daily candle; live price is the current
        # tick (may differ from TradingView too, which uses an exchange feed).
        "closed_price": closed_price,
        "live_price": None,
    }
    if hasattr(provider, "live_price"):
        lp = provider.live_price(ticker)
        if lp is not None:
            meta["live_price"] = round_price(float(lp))
    if hasattr(provider, "status"):
        meta["cache"] = provider.status(ticker)

    # --- Directional signal on a fresh breakout (BUY) / breakdown (SELL) ---
    event_date = None
    if ref_box is not None and ref_box.end_index is not None:
        event_date = str(daily_df.index[ref_box.end_index].date())
    current_price = meta["live_price"] if meta["live_price"] is not None else daily_state.price
    bull_quality = quality_breakdown(confidence, earnings["penalty"])
    signal = build_event_signal(
        ticker=ticker,
        breakout_daily=breakout_daily,
        daily=daily_state,
        weekly=weekly_state,
        alignment=alignment,
        rvol_value=rvol_value,
        rsi_value=rsi_value,
        macd_line=float(macd_line.iloc[-1]),
        signal_line=float(signal_line.iloc[-1]),
        atr_value=atr_value,
        bull_confidence=confidence.final_score,
        current_price=current_price,
        event_date=event_date,
        lookback=lookback,
        cfg=cfg,
        bull_quality=bull_quality,
    )

    return {
        "ticker": ticker,
        "as_of": str(daily_df.index[-1].date()),
        "recommendation": recommendation,
        "confidence_score": confidence.final_score,
        "explanation": explanation,
        "earnings": earnings,
        "meta": meta,
        "signal": signal,
        "risk": asdict(risk),
        "math": {
            "sub_scores": confidence.sub_scores,
            "weights": confidence.weights,
            "quality_breakdown": bull_quality,
            "weighted_total": confidence.weighted_total,
            "context_adjustment": confidence.context_adjustment,
            "earnings_penalty": earnings["penalty"],
            "alignment": asdict(alignment),
            "trend": {
                "price": round_price(daily_state.price),
                "ema_fast": round_price(daily_state.ema_fast),
                "ema_slow": round_price(daily_state.ema_slow),
                "aligned_long": daily_state.aligned_long,
                "adx": round(daily_state.adx, 1) if daily_state.adx is not None else None,
                "adx_ok": daily_state.adx_ok,
            },
            "weekly": {
                "up": weekly_state.up,
                "close": round_price(weekly_state.close),
                "ema": round_price(weekly_state.ema),
                "ema_rising": weekly_state.ema_rising,
            },
            "rvol": round(rvol_value, 2) if rvol_value is not None else None,
            "rsi": round(rsi_value, 1) if rsi_value is not None else None,
            "macd": {
                "line": round(float(macd_line.iloc[-1]), 4),
                "signal": round(float(signal_line.iloc[-1]), 4),
                "histogram": round(float(hist.iloc[-1]), 4),
            },
            "breakout": {
                "daily": _breakout_payload(breakout_daily),
                "4h": _breakout_payload(breakout_h4),
            },
            "boxes": {
                "daily": _box_payload(scan_daily, daily_df),
                "4h": _box_payload(scan_h4, h4_df),
            },
            "market_context": {
                "spy_bullish": ctx.spy_bullish,
                "qqq_bullish": ctx.qqq_bullish,
                "vix_level": round(ctx.vix_level, 1) if ctx.vix_level is not None else None,
                "vix_regime": ctx.vix_regime,
                "description": ctx.description,
            },
        },
    }
