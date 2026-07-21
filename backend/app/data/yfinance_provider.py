"""Yahoo Finance provider (free, no API key) via yfinance.

Weekly/daily come straight from Yahoo; 4H candles are resampled from 1-hour
bars (Yahoo has no native 4H interval). The last, still-forming candle of every
series is dropped so the engine only ever sees closed candles.

To swap in a paid provider (Polygon, Twelve Data, ...), implement
MarketDataProvider.fetch with the same contract and register it in
backend/app/data/__init__.py.
"""
from __future__ import annotations

import datetime as dt

import pandas as pd
import yfinance as yf

from .provider import DataUnavailableError, MarketDataProvider, normalize_ohlcv


class YFinanceProvider(MarketDataProvider):
    def __init__(self, cfg: dict):
        h = cfg["data"]["history"]
        self.daily_period = h.get("daily_period", "2y")
        self.weekly_period = h.get("weekly_period", "5y")
        self.intraday_period = h.get("intraday_period", "60d")

    def fetch(self, symbol: str, timeframe: str, force: bool = False) -> pd.DataFrame:
        try:
            if timeframe == "daily":
                raw = self._download(symbol, self.daily_period, "1d")
            elif timeframe == "weekly":
                raw = self._download(symbol, self.weekly_period, "1wk")
            elif timeframe == "4h":
                hourly = self._download(symbol, self.intraday_period, "1h")
                raw = _resample_4h(hourly)
            else:
                raise ValueError(f"unknown timeframe: {timeframe}")
        except DataUnavailableError:
            raise
        except Exception as e:
            raise DataUnavailableError(f"yfinance fetch failed for {symbol} {timeframe}: {e}") from e

        if raw.empty:
            raise DataUnavailableError(f"no data returned for {symbol} ({timeframe})")
        # Drop the still-forming bar: only closed candles reach the engine.
        return raw.iloc[:-1] if len(raw) > 1 else raw

    def live_price(self, symbol: str) -> float | None:
        """Most recent price from Yahoo's fast_info, falling back to the last
        1-minute close. Best-effort; returns None if unavailable."""
        try:
            fi = yf.Ticker(symbol).fast_info
            for key in ("last_price", "lastPrice", "last_close"):
                try:
                    v = fi[key] if not hasattr(fi, "get") else fi.get(key)
                except (KeyError, TypeError):
                    v = None
                if v:
                    return float(v)
        except Exception:
            pass
        try:
            intraday = yf.download(symbol, period="1d", interval="1m",
                                   auto_adjust=True, progress=False, threads=False)
            if intraday is not None and not intraday.empty:
                close = intraday["Close"]
                if hasattr(close, "iloc"):
                    val = close.iloc[-1]
                    return float(val.iloc[0] if hasattr(val, "iloc") else val)
        except Exception:
            pass
        return None

    def next_earnings(self, symbol: str) -> dt.date | None:
        """Next scheduled earnings date from Yahoo's calendar (best-effort)."""
        try:
            cal = yf.Ticker(symbol).calendar
        except Exception:
            return None
        dates = []
        if isinstance(cal, dict):
            dates = cal.get("Earnings Date") or []
        elif isinstance(cal, pd.DataFrame) and not cal.empty and "Earnings Date" in cal.index:
            dates = list(cal.loc["Earnings Date"].dropna())
        today = dt.date.today()
        future = []
        for d in dates:
            if isinstance(d, dt.datetime):
                d = d.date()
            if isinstance(d, dt.date) and d >= today:
                future.append(d)
        return min(future) if future else None

    def _download(self, symbol: str, period: str, interval: str) -> pd.DataFrame:
        df = yf.download(
            symbol,
            period=period,
            interval=interval,
            auto_adjust=True,
            progress=False,
            threads=False,
        )
        if df is None or df.empty:
            raise DataUnavailableError(f"no data for {symbol} @ {interval}")
        if isinstance(df.columns, pd.MultiIndex):
            df.columns = df.columns.get_level_values(0)
        return normalize_ohlcv(df)


def _resample_4h(hourly: pd.DataFrame) -> pd.DataFrame:
    out = (
        hourly.resample("4h")
        .agg(
            open=("open", "first"),
            high=("high", "max"),
            low=("low", "min"),
            close=("close", "last"),
            volume=("volume", "sum"),
        )
        .dropna(subset=["open", "high", "low", "close"])
    )
    return out
