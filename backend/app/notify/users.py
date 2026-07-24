"""Telegram user registry + per-user alert preferences (spec #1 and #2).

Users connect by sending /start to the bot; we store their chat id here and
broadcast alerts to every *active* user whose preferences match the signal.
No manual TELEGRAM_CHAT_ID needed (that stays supported as a legacy fallback).

Everything is a small SQLite table so a personal/small-group deployment needs
no extra infrastructure.
"""
from __future__ import annotations

import json
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any

# Default preferences for a freshly-registered user: watch everything on the
# server list, both directions, no confidence floor, daily timeframe.
DEFAULT_PREFS: dict[str, Any] = {
    "symbols": [],              # empty = all symbols the server watches
    "min_confidence": 0,        # only alert at/above this confidence (0-100)
    "actions": ["BUY", "SELL"], # which directions to receive
    "timeframes": ["1D"],       # which timeframes to receive
}


def _norm_prefs(raw: dict | None) -> dict[str, Any]:
    p = dict(DEFAULT_PREFS)
    if raw:
        if isinstance(raw.get("symbols"), list):
            p["symbols"] = [str(s).upper() for s in raw["symbols"]]
        if raw.get("min_confidence") is not None:
            try:
                p["min_confidence"] = max(0, min(100, int(raw["min_confidence"])))
            except (TypeError, ValueError):
                pass
        if isinstance(raw.get("actions"), list) and raw["actions"]:
            p["actions"] = [str(a).upper() for a in raw["actions"]]
        if isinstance(raw.get("timeframes"), list) and raw["timeframes"]:
            p["timeframes"] = [str(t).upper() for t in raw["timeframes"]]
    return p


def wants(user: dict, signal: dict) -> bool:
    """Does this user's preferences accept this signal?"""
    prefs = user.get("prefs") or DEFAULT_PREFS
    action = str(signal.get("action", "")).upper()
    if prefs["actions"] and action not in prefs["actions"]:
        return False
    if float(signal.get("confidence", 0)) < float(prefs["min_confidence"]):
        return False
    tf = str(signal.get("timeframe", "1D")).upper()
    if prefs["timeframes"] and tf not in prefs["timeframes"]:
        return False
    symbols = prefs["symbols"]
    if symbols and str(signal.get("symbol", "")).upper() not in symbols:
        return False
    return True


class UserStore:
    """SQLite-backed registry of Telegram users and their alert preferences."""

    def __init__(self, db_path: str | Path = "users.sqlite"):
        self.db_path = Path(db_path)
        self._lock = threading.Lock()
        with sqlite3.connect(self.db_path) as con:
            con.execute(
                "CREATE TABLE IF NOT EXISTS telegram_users ("
                " chat_id TEXT PRIMARY KEY,"
                " username TEXT,"
                " active INTEGER NOT NULL DEFAULT 1,"
                " created_ts REAL NOT NULL,"
                " updated_ts REAL NOT NULL,"
                " prefs TEXT NOT NULL DEFAULT '{}')"
            )

    # --- registration -----------------------------------------------------

    def register(self, chat_id: str | int, username: str | None = None) -> dict:
        """Add a new user or re-activate an existing one. Idempotent."""
        chat_id = str(chat_id)
        now = time.time()
        with self._lock, sqlite3.connect(self.db_path) as con:
            row = con.execute(
                "SELECT prefs FROM telegram_users WHERE chat_id = ?", (chat_id,)
            ).fetchone()
            if row is None:
                con.execute(
                    "INSERT INTO telegram_users"
                    " (chat_id, username, active, created_ts, updated_ts, prefs)"
                    " VALUES (?, ?, 1, ?, ?, ?)",
                    (chat_id, username, now, now, json.dumps(DEFAULT_PREFS)),
                )
            else:
                con.execute(
                    "UPDATE telegram_users SET active = 1, username = COALESCE(?, username),"
                    " updated_ts = ? WHERE chat_id = ?",
                    (username, now, chat_id),
                )
        return self.get(chat_id)

    def deactivate(self, chat_id: str | int) -> bool:
        chat_id = str(chat_id)
        with self._lock, sqlite3.connect(self.db_path) as con:
            cur = con.execute(
                "UPDATE telegram_users SET active = 0, updated_ts = ? WHERE chat_id = ?",
                (time.time(), chat_id),
            )
            return cur.rowcount > 0

    # --- reads ------------------------------------------------------------

    def get(self, chat_id: str | int) -> dict | None:
        chat_id = str(chat_id)
        with sqlite3.connect(self.db_path) as con:
            row = con.execute(
                "SELECT chat_id, username, active, created_ts, updated_ts, prefs"
                " FROM telegram_users WHERE chat_id = ?", (chat_id,)
            ).fetchone()
        return self._row_to_dict(row) if row else None

    def active_users(self) -> list[dict]:
        with sqlite3.connect(self.db_path) as con:
            rows = con.execute(
                "SELECT chat_id, username, active, created_ts, updated_ts, prefs"
                " FROM telegram_users WHERE active = 1 ORDER BY created_ts"
            ).fetchall()
        return [self._row_to_dict(r) for r in rows]

    def all_users(self) -> list[dict]:
        with sqlite3.connect(self.db_path) as con:
            rows = con.execute(
                "SELECT chat_id, username, active, created_ts, updated_ts, prefs"
                " FROM telegram_users ORDER BY created_ts"
            ).fetchall()
        return [self._row_to_dict(r) for r in rows]

    def count_active(self) -> int:
        with sqlite3.connect(self.db_path) as con:
            return con.execute(
                "SELECT COUNT(*) FROM telegram_users WHERE active = 1"
            ).fetchone()[0]

    # --- preferences ------------------------------------------------------

    def set_prefs(self, chat_id: str | int, **changes) -> dict | None:
        """Merge preference changes for a user (only known keys are applied)."""
        chat_id = str(chat_id)
        user = self.get(chat_id)
        if user is None:
            return None
        prefs = dict(user["prefs"])
        for key in ("symbols", "min_confidence", "actions", "timeframes"):
            if key in changes and changes[key] is not None:
                prefs[key] = changes[key]
        prefs = _norm_prefs(prefs)
        with self._lock, sqlite3.connect(self.db_path) as con:
            con.execute(
                "UPDATE telegram_users SET prefs = ?, updated_ts = ? WHERE chat_id = ?",
                (json.dumps(prefs), time.time(), chat_id),
            )
        return self.get(chat_id)

    # --- helpers ----------------------------------------------------------

    @staticmethod
    def _row_to_dict(row) -> dict:
        chat_id, username, active, created_ts, updated_ts, prefs = row
        try:
            raw = json.loads(prefs) if prefs else {}
        except (ValueError, TypeError):
            raw = {}
        return {
            "chat_id": chat_id,
            "username": username,
            "active": bool(active),
            "created_ts": created_ts,
            "updated_ts": updated_ts,
            "prefs": _norm_prefs(raw),
        }
