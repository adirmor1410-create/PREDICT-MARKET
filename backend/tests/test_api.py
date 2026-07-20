import importlib
import os

import pytest
from fastapi.testclient import TestClient


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    os.environ["DATA_PROVIDER"] = "synthetic"
    os.chdir(tmp_path_factory.mktemp("cache"))  # sqlite cache file lands here
    import backend.app.main as main

    importlib.reload(main)
    return TestClient(main.app)


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
    assert r.json()["provider"] == "SyntheticProvider"


def test_search_autocomplete(client):
    r = client.get("/api/search", params={"q": "AAP"})
    assert r.status_code == 200
    results = r.json()["results"]
    assert any(s["symbol"] == "AAPL" for s in results)
    # exact match ranks first
    r2 = client.get("/api/search", params={"q": "AAPL"})
    assert r2.json()["results"][0]["symbol"] == "AAPL"


def test_search_empty_query_rejected(client):
    assert client.get("/api/search", params={"q": ""}).status_code == 422


def test_analyze_full_response_shape(client):
    r = client.get("/api/analyze/AAPL")
    assert r.status_code == 200
    body = r.json()
    assert body["ticker"] == "AAPL"
    assert body["recommendation"] in ("Strong Buy", "Buy", "Stay", "Sell")
    assert 0 <= body["confidence_score"] <= 100
    assert isinstance(body["explanation"], str) and len(body["explanation"]) > 20

    risk = body["risk"]
    for key in ("entry", "stop", "target", "shares", "reward_risk"):
        assert key in risk

    math = body["math"]
    assert set(math["sub_scores"]) == {"breakout_speed", "rvol", "mtf_alignment", "rsi", "macd"}
    assert abs(sum(math["weights"].values()) - 1.0) < 1e-9
    assert math["breakout"]["daily"]["status"] in ("breakout", "breakdown", "inside_box", "no_box")
    assert "market_context" in math


def test_analyze_deterministic(client):
    a = client.get("/api/analyze/MSFT").json()
    b = client.get("/api/analyze/MSFT").json()
    # meta carries cache-age timestamps that legitimately differ between calls
    a.pop("meta"), b.pop("meta")
    assert a == b


def test_analyze_equity_override_changes_sizing(client):
    small = client.get("/api/analyze/AAPL", params={"equity": 1000}).json()
    large = client.get("/api/analyze/AAPL", params={"equity": 1000000}).json()
    if small["risk"]["valid"] and small["risk"]["risk_per_share"] > 0:
        assert large["risk"]["shares"] > small["risk"]["shares"]
    assert small["confidence_score"] == large["confidence_score"]  # sizing never moves the score


def test_config_endpoint(client):
    r = client.get("/api/config")
    assert r.status_code == 200
    body = r.json()
    assert "confidence_score_weights" in body["config"]
    assert "data" not in body["config"]
    assert "confidence_score_weights.rvol" in body["editable"]
    assert isinstance(body["profiles"], list)
