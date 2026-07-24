"""Paper-trading simulator (spec #7).

A virtual trading account that automatically opens a position from every signal
and tracks profit/loss as prices move — so you can evaluate the strategy's real
performance without risking money.

- Each signal opens ONE virtual position sized to risk a fixed % of the current
  balance (entry->stop distance = the risk per unit).
- Positions close when price reaches the take-profit or stop-loss.
- The account balance compounds on realized P/L.
"""
from __future__ import annotations

import sqlite3
import threading
import time
from pathlib import Path
from typing import Any

from .lifecycle import SL_HIT, TP_HIT, SignalLifecycle


class PaperTrader:
    def __init__(self, db_path: str | Path = "paper.sqlite",
                 starting_balance: float = 10_000.0, risk_pct: float = 1.0):
        self.db_path = Path(db_path)
        self.starting_balance = float(starting_balance)
        self.risk_pct = float(risk_pct)
        self._lock = threading.Lock()
        with sqlite3.connect(self.db_path) as con:
            con.execute(
                "CREATE TABLE IF NOT EXISTS positions ("
                " signal_key TEXT PRIMARY KEY,"
                " symbol TEXT NOT NULL,"
                " action TEXT NOT NULL,"
                " entry REAL NOT NULL,"
                " stop REAL NOT NULL,"
                " target REAL NOT NULL,"
                " qty REAL NOT NULL,"
                " risk_amount REAL NOT NULL,"
                " opened_ts REAL NOT NULL,"
                " status TEXT NOT NULL DEFAULT 'open',"
                " exit_price REAL, pnl REAL, outcome TEXT, closed_ts REAL)"
            )
            con.execute("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v REAL)")
            row = con.execute("SELECT v FROM meta WHERE k = 'balance'").fetchone()
            if row is None:
                con.execute("INSERT INTO meta (k, v) VALUES ('balance', ?)",
                            (self.starting_balance,))

    # --- balance ----------------------------------------------------------

    def balance(self) -> float:
        with sqlite3.connect(self.db_path) as con:
            return float(con.execute("SELECT v FROM meta WHERE k='balance'").fetchone()[0])

    def _add_balance(self, con: sqlite3.Connection, delta: float) -> None:
        con.execute("UPDATE meta SET v = v + ? WHERE k = 'balance'", (float(delta),))

    # --- opening ----------------------------------------------------------

    def open_from_signal(self, signal: dict) -> dict | None:
        """Open a virtual position for a signal. Idempotent per dedupe_key."""
        key = signal["dedupe_key"]
        action = str(signal["action"]).upper()
        tp = signal.get("take_profit")
        sl = signal.get("stop_loss")
        lo, hi = signal.get("entry_low"), signal.get("entry_high")
        if tp is None or sl is None or lo is None or hi is None:
            return None
        entry = (float(lo) + float(hi)) / 2.0
        per_unit_risk = abs(entry - float(sl))
        if per_unit_risk <= 0:
            return None
        risk_amount = self.balance() * self.risk_pct / 100.0
        qty = risk_amount / per_unit_risk
        with self._lock, sqlite3.connect(self.db_path) as con:
            exists = con.execute("SELECT 1 FROM positions WHERE signal_key = ?",
                                 (key,)).fetchone()
            if exists:
                return self.get(key)
            con.execute(
                "INSERT INTO positions (signal_key, symbol, action, entry, stop,"
                " target, qty, risk_amount, opened_ts, status)"
                " VALUES (?,?,?,?,?,?,?,?,?, 'open')",
                (key, signal["symbol"].upper(), action, entry, float(sl), float(tp),
                 qty, risk_amount, time.time()),
            )
        return self.get(key)

    # --- closing ----------------------------------------------------------

    def _pnl(self, action: str, entry: float, exit_price: float, qty: float) -> float:
        if action.upper() == "BUY":
            return (exit_price - entry) * qty
        return (entry - exit_price) * qty

    def close(self, signal_key: str, exit_price: float, outcome: str) -> dict | None:
        with self._lock, sqlite3.connect(self.db_path) as con:
            row = con.execute(
                "SELECT action, entry, qty, status FROM positions WHERE signal_key = ?",
                (signal_key,)).fetchone()
            if row is None or row[3] != "open":
                return None
            action, entry, qty, _ = row
            pnl = self._pnl(action, float(entry), float(exit_price), float(qty))
            con.execute(
                "UPDATE positions SET status='closed', exit_price=?, pnl=?, outcome=?,"
                " closed_ts=? WHERE signal_key=?",
                (float(exit_price), pnl, outcome, time.time(), signal_key),
            )
            self._add_balance(con, pnl)
        return self.get(signal_key)

    def update_from_price(self, symbol: str, price: float) -> list[dict]:
        """Close any open positions on `symbol` whose TP/SL the price reached."""
        symbol = symbol.upper()
        price = float(price)
        closed: list[dict] = []
        for pos in self._open_for(symbol):
            outcome = SignalLifecycle.outcome_for(
                pos["action"], pos["target"], pos["stop"], price)
            if outcome in (TP_HIT, SL_HIT):
                res = self.close(pos["signal_key"], price, outcome)
                if res:
                    closed.append(res)
        return closed

    # --- reads ------------------------------------------------------------

    def get(self, signal_key: str) -> dict | None:
        with sqlite3.connect(self.db_path) as con:
            cur = con.execute("SELECT * FROM positions WHERE signal_key = ?", (signal_key,))
            cols = [c[0] for c in cur.description]
            row = cur.fetchone()
        return dict(zip(cols, row)) if row else None

    def _open_for(self, symbol: str) -> list[dict]:
        with sqlite3.connect(self.db_path) as con:
            cur = con.execute(
                "SELECT * FROM positions WHERE symbol = ? AND status = 'open'",
                (symbol.upper(),))
            cols = [c[0] for c in cur.description]
            return [dict(zip(cols, r)) for r in cur.fetchall()]

    def positions(self, status: str | None = None, limit: int = 200) -> list[dict]:
        q = "SELECT * FROM positions"
        args: tuple = ()
        if status:
            q += " WHERE status = ?"
            args = (status,)
        q += " ORDER BY opened_ts DESC LIMIT ?"
        args += (limit,)
        with sqlite3.connect(self.db_path) as con:
            cur = con.execute(q, args)
            cols = [c[0] for c in cur.description]
            return [dict(zip(cols, r)) for r in cur.fetchall()]

    def summary(self) -> dict[str, Any]:
        closed = self.positions(status="closed", limit=100000)
        wins = [p for p in closed if (p["pnl"] or 0) > 0]
        losses = [p for p in closed if (p["pnl"] or 0) <= 0]
        realized = sum(p["pnl"] or 0 for p in closed)
        bal = self.balance()
        return {
            "starting_balance": round(self.starting_balance, 2),
            "balance": round(bal, 2),
            "realized_pnl": round(realized, 2),
            "return_pct": round((bal - self.starting_balance) / self.starting_balance * 100, 2),
            "open_positions": len(self.positions(status="open", limit=100000)),
            "closed_positions": len(closed),
            "wins": len(wins),
            "losses": len(losses),
            "win_rate": round(len(wins) / len(closed) * 100, 1) if closed else 0.0,
            "risk_pct": self.risk_pct,
        }

    def reset(self) -> None:
        with self._lock, sqlite3.connect(self.db_path) as con:
            con.execute("DELETE FROM positions")
            con.execute("UPDATE meta SET v = ? WHERE k = 'balance'", (self.starting_balance,))
