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
    recommend,
    rsi_score,
    rvol_score,
)
from .trend import daily_trend, weekly_trend


def _box_payload(scan, df: pd.DataFrame) -> list[dict[str, Any]]:
    out = []
    for b in scan.boxes:
        d = asdict(b)
        d["top"] = round(b.top, 2)
        d["bottom"] = round(b.bottom, 2)
        d["top_date"] = str(df.index[b.top_index].date())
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


def analyze_ticker(
    ticker: str,
    provider: MarketDataProvider,
    cfg: dict,
    account_equity: float | None = None,
    risk_pct: float | None = None,
) -> dict[str, Any]:
    ticker = ticker.strip().upper()

    # --- Market data (weekly / daily / 4H) ---
    daily_df = provider.fetch(ticker, "daily")
    weekly_df = provider.fetch(ticker, "weekly")
    h4_df = provider.fetch(ticker, "4h")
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

    # --- Recommendation ---
    recommendation = recommend(confidence.final_score, alignment, breakout_daily, daily_state, cfg)

    # --- Step 8: risk plan (entry at current close, stop below box floor) ---
    atr_series = indicators.atr(daily_df, int(cfg["atr_period"]))
    atr_value = float(atr_series.iloc[-1])
    ref_box = breakout_daily.box
    if ref_box is not None:
        box_floor = ref_box.bottom
    else:
        box_floor = float(daily_df["low"].tail(int(cfg["box_candle_periods"])).min())
    risk = build_risk_plan(
        entry=daily_state.price,
        box_floor=box_floor,
        atr_value=atr_value,
        cfg=cfg,
        account_equity=account_equity,
        risk_pct=risk_pct,
    )

    # --- Step 9: explanation (reads results only; never influences the score) ---
    nested = bool(ref_box.nested_in_previous) if ref_box else False
    explanation = build_explanation(
        ticker, recommendation, breakout_daily, daily_state, alignment,
        rvol_value, confidence, ctx, lookback, nested,
    )

    return {
        "ticker": ticker,
        "as_of": str(daily_df.index[-1].date()),
        "recommendation": recommendation,
        "confidence_score": confidence.final_score,
        "explanation": explanation,
        "risk": asdict(risk),
        "math": {
            "sub_scores": confidence.sub_scores,
            "weights": confidence.weights,
            "weighted_total": confidence.weighted_total,
            "context_adjustment": confidence.context_adjustment,
            "alignment": asdict(alignment),
            "trend": {
                "price": round(daily_state.price, 2),
                "ema_fast": round(daily_state.ema_fast, 2),
                "ema_slow": round(daily_state.ema_slow, 2),
                "aligned_long": daily_state.aligned_long,
                "adx": round(daily_state.adx, 1) if daily_state.adx is not None else None,
                "adx_ok": daily_state.adx_ok,
            },
            "weekly": {
                "up": weekly_state.up,
                "close": round(weekly_state.close, 2),
                "ema": round(weekly_state.ema, 2),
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
