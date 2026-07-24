"""Signal lifecycle tracking (spec #4).

Every signal is tracked from detection to resolution:

    DETECTED -> CONFIRMED -> SENT -> ACTIVE -> (TP_HIT | SL_HIT | EXPIRED)

- DETECTED  : the engine found a fresh breakout/breakdown this scan.
- CONFIRMED : it passed the alert filter (an alertable event).
- SENT      : delivered to at least one user.
- ACTIVE    : live, being tracked against its take-profit / stop-loss.
- TP_HIT / SL_HIT : price reached the target or the stop.
- EXPIRED   : neither level hit within the tracking window.

State advances as new prices arrive (via the price scheduler), so you always
know what happened to every signal you were sent.
"""
from __future__ import annotations

import sqlite3
import threading
import time
from pathlib import Path
from typing import Any

DETECTED = "detected"
CONFIRMED = "confirmed"
SENT = "sent"
ACTIVE = "active"
TP_HIT = "tp_hit"
SL_HIT = "sl_hit"
EXPIRED = "expired"

OPEN_STATES = (DETECTED, CONFIRMED, SENT, ACTIVE)
TERMINAL_STATES = (TP_HIT, SL_HIT, EXPIRED)

# How long an unresolved signal stays trackable before it expires (seconds).
DEFAULT_EXPIRY_SECONDS = 30 * 24 * 3600  # 30 days


