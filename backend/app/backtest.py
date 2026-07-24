"""Backtesting engine (spec #6): walk-forward replay of the decision engine plus
strategy performance metrics.

At each historical bar the engine sees only data up to that bar (no lookahead),
produces a recommendation + entry/stop/target, and we check what price actually
did next. From the resolved trades we compute the metrics a trader cares about:

    win rate, profit factor, max drawdown, average win, average loss, total trades

This module is shared by the CLI (`backtest/backtest.py`) and the API
(`GET /api/backtest/{ticker}`), so both report identical numbers.
"""
from __future__ import annotations

from typing import Any

import pandas as pd

from .data.provider import MarketDataProvider
from .engine.analyzer import analyze_ticker


def _strip_tz(df: pd.DataFrame) -> pd.DataFrame:
    if isinstance(df.index, pd.DatetimeIndex) and df.index.tz is not None:
        df = df.copy()
        df.index = df.index.tz_localize(None)
    return df


class ReplayProvider(MarketDataProvider):
    """Serves pre-fetched frames truncated at a cutoff date so the engine can
    never see the future."""

    def __init__(self, frames: dict[tuple[str, str], pd.DataFrame]):
        self.frames = {k: _strip_tz(v) for k, v in frames.items()}
        self.cutoff: pd.Timestamp | None = None

    def fetch(self, symbol: str, timeframe: str, force: bool = False) -> pd.DataFrame:
        df = self.frames.get((symbol.upper(), timeframe))
        if df is None:
            return pd.DataFrame(columns=["open", "high", "low", "close", "volume"])
        return df.loc[:self.cutoff] if self.cutoff is not None else df


def trade_outcome(daily: pd.DataFrame, i: int, entry: float, stop: float,
                  target: float, horizon: int) -> tuple[str, float]:
    """Walk forward from bar i+1: which level gets hit first within the horizon?"""
    window = daily.iloc[i + 1: i + 1 + horizon]
    for _, bar in window.iterrows():
        # Conservative: if both levels sit inside one bar's range, count the stop.
        if bar["low"] <= stop:
            return "stop", (stop - entry) / entry * 100
        if bar["high"] >= target:
            return "target", (target - entry) / entry * 100
    if len(window) == 0:
        return "open", 0.0
    last = float(window["close"].iloc[-1])
    return "expired", (last - entry) / entry * 100


def max_drawdown(returns_pct: list[float]) -> float:
    """Largest peak-to-trough drop of the compounded equity curve, in %.

    Trades are compounded in sequence (each return applied to running equity);
    the max drawdown is the worst decline from any prior peak. Returns a
    non-negative number (0 = never underwater)."""
    equity = 1.0
    peak = 1.0
    worst = 0.0
    for r in returns_pct:
        equity *= (1 + r / 100.0)
        peak = max(peak, equity)
        dd = (peak - equity) / peak * 100.0
        worst = max(worst, dd)
    return round(worst, 2)


def compute_metrics(trades: list[dict]) -> dict[str, Any]:
    """Summarize resolved trades into strategy performance metrics."""
    resolved = [t for t in trades if t["outcome"] in ("target", "stop", "expired")]
    wins = [t for t in resolved if t["return_pct"] > 0]
    losses = [t for t in resolved if t["return_pct"] <= 0]
    total = len(resolved)

    gross_profit = sum(t["return_pct"] for t in wins)
    gross_loss = abs(sum(t["return_pct"] for t in losses))
    if gross_loss > 0:
        profit_factor: float | None = round(gross_profit / gross_loss, 2)
    elif gross_profit > 0:
        profit_factor = None  # no losing trades -> undefined (infinite)
    else:
        profit_factor = 0.0

    return {
        "total_trades": total,
        "wins": len(wins),
        "losses": len(losses),
        "win_rate": round(len(wins) / total * 100, 1) if total else 0.0,
        "profit_factor": profit_factor,
        "avg_win_pct": round(gross_profit / len(wins), 2) if wins else 0.0,
        "avg_loss_pct": round(-gross_loss / len(losses), 2) if losses else 0.0,
        "avg_return_pct": round(sum(t["return_pct"] for t in resolved) / total, 2) if total else 0.0,
        "max_drawdown_pct": max_drawdown([t["return_pct"] for t in resolved]),
        "expectancy_pct": round(sum(t["return_pct"] for t in resolved) / total, 2) if total else 0.0,
    }


def run_backtest(
    ticker: str,
    provider: MarketDataProvider,
    cfg: dict,
    step: int = 1,
    horizon: int = 40,
    warmup: int = 250,
    take_recommendations: tuple[str, ...] = ("Strong Buy", "Buy"),
) -> dict[str, Any]:
    """Walk-forward backtest for one ticker. Returns metrics + the trade list."""
    mc = cfg["market_context"]
    symbols = [ticker, mc["spy_symbol"], mc["qqq_symbol"], mc["vix_symbol"]]
    frames: dict[tuple[str, str], pd.DataFrame] = {}
    for sym in symbols:
        for tf in ("daily", "weekly", "4h"):
            try:
                frames[(sym.upper(), tf)] = provider.fetch(sym, tf)
            except Exception:
                frames[(sym.upper(), tf)] = pd.DataFrame(
                    columns=["open", "high", "low", "close", "volume"])

    replay = ReplayProvider(frames)
    daily = frames[(ticker.upper(), "daily")]
    n = len(daily)
    if n < warmup + horizon + 1:
        raise ValueError(f"not enough daily history for {ticker}: {n} bars "
                         f"(need > {warmup + horizon + 1})")

    trades: list[dict] = []
    evaluations = 0
    for i in range(warmup, n - horizon, step):
        evaluations += 1
        replay.cutoff = daily.index[i]
        try:
            res = analyze_ticker(ticker, replay, cfg)
        except Exception:
            continue
        rec = res["recommendation"]
        risk = res["risk"]
        if rec in take_recommendations and risk.get("valid"):
            outcome, ret = trade_outcome(
                daily, i, risk["entry"], risk["stop_loss"], risk["take_profit"], horizon
            )
            trades.append({
                "date": str(daily.index[i].date()),
                "recommendation": rec,
                "score": res["confidence_score"],
                "entry": risk["entry"],
                "stop": risk["stop_loss"],
                "target": risk["take_profit"],
                "outcome": outcome,
                "return_pct": round(ret, 2),
            })

    return {
        "ticker": ticker.upper(),
        "evaluations": evaluations,
        "horizon": horizon,
        "step": step,
        "warmup": warmup,
        "metrics": compute_metrics(trades),
        "trades": trades,
    }
