"""Centralized price scheduler (#9): shared cache, on-demand subscription,
one provider call per symbol per refresh."""
from backend.app.scheduler import PriceScheduler


class CountingProvider:
    """Live-price provider that counts calls so we can prove the scheduler
    collapses many consumers into one fetch per refresh."""
    def __init__(self):
        self.calls = {}
        self.prices = {"BTC-USD": 100.0, "ETH-USD": 50.0}

    def live_price(self, symbol):
        self.calls[symbol] = self.calls.get(symbol, 0) + 1
        return self.prices.get(symbol.upper())


class NoLiveProvider:
    pass


def test_refresh_populates_cache():
    prov = CountingProvider()
    sched = PriceScheduler(prov, interval=5, initial_symbols=["BTC-USD", "ETH-USD"])
    n = sched.refresh_once()
    assert n == 2
    snap = sched.snapshot()
    assert snap["BTC-USD"]["price"] == 100.0
    assert snap["ETH-USD"]["price"] == 50.0


def test_get_price_serves_cache_without_refetch():
    prov = CountingProvider()
    sched = PriceScheduler(prov, interval=5, initial_symbols=["BTC-USD"])
    sched.refresh_once()                     # 1 call
    for _ in range(10):
        entry = sched.get_price("BTC-USD", max_age=999)  # fresh -> cached
        assert entry["price"] == 100.0
    assert prov.calls["BTC-USD"] == 1        # ten reads, still one provider call


def test_get_price_subscribes_on_demand():
    prov = CountingProvider()
    sched = PriceScheduler(prov, interval=5)
    assert "ETH-USD" not in sched.symbols()
    entry = sched.get_price("ETH-USD")       # unseen symbol -> fetch + subscribe
    assert entry["price"] == 50.0
    assert "ETH-USD" in sched.symbols()


def test_get_price_unknown_symbol_returns_none():
    sched = PriceScheduler(CountingProvider(), interval=5)
    assert sched.get_price("NOPE-USD") is None


def test_no_live_provider_is_inert():
    sched = PriceScheduler(NoLiveProvider(), interval=5, initial_symbols=["BTC-USD"])
    assert sched.has_live is False
    assert sched.refresh_once() == 0
    sched.start()  # no-op, must not raise
    assert sched.status()["running"] is False


def test_status_reports_state():
    prov = CountingProvider()
    sched = PriceScheduler(prov, interval=7, initial_symbols=["BTC-USD"])
    sched.refresh_once()
    st = sched.status()
    assert st["interval"] == 7
    assert "BTC-USD" in st["subscribed"]
    assert st["cached"] == 1
