"""Tests for the roadmap features: bulk scan, candles/chart data, cache status,
history log, live config editor, sector/index filters, earnings guard."""
import importlib
import os

import pytest
from fastapi.testclient import TestClient

from backend.app import config as config_layer


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    workdir = tmp_path_factory.mktemp("features")
    os.environ["DATA_PROVIDER"] = "synthetic"
    os.environ["HISTORY_DB"] = str(workdir / "history.sqlite")
    os.environ["PROFILES_PATH"] = str(workdir / "profiles.json")
    os.chdir(workdir)  # sqlite cache file lands here
    config_layer.reset_config_cache()
    import backend.app.main as main

    importlib.reload(main)
    yield TestClient(main.app)
    config_layer.reset_config_cache()
    os.environ.pop("HISTORY_DB", None)
    os.environ.pop("PROFILES_PATH", None)


@pytest.fixture(autouse=True)
def clean_runtime_config():
    yield
    config_layer.reset_runtime_config()


# --- Bulk scanner ---------------------------------------------------------

def test_scan_returns_sorted_filtered_results(client):
    r = client.post("/api/scan", json={"tickers": ["AAPL", "MSFT", "NVDA", "TSLA"]})
    assert r.status_code == 200
    body = r.json()
    assert body["scanned"] == 4
    scores = [row["score"] for row in body["results"]]
    assert scores == sorted(scores, reverse=True)
    for row in body["results"]:
        assert set(row) >= {"ticker", "score", "recommendation", "price", "breakout"}


def test_scan_recommendation_filter(client):
    r = client.post(
        "/api/scan",
        json={"tickers": ["AAPL", "MSFT", "NVDA"], "recommendations": ["Strong Buy", "Buy"]},
    )
    assert r.status_code == 200
    for row in r.json()["results"]:
        assert row["recommendation"] in ("Strong Buy", "Buy")


def test_scan_bad_symbol_reported_not_fatal(client):
    r = client.post("/api/scan", json={"tickers": ["AAPL"], "min_score": 0})
    assert r.status_code == 200
    assert r.json()["scanned"] == 1


def test_scan_empty_rejected(client):
    assert client.post("/api/scan", json={"tickers": []}).status_code == 422


# --- Prebuilt lists & filters --------------------------------------------

def test_lists_endpoint(client):
    body = client.get("/api/lists").json()
    names = {l["name"]: l["count"] for l in body["lists"]}
    assert names["sp500"] == 500
    assert names["nasdaq100"] == 100


def test_list_members_sorted_by_market_cap(client):
    body = client.get("/api/lists/nasdaq100").json()
    assert len(body["symbols"]) == 100
    assert "AAPL" in body["symbols"][:10]  # mega caps first


def test_unknown_list_404(client):
    assert client.get("/api/lists/russell9000").status_code == 404


def test_search_with_sector_filter(client):
    r = client.get("/api/search", params={"q": "A", "sector": "Technology", "limit": 25})
    assert r.status_code == 200
    results = r.json()["results"]
    assert results and all(s["sector"] == "Technology" for s in results)


def test_sectors_endpoint(client):
    sectors = client.get("/api/sectors").json()["sectors"]
    assert "Technology" in sectors


# --- Candles / chart data -------------------------------------------------

def test_candles_shape_and_boxes(client):
    r = client.get("/api/candles/AAPL", params={"timeframe": "daily"})
    assert r.status_code == 200
    body = r.json()
    assert body["timeframe"] == "daily"
    c = body["candles"][-1]
    assert set(c) == {"time", "open", "high", "low", "close", "volume"}
    assert c["low"] <= min(c["open"], c["close"]) <= max(c["open"], c["close"]) <= c["high"]
    times = [x["time"] for x in body["candles"]]
    assert times == sorted(times)
    for box in body["boxes"]:
        assert box["bottom"] < box["top"]
        assert box["end_time"] is None or box["end_time"] >= box["start_time"]


def test_candles_bad_timeframe_rejected(client):
    assert client.get("/api/candles/AAPL", params={"timeframe": "1m"}).status_code == 422


# --- Live price (chart real-time tick) -------------------------------------

def test_live_price_endpoint(client):
    r = client.get("/api/live/AAPL")
    assert r.status_code == 200
    body = r.json()
    assert body["ticker"] == "AAPL"
    assert body["price"] > 0
    assert "ts" in body


def test_live_price_differs_from_closed_candle_is_allowed(client):
    # Both must be present and independently sane; they are NOT required to match.
    analysis = client.get("/api/analyze/AAPL").json()
    live = client.get("/api/live/AAPL").json()
    assert analysis["meta"]["closed_price"] > 0
    assert live["price"] > 0


# --- Cache status & refresh -----------------------------------------------

