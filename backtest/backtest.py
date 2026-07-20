#!/usr/bin/env python3
"""Backtesting harness: replay historical data through the decision engine.

Walk-forward: at each historical day, the engine sees only data up to that day
(no lookahead), produces its recommendation/score/levels, and the harness then
checks what price actually did — did the target get hit before the stop within
the horizon? Use this to validate confidence_score_weights before trusting
live signals.

Usage:
    python backtest/backtest.py AAPL                     # live data (yfinance)
    DATA_PROVIDER=synthetic python backtest/backtest.py DEMO --step 2
"""
from __future__ import annotations

import argparse
import sys
from collections import defaultdict
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.app.config import load_config                     # noqa: E402
from backend.app.data import make_provider                     # noqa: E402
from backend.app.data.provider import MarketDataProvider       # noqa: E402
from backend.app.engine.analyzer import analyze_ticker         # noqa: E402


def _strip_tz(df: pd.DataFrame) -> pd.DataFrame:
    if isinstance(df.index, pd.DatetimeIndex) and df.index.tz is not None:
        df = df.copy()
        df.index = df.index.tz_localize(None)
    return df


class ReplayProvider(MarketDataProvider):
    """Serves pre-fetched frames truncated at a cutoff date — the engine can
    never see the future."""

    def __init__(self, frames: dict[tuple[str, str], pd.DataFrame]):
        # Force every frame tz-naive so slicing by a tz-naive cutoff never hits
        # "Cannot compare tz-naive and tz-aware".
        self.frames = {k: _strip_tz(v) for k, v in frames.items()}
        self.cutoff: pd.Timestamp | None = None

    def fetch(self, symbol: str, timeframe: str, force: bool = False) -> pd.DataFrame:
        df = self.frames[(symbol.upper(), timeframe)]
        if self.cutoff is not None:
            df = df.loc[:self.cutoff]
        return df


def trade_outcome(daily: pd.DataFrame, i: int, entry: float, stop: float, target: float,
                  horizon: int) -> tuple[str, float]:
    """Walk forward from bar i+1: which level gets hit first within the horizon?"""
    window = daily.iloc[i + 1 : i + 1 + horizon]
    for _, bar in window.iterrows():
        # Conservative: if both levels are inside one bar's range, count the stop.
        if bar["low"] <= stop:
            return "stop", (stop - entry) / entry * 100
        if bar["high"] >= target:
            return "target", (target - entry) / entry * 100
    if len(window) == 0:
        return "open", 0.0
    last = float(window["close"].iloc[-1])
    return "expired", (last - entry) / entry * 100


def run_backtest(ticker: str, step: int, horizon: int, warmup: int) -> None:
    cfg = load_config()
    live = make_provider(cfg)
    symbols = [ticker, cfg["market_context"]["spy_symbol"],
               cfg["market_context"]["qqq_symbol"], cfg["market_context"]["vix_symbol"]]
    frames: dict[tuple[str, str], pd.DataFrame] = {}
    for sym in symbols:
        for tf in ("daily", "weekly", "4h"):
            try:
                frames[(sym.upper(), tf)] = live.fetch(sym, tf)
            except Exception as e:
                print(f"warning: no data for {sym} {tf}: {e}", file=sys.stderr)
                frames[(sym.upper(), tf)] = pd.DataFrame(
                    columns=["open", "high", "low", "close", "volume"]
                )

    replay = ReplayProvider(frames)
    daily = frames[(ticker.upper(), "daily")]
    n = len(daily)
    if n < warmup + horizon + 1:
        sys.exit(f"not enough daily history for {ticker}: {n} bars")

    rows = []
    attempts = 0
    failures = 0
    first_error: str | None = None
    for i in range(warmup, n - horizon, step):
        attempts += 1
        replay.cutoff = daily.index[i]
        try:
            res = analyze_ticker(ticker, replay, cfg)
        except Exception as e:  # never silently hide why an eval failed
            failures += 1
            if first_error is None:
                first_error = f"{type(e).__name__}: {e}"
            continue
        rec = res["recommendation"]
        risk = res["risk"]
        outcome, ret = ("n/a", 0.0)
        if rec in ("Strong Buy", "Buy") and risk["valid"]:
            outcome, ret = trade_outcome(
                daily, i, risk["entry"], risk["stop"], risk["target"], horizon
            )
        rows.append({
            "date": str(daily.index[i].date()),
            "recommendation": rec,
            "score": res["confidence_score"],
            "outcome": outcome,
            "return_pct": round(ret, 2),
        })

    if failures:
        print(f"note: {failures}/{attempts} evaluations failed. "
              f"First error: {first_error}", file=sys.stderr)
    _report(ticker, rows, horizon)


def _report(ticker: str, rows: list[dict], horizon: int) -> None:
    if not rows:
        print("no evaluations produced — every analysis attempt failed "
              "(see the error note above for the cause).")
        return
    by_rec: dict[str, list[dict]] = defaultdict(list)
    for r in rows:
        by_rec[r["recommendation"]].append(r)

    print(f"\nBacktest: {ticker}  ({len(rows)} evaluations, horizon {horizon} bars)")
    print("-" * 72)
    print(f"{'recommendation':<14} {'count':>6} {'avg score':>10} {'trades':>7} "
          f"{'wins':>5} {'losses':>7} {'win rate':>9} {'avg ret%':>9}")
    for rec in ("Strong Buy", "Buy", "Stay", "Sell"):
        group = by_rec.get(rec, [])
        if not group:
            continue
        avg_score = sum(g["score"] for g in group) / len(group)
        trades = [g for g in group if g["outcome"] in ("target", "stop", "expired")]
        wins = [t for t in trades if t["outcome"] == "target"]
        losses = [t for t in trades if t["outcome"] == "stop"]
        win_rate = f"{len(wins) / len(trades) * 100:.0f}%" if trades else "-"
        avg_ret = (
            f"{sum(t['return_pct'] for t in trades) / len(trades):+.2f}" if trades else "-"
        )
        print(f"{rec:<14} {len(group):>6} {avg_score:>10.1f} {len(trades):>7} "
              f"{len(wins):>5} {len(losses):>7} {win_rate:>9} {avg_ret:>9}")
    print("-" * 72)
    print("Signals are technical-rule outputs, not guaranteed predictions.")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("ticker")
    p.add_argument("--step", type=int, default=1, help="evaluate every Nth bar")
    p.add_argument("--horizon", type=int, default=40, help="bars to resolve each trade")
    p.add_argument("--warmup", type=int, default=250, help="bars of history before first eval")
    args = p.parse_args()
    run_backtest(args.ticker.upper(), args.step, args.horizon, args.warmup)


if __name__ == "__main__":
    main()
