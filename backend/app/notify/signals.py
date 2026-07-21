"""Signal watcher: periodically analyzes a server-side symbol list and sends a
Telegram alert when a NEW actionable signal appears.

A signal is 'actionable' when the recommendation clears the configured minimum
(Buy / Strong Buy) and the risk plan is valid with a concrete entry. Each signal
is de-duplicated by (ticker, as_of, recommendation) so the same setup on the same
closed candle is never sent twice.
"""
from __future__ import annotations

import sqlite3
import threading
import time
from pathlib import Path
from typing import Any, Callable

REC_RANK = {"Sell": 0, "Stay": 1, "Buy": 2, "Strong Buy": 3}


class SentStore:
    """Small SQLite dedupe log of already-sent signal keys."""

    def __init__(self, db_path: str | Path = "signals.sqlite"):
        self.db_path = Path(db_path)
        self._lock = threading.Lock()
        with sqlite3.connect(self.db_path) as con:
            con.execute(
                "CREATE TABLE IF NOT EXISTS sent_signals ("
                " key TEXT PRIMARY KEY, ts REAL NOT NULL)"
            )

    def was_sent(self, key: str) -> bool:
        with sqlite3.connect(self.db_path) as con:
            cur = con.execute("SELECT 1 FROM sent_signals WHERE key = ?", (key,))
            return cur.fetchone() is not None

    def mark(self, key: str) -> None:
        with self._lock, sqlite3.connect(self.db_path) as con:
            con.execute(
                "INSERT OR REPLACE INTO sent_signals (key, ts) VALUES (?, ?)",
                (key, time.time()),
            )


def signal_key(result: dict) -> str:
    return f"{result['ticker']}:{result['as_of']}:{result['recommendation']}"


def is_actionable(result: dict, min_recommendation: str = "Buy") -> bool:
    """A tradable 'get in now' signal: recommendation at/above the threshold and
    a valid risk plan with a real entry."""
    rec = result.get("recommendation", "Sell")
    if REC_RANK.get(rec, 0) < REC_RANK.get(min_recommendation, 2):
        return False
    risk = result.get("risk", {})
    return bool(risk.get("valid")) and risk.get("order_type") in ("market", "limit")


def signal_params(result: dict) -> dict[str, Any]:
    """Map an analysis result to Telegram send_signal kwargs."""
    risk = result["risk"]
    return {
        "symbol": result["ticker"],
        "entry_price": risk["entry"],
        "stop_price": risk["stop_loss"],
        "target_price": risk["take_profit"],
        "account_equity": risk["account_equity"],
        "risk_percent": risk["risk_pct"],
    }


class SignalWatcher:
    """Polls `symbols` on an interval and sends new signals via `notifier`.

    `analyze_fn(symbol) -> result dict` is injected so this is fully testable
    without the real engine or network.
    """

    def __init__(
        self,
        notifier,
        analyze_fn: Callable[[str], dict],
        symbols: list[str],
        min_recommendation: str = "Buy",
        poll_seconds: float = 300.0,
        sent_store: SentStore | None = None,
    ):
        self.notifier = notifier
        self.analyze_fn = analyze_fn
        self.symbols = symbols
        self.min_recommendation = min_recommendation
        self.poll_seconds = poll_seconds
        self.sent = sent_store or SentStore()
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()

    def run_once(self) -> list[dict[str, Any]]:
        """Analyze every watched symbol; send + record any new actionable signal.
        Returns a per-symbol summary (for logging/tests)."""
        summary = []
        for sym in self.symbols:
            try:
                result = self.analyze_fn(sym)
            except Exception as e:  # one bad symbol must not stop the batch
                summary.append({"symbol": sym, "status": "error", "error": str(e)[:200]})
                continue

            if not is_actionable(result, self.min_recommendation):
                summary.append({"symbol": sym, "status": "not_actionable",
                                "recommendation": result.get("recommendation")})
                continue

            key = signal_key(result)
            if self.sent.was_sent(key):
                summary.append({"symbol": sym, "status": "duplicate"})
                continue

            send = self.notifier.send_signal(**signal_params(result))
            if send.get("ok"):
                self.sent.mark(key)
                summary.append({"symbol": sym, "status": "sent"})
            else:
                summary.append({"symbol": sym, "status": "send_failed",
                                "error": send.get("error")})
        return summary

    # --- background loop ---
    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, name="signal-watcher", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()

    def _loop(self) -> None:
        while not self._stop.is_set():
            try:
                self.run_once()
            except Exception:
                pass  # never let the loop die on a transient error
            self._stop.wait(self.poll_seconds)
