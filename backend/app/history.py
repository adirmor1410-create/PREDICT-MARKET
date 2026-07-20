"""Analysis history log: every analysis is recorded to SQLite so you can see
what the system recommended in the past (score-over-time, CSV export)."""
from __future__ import annotations

import csv
import io
import sqlite3
import threading
import time
from pathlib import Path


class HistoryStore:
    def __init__(self, db_path: str | Path = "history.sqlite"):
        self.db_path = Path(db_path)
        self._lock = threading.Lock()
        with self._connect() as con:
            con.execute(
                "CREATE TABLE IF NOT EXISTS analyses ("
                " id INTEGER PRIMARY KEY AUTOINCREMENT,"
                " ticker TEXT NOT NULL,"
                " ts REAL NOT NULL,"
                " as_of TEXT NOT NULL,"
                " score REAL NOT NULL,"
                " recommendation TEXT NOT NULL,"
                " price REAL,"
                " source TEXT NOT NULL DEFAULT 'analyze')"
            )
            con.execute(
                "CREATE INDEX IF NOT EXISTS idx_analyses_ticker_ts"
                " ON analyses (ticker, ts DESC)"
            )

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(self.db_path)

    def record(self, result: dict, source: str = "analyze") -> None:
        """Best-effort: history must never fail an analysis request."""
        try:
            with self._lock, self._connect() as con:
                con.execute(
                    "INSERT INTO analyses (ticker, ts, as_of, score, recommendation, price, source)"
                    " VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (
                        result["ticker"],
                        time.time(),
                        result["as_of"],
                        float(result["confidence_score"]),
                        result["recommendation"],
                        result.get("math", {}).get("trend", {}).get("price"),
                        source,
                    ),
                )
        except sqlite3.Error:
            pass

    def list(self, ticker: str, limit: int = 30) -> list[dict]:
        with self._connect() as con:
            cur = con.execute(
                "SELECT ts, as_of, score, recommendation, price, source FROM analyses"
                " WHERE ticker = ? ORDER BY ts DESC LIMIT ?",
                (ticker.upper(), limit),
            )
            rows = cur.fetchall()
        return [
            {
                "timestamp": round(ts, 1),
                "as_of": as_of,
                "score": score,
                "recommendation": rec,
                "price": price,
                "source": source,
            }
            for ts, as_of, score, rec, price, source in rows
        ]

    def csv(self, ticker: str, limit: int = 1000) -> str:
        rows = self.list(ticker, limit)
        buf = io.StringIO()
        writer = csv.DictWriter(
            buf, fieldnames=["timestamp", "as_of", "score", "recommendation", "price", "source"]
        )
        writer.writeheader()
        writer.writerows(rows)
        return buf.getvalue()
