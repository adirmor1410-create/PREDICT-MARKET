#!/usr/bin/env python3
"""Backtesting CLI: replay historical data through the decision engine.

Walk-forward: at each historical day the engine sees only data up to that day
(no lookahead), produces its recommendation/score/levels, and the harness checks
whether the target was hit before the stop within the horizon. The heavy lifting
lives in `backend.app.backtest` so the CLI and the API report identical numbers.

Usage:
    python backtest/backtest.py AAPL                     # live data (yfinance)
    DATA_PROVIDER=synthetic python backtest/backtest.py DEMO --step 2
"""
from __future__ import annotations

import argparse
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.app.backtest import (                              # noqa: E402
    ReplayProvider,
    run_backtest,
    trade_outcome,
)
from backend.app.config import load_config                      # noqa: E402
from backend.app.data import make_provider                      # noqa: E402

__all__ = ["ReplayProvider", "run_backtest", "trade_outcome", "main"]


def _report(res: dict) -> None:
    trades = res["trades"]
    m = res["metrics"]
    print(f"\nBacktest: {res['ticker']}  "
          f"({res['evaluations']} evaluations, horizon {res['horizon']} bars)")
    print("-" * 72)

    by_rec: dict[str, list[dict]] = defaultdict(list)
    for t in trades:
        by_rec[t["recommendation"]].append(t)
    print(f"{'recommendation':<14} {'trades':>7} {'avg score':>10} {'wins':>5} "
          f"{'losses':>7} {'win rate':>9} {'avg ret%':>9}")
    for rec in ("Strong Buy", "Buy"):
        group = by_rec.get(rec, [])
        if not group:
            continue
        resolved = [g for g in group if g["outcome"] in ("target", "stop", "expired")]
        wins = [g for g in resolved if g["return_pct"] > 0]
        losses = [g for g in resolved if g["return_pct"] <= 0]
        avg_score = sum(g["score"] for g in group) / len(group)
        win_rate = f"{len(wins) / len(resolved) * 100:.0f}%" if resolved else "-"
        avg_ret = (f"{sum(g['return_pct'] for g in resolved) / len(resolved):+.2f}"
                   if resolved else "-")
        print(f"{rec:<14} {len(resolved):>7} {avg_score:>10.1f} {len(wins):>5} "
              f"{len(losses):>7} {win_rate:>9} {avg_ret:>9}")

    print("-" * 72)
    pf = m["profit_factor"]
    pf_str = "∞" if pf is None else f"{pf:.2f}"
    print("Strategy metrics (all Buy/Strong Buy trades):")
    print(f"  total trades   : {m['total_trades']}")
    print(f"  win rate       : {m['win_rate']:.1f}%")
    print(f"  profit factor  : {pf_str}")
    print(f"  avg win        : {m['avg_win_pct']:+.2f}%")
    print(f"  avg loss       : {m['avg_loss_pct']:+.2f}%")
    print(f"  expectancy     : {m['expectancy_pct']:+.2f}% / trade")
    print(f"  max drawdown   : {m['max_drawdown_pct']:.2f}%")
    print("-" * 72)
    print("Signals are technical-rule outputs, not guaranteed predictions.")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("ticker")
    p.add_argument("--step", type=int, default=1, help="evaluate every Nth bar")
    p.add_argument("--horizon", type=int, default=40, help="bars to resolve each trade")
    p.add_argument("--warmup", type=int, default=250, help="bars of history before first eval")
    args = p.parse_args()

    cfg = load_config()
    provider = make_provider(cfg)
    try:
        res = run_backtest(args.ticker.upper(), provider, cfg,
                           step=args.step, horizon=args.horizon, warmup=args.warmup)
    except ValueError as e:
        sys.exit(str(e))
    if not res["trades"]:
        print("no Buy/Strong Buy trades were produced over this window.")
        return
    _report(res)


if __name__ == "__main__":
    main()
