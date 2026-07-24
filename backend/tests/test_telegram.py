"""Telegram notifier: number formatting, the 🚨 SIGNAL message template,
TradingView URL/button, and the send path (HTTP mocked)."""
import pytest

from backend.app.notify import telegram as tg
from backend.app.notify.telegram import (
    TelegramError,
    TelegramNotifier,
    build_signal_message,
)


def _sig(**over):
    base = {
        "symbol": "BTC-USD", "action": "BUY", "current_price": 118250,
        "entry_low": 118200, "entry_high": 118350,
        "take_profit": 119500, "stop_loss": 117600,
        "confidence": 87, "timeframe": "1D",
        "reasons": ["RSI oversold", "MACD bullish crossover", "Volume above average"],
    }
    base.update(over)
    return base


# --- number formatting ----------------------------------------------------

def test_fmt_price_big_numbers_no_cents():
    assert tg.fmt_price(118250) == "118,250"
    assert tg.fmt_price(1938) == "1,938"


def test_fmt_price_normal_and_subdollar():
    assert tg.fmt_price(65.3) == "65.30"
    assert tg.fmt_price(0.00002345) == "0.00002345"
    assert tg.fmt_price(0.00002345) != "0.00"


# --- symbol / URL ---------------------------------------------------------

def test_signal_asset_and_tv_url():
    assert tg.signal_asset("BTC-USD", "crypto") == "BTCUSDT"
    assert tg.signal_asset("AAPL", "stock") == "AAPL"
    assert tg.tradingview_url("ETH-USD", "crypto") == \
        "https://www.tradingview.com/chart/?symbol=BINANCE:ETHUSDT"
    assert tg.tradingview_url("TON11419-USD", "crypto").endswith("BINANCE:TONUSDT")


# --- message template -----------------------------------------------------

def test_message_matches_requested_layout():
    text, markup = build_signal_message(_sig(), asset_type="crypto")
    assert text.startswith("🚨 <b>SIGNAL</b>")
    assert "🪙 <b>Asset:</b> BTCUSDT" in text
    assert "📈 <b>Action:</b> BUY" in text
    assert "💰 <b>Current Price:</b> $118,250" in text
    assert "🎯 <b>Entry:</b> $118,200 - $118,350" in text
    assert "✅ <b>Take Profit:</b> $119,500" in text
    assert "🛑 <b>Stop Loss:</b> $117,600" in text
    assert "📊 <b>Confidence:</b> 87%" in text
    assert "⏱ <b>Timeframe:</b> 1D" in text
    assert "📝 <b>Reason:</b>" in text
    assert "• RSI oversold" in text
    assert "• MACD bullish crossover" in text
    assert "🕒" in text and "UTC" in text

    btn = markup["inline_keyboard"][0][0]
    assert btn["text"] == "📈 Open Chart on TradingView ↗️"
    assert btn["url"] == "https://www.tradingview.com/chart/?symbol=BINANCE:BTCUSDT"


def test_sell_action_uses_down_arrow():
    text, _ = build_signal_message(_sig(action="SELL"), asset_type="crypto")
    assert "📉 <b>Action:</b> SELL" in text


def test_message_renders_quality_breakdown():
    sig = _sig(quality=[
        {"factor": "mtf_alignment", "label": "Trend", "points": 26.0},
        {"factor": "earnings", "label": "Earnings Risk", "points": -15.0},
    ])
    text, _ = build_signal_message(sig, asset_type="crypto")
    assert "🧩 <b>Score Breakdown:</b>" in text
    assert "• Trend: +26" in text
    assert "• Earnings Risk: −15" in text  # negative uses a minus sign


def test_message_without_quality_is_still_valid():
    text, _ = build_signal_message(_sig(), asset_type="crypto")
    assert "🧩" not in text  # no breakdown block when none supplied
    assert "📝 <b>Reason:</b>" in text


def test_fixed_timestamp_passthrough():
    text, _ = build_signal_message(_sig(timestamp="22/07/2026 19:35"), asset_type="crypto")
    assert "🕒 22/07/2026 19:35 UTC" in text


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
    res = n.send_signal(_sig(), asset_type="crypto")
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
