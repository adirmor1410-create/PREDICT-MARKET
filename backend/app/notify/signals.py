"""Signal watcher: periodically analyzes a server-side symbol list and sends a
Telegram alert on every NEW breakout (BUY) or breakdown (SELL) event.

Each event is de-duplicated by the breakout candle (ticker + action + the date
of the candle that closed beyond the box), so the same breakout is alerted once,
not on every poll.
"""
from __future__ import annotations

import json
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any, Callable

from .users import UserStore, wants


def _volume_points(sig: dict) -> float | None:
    """The 'Volume' contribution from a signal's quality breakdown, if present."""
    for item in sig.get("quality") or []:
        if item.get("label") == "Volume":
            return float(item.get("points", 0))
    return None


def significant_change(old: dict, new: dict, cfg: dict | None = None) -> tuple[bool, list[str]]:
    """Decide whether a re-analysed signal changed enough to warrant an update
    (spec #5): a meaningful confidence move, better volume confirmation, or a
    shifted target / stop. Returns (changed, human-readable change reasons)."""
    cfg = cfg or {}
    conf_delta = float(cfg.get("min_confidence_delta", 10))
    level_pct = float(cfg.get("min_level_change_pct", 1.0))
    vol_delta = float(cfg.get("min_volume_points_delta", 5))
    reasons: list[str] = []

    dc = float(new.get("confidence", 0)) - float(old.get("confidence", 0))
    if abs(dc) >= conf_delta:
        reasons.append(f"Confidence {'up' if dc > 0 else 'down'} "
                       f"{old.get('confidence')}% → {new.get('confidence')}%")

    for level, label in (("take_profit", "Take-profit"), ("stop_loss", "Stop-loss")):
        o, n = old.get(level), new.get(level)
        if o and n and o != 0 and abs(n - o) / abs(o) * 100 >= level_pct:
            reasons.append(f"{label} moved {o:g} → {n:g}")

    ov, nv = _volume_points(old), _volume_points(new)
    if ov is not None and nv is not None and nv - ov >= vol_delta:
        reasons.append("Volume confirmation improved")

    return (bool(reasons), reasons)


class SentStore:
    """Small SQLite dedupe log of already-sent signal keys, plus the last-sent
    signal snapshot per key (used to detect significant changes for updates)."""

    def __init__(self, db_path: str | Path = "signals.sqlite"):
        self.db_path = Path(db_path)
        self._lock = threading.Lock()
        with sqlite3.connect(self.db_path) as con:
            con.execute(
                "CREATE TABLE IF NOT EXISTS sent_signals ("
                " key TEXT PRIMARY KEY, ts REAL NOT NULL)"
            )
            # Add the snapshot column on existing databases (idempotent migration).
            cols = {r[1] for r in con.execute("PRAGMA table_info(sent_signals)")}
            if "snapshot" not in cols:
                con.execute("ALTER TABLE sent_signals ADD COLUMN snapshot TEXT")

    def was_sent(self, key: str) -> bool:
        with sqlite3.connect(self.db_path) as con:
            cur = con.execute("SELECT 1 FROM sent_signals WHERE key = ?", (key,))
            return cur.fetchone() is not None

    def mark(self, key: str, snapshot: dict | None = None) -> None:
        snap = json.dumps(snapshot) if snapshot is not None else None
        with self._lock, sqlite3.connect(self.db_path) as con:
            con.execute(
                "INSERT OR REPLACE INTO sent_signals (key, ts, snapshot) VALUES (?, ?, ?)",
                (key, time.time(), snap),
            )

    def snapshot_of(self, key: str) -> dict | None:
        with sqlite3.connect(self.db_path) as con:
            row = con.execute("SELECT snapshot FROM sent_signals WHERE key = ?",
                              (key,)).fetchone()
        if not row or not row[0]:
            return None
        try:
            return json.loads(row[0])
        except (ValueError, TypeError):
            return None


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
        updates: dict | None = None,
    ):
        self.notifier = notifier
        self.analyze_fn = analyze_fn
        self.symbols = symbols
        self.alert_on = alert_on or ["breakout", "breakdown"]
        self.poll_seconds = poll_seconds
        self.sent = sent_store or SentStore()
        self.user_store = user_store
        self.on_sent = on_sent      # hook: called with the signal after a successful send
        self.updates = updates or {}
        self.updates_enabled = bool(self.updates.get("enabled", False))
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()

    def _broadcast(self, filter_sig: dict, send_one: Callable[[Any], dict]) -> dict:
        """Deliver via `send_one(chat_id)`. With a user store: to every active
        user whose preferences match `filter_sig`. Without one: the single
        configured chat (legacy). `send_one(None)` targets the default chat."""
        if self.user_store is None:
            return send_one(None)

        matched = [u for u in self.user_store.active_users() if wants(u, filter_sig)]
        if not matched:
            if getattr(self.notifier, "chat_id", None):
                return send_one(None)
            return {"ok": False, "error": "no matching registered users", "delivered": 0}

        delivered, last_error = 0, None
        for u in matched:
            res = send_one(u["chat_id"])
            if res.get("ok"):
                delivered += 1
            else:
                last_error = res.get("error")
        return {"ok": delivered > 0, "delivered": delivered,
                "recipients": len(matched), "error": last_error}

    def _dispatch(self, sig: dict) -> dict:
        def send_one(chat_id):
            return (self.notifier.send_signal(sig) if chat_id is None
                    else self.notifier.send_signal(sig, chat_id=chat_id))
        return self._broadcast(sig, send_one)

    def _dispatch_update(self, old: dict, new: dict, changes: list[str]) -> dict:
        def send_one(chat_id):
            return (self.notifier.send_update(old, new, changes) if chat_id is None
                    else self.notifier.send_update(old, new, changes, chat_id=chat_id))
        return self._broadcast(new, send_one)

    def _maybe_update(self, sym: str, key: str, sig: dict) -> dict:
        """For an already-sent signal, send an update if it changed significantly."""
        if not self.updates_enabled:
            return {"status": "duplicate", "event": sig["event"]}
        prev = self.sent.snapshot_of(key)
        if prev is None:
            return {"status": "duplicate", "event": sig["event"]}
        changed, changes = significant_change(prev, sig, self.updates)
        if not changed:
            return {"status": "duplicate", "event": sig["event"]}
        res = self._dispatch_update(prev, sig, changes)
        if res.get("ok"):
            self.sent.mark(key, snapshot=sig)   # refresh the baseline
            return {"status": "updated", "event": sig["event"], "changes": changes,
                    "delivered": res.get("delivered")}
        return {"status": "update_failed", "error": res.get("error")}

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
                # spec #5: the same breakout candle is not re-sent, but if the
                # signal changed materially we send a concise UPDATE instead.
                status = self._maybe_update(sym, key, sig)
                summary.append({"symbol": sym, **status})
                continue

            send = self._dispatch(sig)
            if send.get("ok"):
                self.sent.mark(key, snapshot=sig)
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
