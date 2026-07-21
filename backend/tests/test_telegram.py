"""Telegram notifier: number formatting, auto-calculations, message template,
TradingView URL/button, and the send path (HTTP mocked)."""
import pytest

from backend.app.notify import telegram as tg
from backend.app.notify.telegram import (
    TelegramError,
    TelegramNotifier,
    build_signal_message,
    compute_signal,
)


# --- number formatting ----------------------------------------------------

def test_fmt_price_two_decimals_with_commas():
    assert tg.fmt_price(65230.03) == "65,230.03"
    assert tg.fmt_price(1938) == "1,938.00"
    assert tg.fmt_price(0.5) == "0.50"


def test_fmt_units_up_to_four_decimals_trimmed():
    assert tg.fmt_units(0.0181) == "0.0181"
    assert tg.fmt_units(12.0) == "12"
    assert tg.fmt_units(1234.5) == "1,234.5"
    assert tg.fmt_units(0) == "0"


def test_fmt_rr_two_decimals():
    assert tg.fmt_rr(2.0) == "2.00"
    assert tg.fmt_rr(1.5) == "1.50"


def test_fmt_pct_trims_zeros():
    assert tg.fmt_pct(1.0) == "1"
    assert tg.fmt_pct(1.5) == "1.5"


def test_safe_div_by_zero():
    assert tg.safe_div(10, 0) == 0.0
    assert tg.safe_div(10, 5) == 2.0


# --- computations ---------------------------------------------------------

def test_compute_signal_math():
    s = compute_signal("BTC-USD", entry_price=100.0, stop_price=90.0,
                       target_price=120.0, account_equity=10_000, risk_percent=1.0)
    assert s.risk_amount == pytest.approx(100.0)          # 10000 * 1%
    assert s.risk_per_unit == pytest.approx(10.0)         # |100 - 90|
    assert s.position_units == pytest.approx(10.0)        # 100 / 10
    assert s.position_dollars == pytest.approx(1000.0)    # 10 * 100
    assert s.rr_ratio == pytest.approx(2.0)               # |120-100| / 10


def test_compute_signal_division_by_zero_safe():
    s = compute_signal("BTC-USD", 100.0, 100.0, 120.0, 10_000, 1.0)
    assert s.risk_per_unit == 0.0
    assert s.position_units == 0.0     # no crash
    assert s.rr_ratio == 0.0


# --- TradingView symbol / url ---------------------------------------------

def test_tradingview_symbol_crypto():
    assert tg.tradingview_symbol("BTC-USD", "crypto") == "BINANCE:BTCUSDT"
    assert tg.tradingview_symbol("ETH-USD", "crypto") == "BINANCE:ETHUSDT"


def test_tradingview_symbol_strips_numeric_suffix():
    assert tg.tradingview_symbol("TON11419-USD", "crypto") == "BINANCE:TONUSDT"
    assert tg.tradingview_symbol("PEPE24478-USD", "crypto") == "BINANCE:PEPEUSDT"


def test_tradingview_symbol_stock():
    assert tg.tradingview_symbol("AAPL", "stock") == "AAPL"
    assert tg.tradingview_symbol("AAPL", "stock", exchange="NASDAQ") == "NASDAQ:AAPL"


def test_tradingview_url_and_base_asset():
    assert tg.tradingview_url("BTC-USD", "crypto") == \
        "https://www.tradingview.com/chart/?symbol=BINANCE:BTCUSDT"
    assert tg.base_asset("BTC-USD", "crypto") == "BTC"
    assert tg.base_asset("AAPL", "stock") == "shares"


# --- message template -----------------------------------------------------

def test_build_message_layout_and_values():
    text, markup = build_signal_message(
        "BTC-USD", entry_price=65230.03, stop_price=61200.0,
        target_price=73290.06, account_equity=10_000, risk_percent=1.0,
        asset_type="crypto",
    )
    # header + strategy + key values
    assert "AUTOMATED TRADING SIGNAL | BTC/USDT" in text
    assert "Strategy: Darvas Box Breakout" in text
    assert "<code>$65,230.03</code>" in text        # entry
    assert "<code>$73,290.06</code>" in text        # target
    assert "<code>$61,200.00</code>" in text        # stop
    assert "parse" not in text                       # not leaking anything
    # R:R = |73290.06-65230.03| / |65230.03-61200| = 8060.03/4030.03 ≈ 2.00
    assert "<code>2.00</code>" in text
    # position size: 100 risk / 4030.03 per unit ≈ 0.0248 BTC
    assert "BTC (" in text
    assert "<code>$10,000.00</code>" in text        # equity
    assert "&amp;" in text                            # HTML-escaped ampersand
    assert text.startswith("📊")

    # inline button
    btn = markup["inline_keyboard"][0][0]
    assert btn["text"] == "📈 Open Chart on TradingView ↗️"
    assert btn["url"] == "https://www.tradingview.com/chart/?symbol=BINANCE:BTCUSDT"


# --- sender (HTTP mocked) -------------------------------------------------

class _FakeResp:
    def __init__(self, status, body):
        self.status_code = status
        self._body = body

    @property
    def is_success(self):
        return 200 <= self.status_code < 300

    def json(self):
        return self._body


def test_send_success(monkeypatch):
    sent = {}

    def fake_post(url, json=None, timeout=None):
        sent["url"] = url
        sent["payload"] = json
        return _FakeResp(200, {"ok": True, "result": {"message_id": 42}})

    monkeypatch.setattr(tg.httpx, "post", fake_post)
    n = TelegramNotifier(token="T", chat_id="C")
    res = n.send_signal(symbol="BTC-USD", entry_price=100, stop_price=90,
                        target_price=120, account_equity=10000, risk_percent=1.0,
                        asset_type="crypto")
    assert res["ok"] is True
    assert res["message_id"] == 42
    assert sent["payload"]["parse_mode"] == "HTML"
    assert sent["payload"]["chat_id"] == "C"
    assert "reply_markup" in sent["payload"]
    assert "/botT/sendMessage" in sent["url"]


def test_send_telegram_api_error(monkeypatch):
    monkeypatch.setattr(tg.httpx, "post",
                        lambda *a, **k: _FakeResp(400, {"ok": False,
                                                        "description": "chat not found"}))
    n = TelegramNotifier(token="T", chat_id="C")
    res = n.send_message("hi")
    assert res["ok"] is False
    assert "chat not found" in res["error"]


def test_send_http_error(monkeypatch):
    def boom(*a, **k):
        raise tg.httpx.HTTPError("connection refused")

    monkeypatch.setattr(tg.httpx, "post", boom)
    n = TelegramNotifier(token="T", chat_id="C")
    res = n.send_message("hi")
    assert res["ok"] is False
    assert "connection refused" in res["error"]


def test_not_configured_raises():
    n = TelegramNotifier(token=None, chat_id=None)
    assert n.configured is False
    with pytest.raises(TelegramError):
        n.send_message("hi")