class SignalLifecycle:
    def __init__(self, db_path: str | Path = "lifecycle.sqlite",
                 expiry_seconds: float = DEFAULT_EXPIRY_SECONDS):
        self.db_path = Path(db_path)
        self.expiry_seconds = float(expiry_seconds)
        self._lock = threading.Lock()
        with sqlite3.connect(self.db_path) as con:
            con.execute(
                "CREATE TABLE IF NOT EXISTS signals ("
                " dedupe_key TEXT PRIMARY KEY,"
                " symbol TEXT NOT NULL,"
                " action TEXT NOT NULL,"
                " timeframe TEXT,"
                " entry_low REAL, entry_high REAL,"
                " take_profit REAL, stop_loss REAL,"
                " confidence REAL,"
                " state TEXT NOT NULL,"
                " detected_ts REAL NOT NULL,"
                " sent_ts REAL,"
                " resolved_ts REAL,"
                " resolution_price REAL)"
            )
            con.execute("CREATE INDEX IF NOT EXISTS idx_signals_symbol_state"
                        " ON signals (symbol, state)")

    # --- recording --------------------------------------------------------

    def record(self, signal: dict, state: str = DETECTED) -> dict:
        """Insert a newly-detected signal (idempotent on dedupe_key)."""
        key = signal["dedupe_key"]
        now = time.time()
        with self._lock, sqlite3.connect(self.db_path) as con:
            exists = con.execute("SELECT 1 FROM signals WHERE dedupe_key = ?",
                                 (key,)).fetchone()
            if not exists:
                con.execute(
                    "INSERT INTO signals (dedupe_key, symbol, action, timeframe,"
                    " entry_low, entry_high, take_profit, stop_loss, confidence,"
                    " state, detected_ts) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                    (key, signal["symbol"].upper(), signal["action"],
                     signal.get("timeframe"), signal.get("entry_low"),
                     signal.get("entry_high"), signal.get("take_profit"),
                     signal.get("stop_loss"), signal.get("confidence"),
                     state, now),
                )
        return self.get(key)

    def set_state(self, key: str, state: str) -> None:
        with self._lock, sqlite3.connect(self.db_path) as con:
            con.execute("UPDATE signals SET state = ? WHERE dedupe_key = ?", (state, key))

    def mark_sent(self, key: str) -> None:
        """Advance to SENT (then ACTIVE for tracking) and stamp the send time."""
        with self._lock, sqlite3.connect(self.db_path) as con:
            con.execute(
                "UPDATE signals SET state = ?, sent_ts = COALESCE(sent_ts, ?)"
                " WHERE dedupe_key = ?", (ACTIVE, time.time(), key),
            )

    def record_and_send(self, signal: dict) -> dict:
        """Convenience for the watcher's on_sent hook: ensure the signal exists,
        then move it to ACTIVE tracking."""
        self.record(signal, state=CONFIRMED)
        self.mark_sent(signal["dedupe_key"])
        return self.get(signal["dedupe_key"])

    # --- resolution -------------------------------------------------------

    def resolve(self, key: str, resolution: str, price: float) -> None:
        with self._lock, sqlite3.connect(self.db_path) as con:
            con.execute(
                "UPDATE signals SET state = ?, resolved_ts = ?, resolution_price = ?"
                " WHERE dedupe_key = ?", (resolution, time.time(), float(price), key),
            )

    @staticmethod
    def outcome_for(action: str, tp: float, sl: float, price: float) -> str | None:
        """Which terminal state (if any) does this price trigger?"""
        if action.upper() == "BUY":
            if price >= tp:
                return TP_HIT
            if price <= sl:
                return SL_HIT
        else:  # SELL / short
            if price <= tp:
                return TP_HIT
            if price >= sl:
                return SL_HIT
        return None

    def update_from_price(self, symbol: str, price: float) -> list[dict]:
        """Advance every open signal for `symbol` given a new price. Returns the
        signals that just resolved (so callers can notify / journal them)."""
        symbol = symbol.upper()
        price = float(price)
        resolved: list[dict] = []
        now = time.time()
        for sig in self._open_for(symbol):
            tp, sl = sig["take_profit"], sig["stop_loss"]
            if tp is None or sl is None:
                continue
            outcome = self.outcome_for(sig["action"], tp, sl, price)
            if outcome is None and now - sig["detected_ts"] > self.expiry_seconds:
                outcome = EXPIRED
            if outcome is not None:
                self.resolve(sig["dedupe_key"], outcome,
                             price if outcome != EXPIRED else price)
                sig["state"] = outcome
                sig["resolution_price"] = price
                resolved.append(sig)
        return resolved

    # --- reads ------------------------------------------------------------

    def get(self, key: str) -> dict | None:
        with sqlite3.connect(self.db_path) as con:
            row = con.execute("SELECT * FROM signals WHERE dedupe_key = ?", (key,)).fetchone()
            cols = [c[0] for c in con.execute("SELECT * FROM signals LIMIT 0").description]
        return dict(zip(cols, row)) if row else None

    def _open_for(self, symbol: str) -> list[dict]:
        placeholders = ",".join("?" * len(OPEN_STATES))
        with sqlite3.connect(self.db_path) as con:
            cur = con.execute(
                f"SELECT * FROM signals WHERE symbol = ? AND state IN ({placeholders})",
                (symbol.upper(), *OPEN_STATES),
            )
            cols = [c[0] for c in cur.description]
            rows = cur.fetchall()
        return [dict(zip(cols, r)) for r in rows]

    def active(self) -> list[dict]:
        placeholders = ",".join("?" * len(OPEN_STATES))
        with sqlite3.connect(self.db_path) as con:
            cur = con.execute(
                f"SELECT * FROM signals WHERE state IN ({placeholders})"
                " ORDER BY detected_ts DESC", OPEN_STATES,
            )
            cols = [c[0] for c in cur.description]
            return [dict(zip(cols, r)) for r in cur.fetchall()]

    def list_recent(self, limit: int = 100) -> list[dict]:
        with sqlite3.connect(self.db_path) as con:
            cur = con.execute("SELECT * FROM signals ORDER BY detected_ts DESC LIMIT ?",
                              (limit,))
            cols = [c[0] for c in cur.description]
            return [dict(zip(cols, r)) for r in cur.fetchall()]

    def stats(self) -> dict[str, Any]:
        with sqlite3.connect(self.db_path) as con:
            rows = con.execute("SELECT state, COUNT(*) FROM signals GROUP BY state").fetchall()
        by_state = {s: n for s, n in rows}
        resolved = sum(by_state.get(s, 0) for s in TERMINAL_STATES)
        wins = by_state.get(TP_HIT, 0)
        return {
            "by_state": by_state,
            "total": sum(by_state.values()),
            "open": sum(by_state.get(s, 0) for s in OPEN_STATES),
            "resolved": resolved,
            "win_rate": round(wins / resolved * 100, 1) if resolved else 0.0,
        }
