"""Infrastructure tests: API-key auth and per-IP rate limiting."""
import importlib
import os

import pytest
from fastapi.testclient import TestClient

from backend.app import config as config_layer


@pytest.fixture()
def auth_client(tmp_path):
    os.environ["DATA_PROVIDER"] = "synthetic"
    os.environ["API_KEY"] = "secret123"
    os.chdir(tmp_path)
    config_layer.reset_config_cache()
    import backend.app.main as main

    importlib.reload(main)
    yield TestClient(main.app)
    os.environ.pop("API_KEY", None)
    config_layer.reset_config_cache()
    importlib.reload(main)  # rebuild app without auth for later test modules


def test_auth_blocks_without_key(auth_client):
    assert auth_client.get("/api/search", params={"q": "AAPL"}).status_code == 401


def test_auth_allows_with_key(auth_client):
    r = auth_client.get("/api/search", params={"q": "AAPL"},
                        headers={"X-API-Key": "secret123"})
    assert r.status_code == 200


def test_auth_wrong_key_rejected(auth_client):
    r = auth_client.get("/api/search", params={"q": "AAPL"},
                        headers={"X-API-Key": "wrong"})
    assert r.status_code == 401


def test_health_exempt_from_auth(auth_client):
    assert auth_client.get("/api/health").status_code == 200


@pytest.fixture()
def limited_client(tmp_path, monkeypatch):
    os.environ["DATA_PROVIDER"] = "synthetic"
    os.chdir(tmp_path)
    config_layer.reset_config_cache()
    import backend.app.main as main

    importlib.reload(main)
    # Shrink the limit for the test without touching real config.
    cfg = config_layer.get_config()
    limited = {**cfg, "server": {**cfg.get("server", {}), "rate_limit_per_minute": 5}}
    monkeypatch.setattr(main, "get_config", lambda: limited)
    yield TestClient(main.app)
    config_layer.reset_config_cache()


def test_rate_limit_kicks_in(limited_client):
    codes = [limited_client.get("/api/search", params={"q": "A"}).status_code
             for _ in range(8)]
    assert codes[:5] == [200] * 5
    assert 429 in codes[5:]
