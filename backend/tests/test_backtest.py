"""Backtesting engine (#6): metrics math + walk-forward run + API endpoint."""
import os

import pytest

from backend.app.backtest import compute_metrics, max_drawdown, run_backtest
from backend.app.config import load_config
from backend.app.data.synthetic_provider import SyntheticProvider

CFG = load_config()


# --- pure metrics ---------------------------------------------------------

def test_compute_metrics_basic():
    trades = [
        {"outcome": "target", "return_pct": 10.0},
        {"outcome": "target", "return_pct": 6.0},
        {"outcome": "stop", "return_pct": -5.0},
        {"outcome": "expired", "return_pct": -1.0},
    ]
    m = compute_metrics(trades)
    assert m["total_trades"] == 4
    assert m["wins"] == 2 and m["losses"] == 2
    assert m["win_rate"] == 50.0
    # profit factor = gross profit (16) / gross loss (6)
    assert m["profit_factor"] == round(16 / 6, 2)
    assert m["avg_win_pct"] == 8.0
    assert m["avg_loss_pct"] == -3.0


def test_profit_factor_no_losses_is_none():
    m = compute_metrics([{"outcome": "target", "return_pct": 5.0}])
    assert m["profit_factor"] is None  # undefined / infinite
    assert m["win_rate"] == 100.0


def test_metrics_empty():
    m = compute_metrics([])
    assert m["total_trades"] == 0
    assert m["win_rate"] == 0.0
    assert m["max_drawdown_pct"] == 0.0


def test_max_drawdown():
    # +10%, then -20% from the peak
    assert max_drawdown([10.0, -20.0]) == pytest.approx(20.0, abs=0.1)
    # monotonic up -> no drawdown
    assert max_drawdown([5.0, 5.0, 5.0]) == 0.0


# --- walk-forward on synthetic data --------------------------------------

def test_run_backtest_synthetic():
    prov = SyntheticProvider()
    res = run_backtest("DEMO", prov, CFG, step=5, horizon=20, warmup=200)
    assert res["ticker"] == "DEMO"
    assert res["evaluations"] > 0
    assert "metrics" in res
    m = res["metrics"]
    assert set(m) >= {"total_trades", "win_rate", "profit_factor",
                      "max_drawdown_pct", "avg_win_pct", "avg_loss_pct"}


def test_run_backtest_insufficient_history_raises():
    prov = SyntheticProvider()
    with pytest.raises(ValueError):
        run_backtest("DEMO", prov, CFG, step=1, horizon=20, warmup=100000)


# --- API endpoint ---------------------------------------------------------

def test_backtest_endpoint(monkeypatch):
    monkeypatch.setenv("DATA_PROVIDER", "synthetic")
    from fastapi.testclient import TestClient
    import importlib
    from backend.app import main as main_mod
    importlib.reload(main_mod)
    client = TestClient(main_mod.app)
    r = client.get("/api/backtest/DEMO?step=6&horizon=20&warmup=200&trades=10")
    assert r.status_code == 200
    body = r.json()
    assert body["ticker"] == "DEMO"
    assert "metrics" in body
    assert len(body["trades"]) <= 10
