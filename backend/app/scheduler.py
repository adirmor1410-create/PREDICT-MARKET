"""Centralized price scheduler (spec #9).

Instead of every consumer (each open chart, the signal watcher, every /api/live
poll) hitting the data provider on its own, a single background loop refreshes
the live price for all *subscribed* symbols into one shared cache:

    Scheduler ─▶ Market Data Provider ─▶ Cache ─▶ Users

Symbols are subscribed two ways: the server's watch list at startup, and any
symbol requested through /api/live (registered on demand). Consumers then read a
cached value — one provider call per symbol per interval, no matter how many
users are watching.
"""
from __future__ import annotations

import threading
import time
from typing import Any, Callable


class PriceScheduler:
    def __init__(self, provider, interval: float = 5.0,
                 initial_symbols: list[str] | None = None,
                 on_refresh: Callable[[dict[str, dict]], None] | None = None):
        self.provider = provider
        self.interval = max(1.0, float(interval))
        self._symbols: set[str] = {s.upper() for s in (initial_symbols or [])}
        self._cache: dict[str, dict[str, Any]] = {}   # symbol -> {price, ts}
        self._lock = threading.Lock()
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()
        self._last_refresh: float | None = None
        # Optional hook called with the price snapshot after each refresh — used
        # to resolve signal lifecycle / paper positions against fresh prices.
        self.on_refresh = on_refresh

    @property
    def has_live(self) -> bool:
        return hasattr(self.provider, "live_price")

    # --- subscription -----------------------------------------------------

    def subscribe(self, symbol: str) -> None:
        with self._lock:
            self._symbols.add(symbol.upper())

    def symbols(self) -> list[str]:
        with self._lock:
            return sorted(self._symbols)

    # --- reads ------------------------------------------------------------

    def get_price(self, symbol: str, max_age: float | None = None) -> dict | None:
        """Return the cached {price, ts} for a symbol, fetching once if it's not
        cached yet (or is staler than max_age). Also subscribes the symbol so
        future refreshes keep it warm."""
        symbol = symbol.upper()
        self.subscribe(symbol)
        with self._lock:
            entry = self._cache.get(symbol)
        age = (time.time() - entry["ts"]) if entry else None
        fresh_enough = entry is not None and (max_age is None or age <= max_age)
        if fresh_enough:
            return dict(entry)
        price = self._fetch(symbol)
        if price is None:
            return dict(entry) if entry else None
        return {"price": price, "ts": time.time()}

    def snapshot(self) -> dict[str, dict]:
        with self._lock:
            return {k: dict(v) for k, v in self._cache.items()}

    def status(self) -> dict[str, Any]:
        return {
            "running": bool(self._thread and self._thread.is_alive()),
            "interval": self.interval,
            "subscribed": self.symbols(),
            "cached": len(self._cache),
            "last_refresh": self._last_refresh,
        }

    # --- refresh ----------------------------------------------------------

    def _fetch(self, symbol: str) -> float | None:
        if not self.has_live:
            return None
        try:
            price = self.provider.live_price(symbol)
        except Exception:
            return None
        if price is None:
            return None
        price = float(price)
        with self._lock:
            self._cache[symbol] = {"price": price, "ts": time.time()}
        return price

    def refresh_once(self) -> int:
        """Refresh every subscribed symbol's price. Returns how many succeeded."""
        n = 0
        for sym in self.symbols():
            if self._fetch(sym) is not None:
                n += 1
        self._last_refresh = time.time()
        if self.on_refresh is not None:
            try:
                self.on_refresh(self.snapshot())
            except Exception:
                pass  # a resolver error must never kill the price loop
        return n

    # --- background loop --------------------------------------------------

    def start(self) -> None:
        if not self.has_live or (self._thread and self._thread.is_alive()):
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, name="price-scheduler",
                                        daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()

    def _loop(self) -> None:
        while not self._stop.is_set():
            try:
                self.refresh_once()
            except Exception:
                pass  # a bad refresh must never kill the loop
            self._stop.wait(self.interval)
