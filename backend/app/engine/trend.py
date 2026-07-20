"""Step 3: trend filters (EMA alignment + optional ADX chop filter)."""
from __future__ import annotations

from dataclasses import dataclass

import pandas as pd

from . import indicators


@dataclass
class TrendState:
    price: float
    ema_fast: float
    ema_slow: float
    aligned_long: bool          # price > EMA_fast > EMA_slow
    adx: float | None
    adx_ok: bool                # ADX above threshold (or filter disabled)
    enough_history: bool


def daily_trend(df: pd.DataFrame, cfg: dict) -> TrendState:
    fast_p, slow_p = int(cfg["ema_fast"]), int(cfg["ema_slow"])
    adx_p, adx_min = int(cfg.get("adx_period", 14)), float(cfg.get("adx_min", 0))

    enough = len(df) >= slow_p
    close = df["close"]
    price = float(close.iloc[-1])
    ema_f = float(indicators.ema(close, fast_p).iloc[-1])
    ema_s = float(indicators.ema(close, slow_p).iloc[-1])
    aligned = enough and price > ema_f > ema_s

    adx_val: float | None = None
    adx_ok = True
    if adx_min > 0:
        series = indicators.adx(df, adx_p)
        v = series.iloc[-1]
        adx_val = None if pd.isna(v) else float(v)
        adx_ok = adx_val is not None and adx_val >= adx_min

    return TrendState(
        price=price,
        ema_fast=ema_f,
        ema_slow=ema_s,
        aligned_long=aligned,
        adx=adx_val,
        adx_ok=adx_ok,
        enough_history=enough,
    )


@dataclass
class WeeklyTrend:
    up: bool
    close: float
    ema: float
    ema_rising: bool


def weekly_trend(df: pd.DataFrame, cfg: dict) -> WeeklyTrend:
    """Macro direction: weekly close above a rising weekly EMA."""
    period = int(cfg.get("weekly_ema", 10))
    if df is None or len(df) == 0:
        return WeeklyTrend(up=False, close=0.0, ema=0.0, ema_rising=False)
    close = df["close"]
    ema_series = indicators.ema(close, period)
    ema_now = float(ema_series.iloc[-1])
    ema_prev = float(ema_series.iloc[-2]) if len(ema_series) > 1 else ema_now
    price = float(close.iloc[-1])
    rising = ema_now > ema_prev
    return WeeklyTrend(up=(price > ema_now and rising), close=price, ema=ema_now, ema_rising=rising)
