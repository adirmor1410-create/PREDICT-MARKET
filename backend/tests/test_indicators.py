import numpy as np
import pandas as pd
import pytest

from backend.app.engine import indicators


def test_ema_matches_recursive_definition():
    s = pd.Series([10.0, 11.0, 12.0, 11.5, 13.0])
    out = indicators.ema(s, 3)
    alpha = 2 / (3 + 1)
    expected = s.iloc[0]
    for i, v in enumerate(s):
        if i == 0:
            assert out.iloc[0] == pytest.approx(v)
            continue
        expected = alpha * v + (1 - alpha) * expected
        assert out.iloc[i] == pytest.approx(expected)


def test_rsi_all_gains_is_100_all_losses_is_0():
    up = pd.Series(np.linspace(10, 40, 40))
    down = pd.Series(np.linspace(40, 10, 40))
    assert indicators.rsi(up, 14).iloc[-1] == pytest.approx(100.0)
    assert indicators.rsi(down, 14).iloc[-1] == pytest.approx(0.0, abs=1e-6)


def test_rsi_neutral_range():
    rng = np.random.default_rng(7)
    s = pd.Series(100 + np.cumsum(rng.normal(0, 1, 300)))
    val = indicators.rsi(s, 14).iloc[-1]
    assert 0 <= val <= 100


def test_macd_zero_on_constant_series():
    s = pd.Series([50.0] * 100)
    line, sig, hist = indicators.macd(s)
    assert line.iloc[-1] == pytest.approx(0.0)
    assert sig.iloc[-1] == pytest.approx(0.0)
    assert hist.iloc[-1] == pytest.approx(0.0)


def test_atr_constant_range():
    # Every bar has high-low = 2 and no gaps: TR is always 2, so ATR -> 2.
    n = 100
    df = pd.DataFrame(
        {
            "open": [10.0] * n,
            "high": [11.0] * n,
            "low": [9.0] * n,
            "close": [10.0] * n,
            "volume": [1000.0] * n,
        }
    )
    assert indicators.atr(df, 14).iloc[-1] == pytest.approx(2.0, rel=1e-3)


def test_adx_high_in_strong_trend_low_in_flat():
    n = 120
    trend = pd.DataFrame(
        {
            "open": np.linspace(10, 130, n),
            "high": np.linspace(10.5, 130.5, n),
            "low": np.linspace(9.5, 129.5, n),
            "close": np.linspace(10.2, 130.2, n),
            "volume": np.full(n, 1e6),
        }
    )
    rng = np.random.default_rng(3)
    noise = rng.normal(0, 0.05, n)
    flat = pd.DataFrame(
        {
            "open": 50 + noise,
            "high": 50.5 + noise,
            "low": 49.5 + noise,
            "close": 50 + rng.normal(0, 0.05, n),
            "volume": np.full(n, 1e6),
        }
    )
    assert indicators.adx(trend, 14).iloc[-1] > 40
    assert indicators.adx(flat, 14).iloc[-1] < 20


def test_rvol_excludes_current_bar_from_baseline():
    vol = pd.Series([100.0] * 20 + [300.0])
    out = indicators.rvol(vol, 20)
    # Baseline is the previous 20 bars (all 100), so the spike reads as 3x.
    assert out.iloc[-1] == pytest.approx(3.0)


def test_rvol_nan_before_enough_history():
    vol = pd.Series([100.0] * 10)
    assert indicators.rvol(vol, 20).isna().all()
