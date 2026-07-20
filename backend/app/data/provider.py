"""Market data layer: provider interface + caching wrapper.

Timeframes: 'weekly', 'daily', '4h'. Every provider returns a DataFrame with
columns [open, high, low, close, volume] and a DatetimeIndex, containing only
CLOSED candles (the in-progress bar is dropped so breakout checks never fire
intrabar).
"""
from __future__ import annotations

import json
import sqlite3
import threading
import time
from abc import ABC, abstractmethod
from io import StringIO
from pathlib import Path

import pandas as pd

TIMEFRAMES = ("weekly", "daily", "4h")


class DataUnavailableError(Exception):
    """Raised when a provider cannot return data for a symbol/timeframe."""


class MarketDataProvider(ABC):
    @abstractmethod
    def fetch(self, symbol: str, timeframe: str) -> pd.DataFrame:
        """Return closed OHLCV candles for the symbol at the timeframe."""


class CachedProvider(MarketDataProvider):
    """TTL cache (in-memory + SQLite persistence) around any provider.

    4H bars refresh every few minutes; daily/weekly hold much longer, per
    data.ttl_seconds in config.
    """

    def __init__(self, inner: MarketDataProvider, cfg: dict, db_path: str | Path | None = None):
        self.inner = inner
        data_cfg = cfg["data"]
        self.ttls = {tf: float(v) for tf, v in data_cfg["ttl_seconds"].items()}
        self.db_path = Path(db_path or data_cfg.get("cache_db", "data_cache.sqlite"))
        self._mem: dict[tuple[str, str], tuple[float, pd.DataFrame]] = {}
        self._lock = threading.Lock()
        self._init_db()

    def _init_db(self) -> None:
        with sqlite3.connect(self.db_path) as con:
            con.execute(
                "CREATE TABLE IF NOT EXISTS ohlcv_cache ("
                " symbol TEXT NOT NULL, timeframe TEXT NOT NULL,"
                " fetched_at REAL NOT NULL, payload TEXT NOT NULL,"
                " PRIMARY KEY (symbol, timeframe))"
            )

    def _ttl(self, timeframe: str) -> float:
        return self.ttls.get(timeframe, 3600.0)

    def fetch(self, symbol: str, timeframe: str) -> pd.DataFrame:
        key = (symbol.upper(), timeframe)
        now = time.time()
        ttl = self._ttl(timeframe)

        with self._lock:
            hit = self._mem.get(key)
        if hit and now - hit[0] < ttl:
            return hit[1].copy()

        row = self._db_get(key)
        if row and now - row[0] < ttl:
            with self._lock:
                self._mem[key] = row
            return row[1].copy()

        try:
            df = self.inner.fetch(symbol, timeframe)
        except DataUnavailableError:
            # Provider down: serve stale data if we have any, else propagate.
            fallback = hit or row
            if fallback is not None:
                return fallback[1].copy()
            raise

        with self._lock:
            self._mem[key] = (now, df)
        self._db_put(key, now, df)
        return df.copy()

    def _db_get(self, key: tuple[str, str]) -> tuple[float, pd.DataFrame] | None:
        try:
            with sqlite3.connect(self.db_path) as con:
                cur = con.execute(
                    "SELECT fetched_at, payload FROM ohlcv_cache WHERE symbol=? AND timeframe=?",
                    key,
                )
                row = cur.fetchone()
        except sqlite3.Error:
            return None
        if not row:
            return None
        try:
            df = pd.read_json(StringIO(row[1]), orient="split")
            df.index = pd.to_datetime(df.index)
            return float(row[0]), df
        except ValueError:
            return None

    def _db_put(self, key: tuple[str, str], fetched_at: float, df: pd.DataFrame) -> None:
        try:
            payload = df.to_json(orient="split", date_format="iso")
            with sqlite3.connect(self.db_path) as con:
                con.execute(
                    "INSERT OR REPLACE INTO ohlcv_cache (symbol, timeframe, fetched_at, payload)"
                    " VALUES (?, ?, ?, ?)",
                    (*key, fetched_at, payload),
                )
        except sqlite3.Error:
            pass  # cache persistence is best-effort


def normalize_ohlcv(df: pd.DataFrame) -> pd.DataFrame:
    """Lower-case columns, keep the OHLCV set, drop rows with missing prices."""
    df = df.rename(columns={c: str(c).lower() for c in df.columns})
    cols = ["open", "high", "low", "close", "volume"]
    missing = [c for c in cols if c not in df.columns]
    if missing:
        raise DataUnavailableError(f"provider returned frame without columns: {missing}")
    out = df[cols].dropna(subset=["open", "high", "low", "close"])
    out["volume"] = out["volume"].fillna(0.0)
    # Normalize to a tz-naive DatetimeIndex so daily (often tz-naive) and
    # intraday (often tz-aware) frames can be compared/sliced together without
    # "Cannot compare tz-naive and tz-aware" errors downstream.
    if isinstance(out.index, pd.DatetimeIndex) and out.index.tz is not None:
        out.index = out.index.tz_localize(None)
    return out
