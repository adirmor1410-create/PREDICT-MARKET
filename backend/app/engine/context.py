"""Step 6: market context adjustment (SPY/QQQ trend + VIX regime).

Returns a small confidence adjustment in points: a breakout in a bullish
SPY/low-VIX tape gets a boost, one against the index trend or during a VIX
spike gets penalized. The adjustment is bounded by market_context.max_adjustment.
"""
from __future__ import annotations

from dataclasses import dataclass

import pandas as pd

from . import indicators


@dataclass
class MarketContext:
    spy_bullish: bool | None      # None = data unavailable
    qqq_bullish: bool | None
    vix_level: float | None
    vix_regime: str               # 'low' | 'normal' | 'spike' | 'unknown'
    adjustment: float             # confidence points, [-max_adjustment, +max_adjustment]
    description: str


def _index_bullish(df: pd.DataFrame | None, ema_period: int) -> bool | None:
    if df is None or len(df) < ema_period:
        return None
    close = df["close"]
    return float(close.iloc[-1]) > float(indicators.ema(close, ema_period).iloc[-1])


def assess_market_context(
    spy: pd.DataFrame | None,
    qqq: pd.DataFrame | None,
    vix: pd.DataFrame | None,
    cfg: dict,
) -> MarketContext:
    mc = cfg["market_context"]
    ema_period = int(cfg["ema_fast"])
    max_adj = float(mc.get("max_adjustment", 10))
    vix_low, vix_high = float(mc["vix_low"]), float(mc["vix_high"])

    spy_bull = _index_bullish(spy, ema_period)
    qqq_bull = _index_bullish(qqq, ema_period)

    vix_level: float | None = None
    vix_regime = "unknown"
    if vix is not None and len(vix) > 0:
        vix_level = float(vix["close"].iloc[-1])
        if vix_level < vix_low:
            vix_regime = "low"
        elif vix_level > vix_high:
            vix_regime = "spike"
        else:
            vix_regime = "normal"

    # Score each component in [-1, 1] and average the ones we have data for.
    parts: list[float] = []
    if spy_bull is not None:
        parts.append(1.0 if spy_bull else -1.0)
    if qqq_bull is not None:
        parts.append(1.0 if qqq_bull else -1.0)
    if vix_regime == "low":
        parts.append(1.0)
    elif vix_regime == "spike":
        parts.append(-1.0)
    elif vix_regime == "normal":
        parts.append(0.0)

    adjustment = (sum(parts) / len(parts)) * max_adj if parts else 0.0

    bits = []
    if spy_bull is not None:
        bits.append(f"SPY {'bullish' if spy_bull else 'bearish'}")
    if qqq_bull is not None:
        bits.append(f"QQQ {'bullish' if qqq_bull else 'bearish'}")
    if vix_level is not None:
        bits.append(f"VIX {vix_level:.1f} ({vix_regime})")
    description = ", ".join(bits) if bits else "market context unavailable"

    return MarketContext(
        spy_bullish=spy_bull,
        qqq_bullish=qqq_bull,
        vix_level=vix_level,
        vix_regime=vix_regime,
        adjustment=round(adjustment, 2),
        description=description,
    )
