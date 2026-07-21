"""Crypto support: symbol DB metadata, prebuilt list, asset-type filters, and
end-to-end analysis of a crypto ticker (no earnings, 24/7 data)."""
import importlib
import os

import pytest
from fastapi.testclient import TestClient

from backend.app import config as config_layer
from backend.app.data.symbols import (
    PREBUILT_LISTS,
    get_list_symbols,
    load_symbols,
    search_symbols,
)


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    workdir = tmp_path_factory.mktemp("crypto")
    os.environ["DATA_PROVIDER"] = "synthetic"
    os.environ["HISTORY_DB"] = str(workdir / "history.sqlite")
    os.chdir(workdir)
    config_layer.reset_config_cache()
    import backend.app.main as main

    importlib.reload(main)
    yield TestClient(main.app)
    config_layer.reset_config_cache()
    os.environ.pop("HISTORY_DB", None)


# --- Symbol database ------------------------------------------------------

def test_crypto_symbols_present_and_tagged():
    syms = {s["symbol"]: s for s in load_symbols()}
    assert "BTC-USD" in syms
    btc = syms["BTC-USD"]
    assert btc["asset_type"] == "crypto"
    assert btc["exchange"] == "CRYPTO"
    assert "crypto" in btc["indexes"]


def test_stocks_tagged_stock():
    syms = {s["symbol"]: s for s in load_symbols()}
    assert syms["AAPL"]["asset_type"] == "stock"


def test_crypto_prebuilt_list_registered():
    assert "crypto" in PREBUILT_LISTS


def test_crypto_list_ranked_majors_first():
    members = get_list_symbols("crypto")
    assert members[0] == "BTC-USD"
    assert members[1] == "ETH-USD"
    assert len(members) >= 20


def test_search_asset_type_filter():
    crypto = search_symbols("BTC", 10, asset_type="crypto")
    assert crypto and all(s["asset_type"] == "crypto" for s in crypto)
    # AAPL is a stock, so a crypto-typed search for it returns nothing.
    assert search_symbols("AAPL", 10, asset_type="crypto") == []


def test_cap_filter_ignored_for_crypto():
    # market_cap on crypto is a rank proxy, not dollars; a large-cap stock
    # filter must not silently drop the whole crypto list.
    members = get_list_symbols("crypto", cap="large")
    assert "BTC-USD" in members


# --- API ------------------------------------------------------------------

def test_lists_endpoint_includes_crypto(client):
    names = {l["name"]: l["count"] for l in client.get("/api/lists").json()["lists"]}
    assert "crypto" in names
    assert names["crypto"] >= 20


def test_list_members_crypto(client):
    body = client.get("/api/lists/crypto").json()
    assert body["symbols"][0] == "BTC-USD"


def test_search_endpoint_asset_type(client):
    r = client.get("/api/search", params={"q": "ETH", "asset_type": "crypto"})
    assert r.status_code == 200
    results = r.json()["results"]
    assert any(s["symbol"] == "ETH-USD" for s in results)


def test_search_rejects_bad_asset_type(client):
    assert client.get("/api/search", params={"q": "A", "asset_type": "bogus"}).status_code == 422


def test_analyze_crypto_ticker(client):
    r = client.get("/api/analyze/BTC-USD")
    assert r.status_code == 200
    body = r.json()
    assert body["ticker"] == "BTC-USD"
    assert body["recommendation"] in ("Strong Buy", "Buy", "Stay", "Sell")
    # Crypto has no earnings — the guard must be inert, never a crash.
    assert body["earnings"]["warning"] is False


def test_scan_crypto_list(client):
    symbols = client.get("/api/lists/crypto").json()["symbols"][:8]
    r = client.post("/api/scan", json={"tickers": symbols})
    assert r.status_code == 200
    assert r.json()["scanned"] == len(symbols)


def test_candles_for_crypto(client):
    r = client.get("/api/candles/BTC-USD", params={"timeframe": "daily"})
    assert r.status_code == 200
    body = r.json()
    assert len(body["candles"]) > 50
    assert "price_decimals" in body


# --- Fractional sizing & adaptive price precision -------------------------

def test_fractional_sizing_allows_sub_unit_positions():
    """A $10k account can't buy a whole $100k coin, but can buy a fraction.
    Whole-unit sizing would return 0 shares — fractional must not."""
    from backend.app.config import load_config
    from backend.app.engine.risk import build_risk_plan

    cfg = load_config()
    whole = build_risk_plan(100_000.0, 96_000.0, 2000.0, cfg,
                            account_equity=10_000, risk_pct=1.0, fractional=False)
    frac = build_risk_plan(100_000.0, 96_000.0, 2000.0, cfg,
                           account_equity=10_000, risk_pct=1.0, fractional=True)
    assert whole.shares == 0            # unbuyable as whole units
    assert 0 < frac.shares < 1          # but a fraction is affordable
    assert frac.fractional is True
    assert frac.position_value <= 10_000


def test_stock_sizing_stays_whole_units():
    from backend.app.config import load_config
    from backend.app.engine.risk import build_risk_plan

    cfg = load_config()
    plan = build_risk_plan(100.0, 95.0, 2.0, cfg,
                           account_equity=10_000, risk_pct=1.0, fractional=False)
    assert plan.shares == int(plan.shares)  # whole number


def test_round_price_adapts_to_magnitude():
    from backend.app.engine.util import price_decimals, round_price

    assert round_price(123.456) == 123.46          # stock: 2 dp
    assert round_price(0.00002345) == 0.00002345   # sub-cent crypto kept
    assert round_price(0.00002345) != 0.0          # not collapsed to zero
    assert price_decimals(50000) == 2
    assert price_decimals(0.00002) == 10


def test_low_priced_crypto_analysis_keeps_precision():
    """A synthetic low-priced coin must not report entry/stop as 0.00."""
    import numpy as np
    import pandas as pd

    from backend.app.config import load_config
    from backend.app.data.provider import MarketDataProvider
    from backend.app.engine.analyzer import analyze_ticker

    cfg = load_config()

    class PennyCoin(MarketDataProvider):
        def fetch(self, symbol, timeframe, force=False):
            n = 400 if timeframe == "daily" else 300
            rng = np.random.default_rng(1)
            closes = 0.00002 * (1 + np.cumsum(rng.normal(0, 0.01, n)) * 0.01)
            closes = np.abs(closes) + 1e-7
            idx = pd.date_range(end="2026-07-17", periods=n, freq="D")
            return pd.DataFrame({
                "open": closes, "high": closes * 1.02, "low": closes * 0.98,
                "close": closes, "volume": np.full(n, 1e9),
            }, index=idx)

    r = analyze_ticker("SHIB-USD", PennyCoin(), cfg, fractional=True)
    assert r["risk"]["entry"] > 0
    assert r["math"]["trend"]["price"] > 0
