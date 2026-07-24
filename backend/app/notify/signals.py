"""Signal watcher: periodically analyzes a server-side symbol list and sends a
Telegram alert on every NEW breakout (BUY) or breakdown (SELL) event.

Each event is de-duplicated by the breakout candle (ticker + action + the date
of the candle that closed beyond the box), so the same breakout is alerted once,
not on every poll.
"""
from __future__ import annotations

import sqlite3
import threading
import time
from pathlib import Path
from typing import Any, Callable

from .users import UserStore, wants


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


def event_signal(result: dict) -> dict | None:
    """The directional signal on this analysis, if a breakout/breakdown fired."""
    return result.get("signal")


def is_alertable(result: dict, alert_on: list[str]) -> bool:
    sig = event_signal(result)
    return sig is not None and sig.get("event") in alert_on


class SignalWatcher:
    """Polls `symbols` on an interval and sends new breakout/breakdown events.

    `analyze_fn(symbol) -> result dict` is injected so this is fully testable
    without the real engine or network.
    """

    def __init__(
        self,
        notifier,
        analyze_fn: Callable[[str], dict],
        symbols: list[str],
        alert_on: list[str] | None = None,
        poll_seconds: float = 300.0,
        sent_store: SentStore | None = None,
        user_store: UserStore | None = None,
        on_sent: Callable[[dict], None] | None = None,
    ):
        self.notifier = notifier
        self.analyze_fn = analyze_fn
        self.symbols = symbols
        self.alert_on = alert_on or ["breakout", "breakdown"]
        self.poll_seconds = poll_seconds
        self.sent = sent_store or SentStore()
        self.user_store = user_store
        self.on_sent = on_sent      # hook: called with the signal after a successful send
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()

    def _dispatch(self, sig: dict) -> dict:
        """Deliver a signal. With a user store: broadcast to every active user
        whose preferences match (returns ok if at least one delivery succeeds).
        Without one: fall back to the single configured chat (legacy behaviour)."""
        if self.user_store is None:
            return self.notifier.send_signal(sig)

        users = self.user_store.active_users()
        matched = [u for u in users if wants(u, sig)]
        if not matched:
            # No registered recipients — fall back to a legacy single chat if set.
            if getattr(self.notifier, "chat_id", None):
                return self.notifier.send_signal(sig)
            return {"ok": False, "error": "no matching registered users", "delivered": 0}

        delivered, last_error = 0, None
        for u in matched:
            res = self.notifier.send_signal(sig, chat_id=u["chat_id"])
            if res.get("ok"):
                delivered += 1
            else:
                last_error = res.get("error")
        return {"ok": delivered > 0, "delivered": delivered,
                "recipients": len(matched), "error": last_error}

    def run_once(self) -> list[dict[str, Any]]:
        """Analyze every watched symbol; send + record any new breakout/breakdown.
        Returns a per-symbol summary (for logging/tests)."""
        summary = []
        for sym in self.symbols:
            try:
                result = self.analyze_fn(sym)
            except Exception as e:  # one bad symbol must not stop the batch
                summary.append({"symbol": sym, "status": "error", "error": str(e)[:200]})
                continue

            if not is_alertable(result, self.alert_on):
                summary.append({"symbol": sym, "status": "no_event"})
                continue

            sig = event_signal(result)
            key = sig["dedupe_key"]
            if self.sent.was_sent(key):
                summary.append({"symbol": sym, "status": "duplicate", "event": sig["event"]})
                continue

            send = self._dispatch(sig)
            if send.get("ok"):
                self.sent.mark(key)
                if self.on_sent is not None:
                    try:
                        self.on_sent(sig)
                    except Exception:
                        pass  # lifecycle/paper hooks must never break delivery
                summary.append({"symbol": sym, "status": "sent",
                                "event": sig["event"], "action": sig["action"],
                                "delivered": send.get("delivered")})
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