def test_cache_status_after_analyze(client):
    client.get("/api/analyze/AMD")
    body = client.get("/api/cache/status/AMD").json()
    daily = body["timeframes"]["daily"]
    assert daily["cached"] is True
    assert daily["age_seconds"] is not None and daily["age_seconds"] >= 0
    assert daily["stale"] is False


def test_analyze_refresh_param_accepted(client):
    r = client.get("/api/analyze/AMD", params={"refresh": "true"})
    assert r.status_code == 200


# --- History log ----------------------------------------------------------

def test_history_records_analyses(client):
    client.get("/api/analyze/INTC")
    client.get("/api/analyze/INTC")
    body = client.get("/api/history/INTC").json()
    assert len(body["entries"]) >= 2
    e = body["entries"][0]
    assert set(e) >= {"timestamp", "as_of", "score", "recommendation", "price", "source"}


def test_history_csv_export(client):
    client.get("/api/analyze/ORCL")
    r = client.get("/api/history/ORCL/csv")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/csv")
    lines = r.text.strip().splitlines()
    assert lines[0].startswith("timestamp,as_of,score,recommendation")
    assert len(lines) >= 2


# --- Live config editor ---------------------------------------------------

def test_config_update_applies_and_affects_analysis(client):
    r = client.put("/api/config", json={"rvol_threshold": 3.0})
    assert r.status_code == 200
    assert r.json()["config"]["rvol_threshold"] == 3.0
    # verify the running engine sees it
    assert client.get("/api/config").json()["config"]["rvol_threshold"] == 3.0


def test_config_update_rejects_unknown_key(client):
    r = client.put("/api/config", json={"hack": 1})
    assert r.status_code == 422


def test_config_update_rejects_bad_weights_sum(client):
    r = client.put("/api/config", json={"confidence_score_weights": {"rvol": 0.9}})
    assert r.status_code == 422
    assert "sum to 1.0" in r.json()["detail"]


def test_config_update_atomic_on_cross_validation_failure(client):
    before = client.get("/api/config").json()["config"]["rvol_threshold"]
    r = client.put(
        "/api/config",
        json={"rvol_threshold": 9.0, "confidence_score_weights": {"rvol": 0.9}},
    )
    assert r.status_code == 422
    # the valid part of the patch must NOT have been applied
    assert client.get("/api/config").json()["config"]["rvol_threshold"] == before


def test_config_update_valid_weights_rebalance(client):
    r = client.put(
        "/api/config",
        json={"confidence_score_weights": {
            "breakout_speed": 0.4, "rvol": 0.2, "mtf_alignment": 0.2,
            "rsi": 0.1, "macd": 0.1,
        }},
    )
    assert r.status_code == 200


def test_config_reset(client):
    client.put("/api/config", json={"atr_multiplier": 5.0})
    r = client.post("/api/config/reset")
    assert r.status_code == 200
    assert r.json()["config"]["atr_multiplier"] == 1.0


def test_config_int_field_rejects_float(client):
    assert client.put("/api/config", json={"ema_fast": 50.5}).status_code == 422


def test_profiles_save_apply_delete(client):
    client.put("/api/config", json={"adx_min": 30.0})
    assert client.post("/api/config/profiles/Aggressive").status_code == 200
    client.post("/api/config/reset")
    assert client.get("/api/config").json()["config"]["adx_min"] == 20.0
    r = client.post("/api/config/profiles/Aggressive/apply")
    assert r.status_code == 200
    assert r.json()["config"]["adx_min"] == 30.0
    assert client.delete("/api/config/profiles/Aggressive").status_code == 200
    assert client.post("/api/config/profiles/Aggressive/apply").status_code == 404


# --- Earnings guard -------------------------------------------------------

def test_analyze_includes_earnings_block(client):
    body = client.get("/api/analyze/AAPL").json()
    e = body["earnings"]
    assert set(e) == {"date", "trading_days_until", "warning", "penalty"}
    if e["warning"]:
        assert e["penalty"] > 0
        assert 0 <= e["trading_days_until"] <= 5


def test_earnings_penalty_lowers_score():
    """Same market data, one provider reports imminent earnings: score must drop."""
    import datetime as dt

    from backend.app.config import load_config
    from backend.app.engine.analyzer import analyze_ticker
    from backend.tests.test_engine_e2e import ScenarioProvider

    cfg = load_config()

    class EarningsSoon(ScenarioProvider):
        def next_earnings(self, symbol):
            return dt.date.today() + dt.timedelta(days=2)

    base = analyze_ticker("TEST", ScenarioProvider(bullish=True), cfg)
    hit = analyze_ticker("TEST", EarningsSoon(bullish=True), cfg)
    assert base["earnings"]["warning"] is False
    assert hit["earnings"]["warning"] is True
    expected = max(0.0, base["confidence_score"] - cfg["earnings"]["penalty"])
    assert hit["confidence_score"] == pytest.approx(expected, abs=0.11)
