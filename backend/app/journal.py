"""Trade journal (spec #8).

After receiving a signal a user records what they actually did — entered the
trade, ignored it, or are watching it — plus free-form notes. Later we compare
the user's decisions against how the signals actually resolved (via the signal
lifecycle), so you can see whether your discretion helped or hurt: did the
signals you ignored go on to hit target? did the ones you took work out?
"""
from __future__ import annotations

import sqlite3
import threading
import time
from pathlib import Path
from typing import Any

from .lifecycle import SL_HIT, TERMINAL_STATES, TP_HIT, SignalLifecycle

ENTERED = "entered"
IGNORED = "ignored"
WATCHING = "watching"
DECISIONS = (ENTERED, IGNORED, WATCHING)


class TradeJournal:
    def __init__(self, db_path: str | Path = "journal.sqlite"):
        self.db_path = Path(db_path)
        self._lock = threading.Lock()
        with sqlite3.connect(self.db_path) as con:
            con.execute(
                "CREATE TABLE IF NOT EXISTS journal ("
                " id INTEGER PRIMARY KEY AUTOINCREMENT,"
                " signal_key TEXT,"
                " symbol TEXT,"
                " decision TEXT NOT NULL,"
                " notes TEXT,"
                " ts REAL NOT NULL)"
            )
            con.execute("CREATE INDEX IF NOT EXISTS idx_journal_key"
                        " ON journal (signal_key)")

    def record(self, signal_key: str | None, symbol: str | None,
               decision: str, notes: str = "") -> dict:
        decision = decision.lower().strip()
        if decision not in DECISIONS:
            raise ValueError(f"decision must be one of {DECISIONS}, got {decision!r}")
        with self._lock, sqlite3.connect(self.db_path) as con:
            cur = con.execute(
                "INSERT INTO journal (signal_key, symbol, decision, notes, ts)"
                " VALUES (?,?,?,?,?)",
                (signal_key, (symbol or "").upper() or None, decision, notes, time.time()),
            )
            entry_id = cur.lastrowid
        return self.get(entry_id)

    def get(self, entry_id: int) -> dict | None:
        with sqlite3.connect(self.db_path) as con:
            cur = con.execute("SELECT * FROM journal WHERE id = ?", (entry_id,))
            cols = [c[0] for c in cur.description]
            row = cur.fetchone()
        return dict(zip(cols, row)) if row else None

    def list(self, limit: int = 200) -> list[dict]:
        with sqlite3.connect(self.db_path) as con:
            cur = con.execute("SELECT * FROM journal ORDER BY ts DESC LIMIT ?", (limit,))
            cols = [c[0] for c in cur.description]
            return [dict(zip(cols, r)) for r in cur.fetchall()]

    def compare_to_system(self, lifecycle: SignalLifecycle) -> dict[str, Any]:
        """Compare the user's decisions to how the signals actually resolved.

        For journaled signals whose lifecycle has resolved, count how the ones
        the user ENTERED worked out vs the ones they IGNORED (missed winners /
        dodged losers)."""
        buckets: dict[str, dict[str, int]] = {
            d: {"resolved": 0, "tp": 0, "sl": 0} for d in DECISIONS
        }
        seen: set[str] = set()
        for entry in self.list(limit=100000):
            key = entry["signal_key"]
            decision = entry["decision"]
            if not key or key in seen or decision not in buckets:
                continue
            seen.add(key)                       # latest decision per signal wins
            sig = lifecycle.get(key)
            if not sig or sig["state"] not in TERMINAL_STATES:
                continue
            b = buckets[decision]
            b["resolved"] += 1
            if sig["state"] == TP_HIT:
                b["tp"] += 1
            elif sig["state"] == SL_HIT:
                b["sl"] += 1

        def rate(b: dict) -> float:
            return round(b["tp"] / b["resolved"] * 100, 1) if b["resolved"] else 0.0

        entered, ignored = buckets[ENTERED], buckets[IGNORED]
        insight = ""
        if entered["resolved"] and ignored["resolved"]:
            if rate(ignored) > rate(entered):
                insight = ("Signals you ignored hit target more often than the ones "
                           "you took — consider trusting the system more.")
            elif rate(entered) > rate(ignored):
                insight = ("Signals you took outperformed the ones you skipped — your "
                           "discretion is adding value.")
            else:
                insight = "Your entered and ignored signals resolved at a similar rate."
        return {
            "entered": {**entered, "win_rate": rate(entered)},
            "ignored": {**ignored, "win_rate": rate(ignored),
                        "missed_winners": ignored["tp"]},
            "watching": {**buckets[WATCHING], "win_rate": rate(buckets[WATCHING])},
            "insight": insight,
        }
