"""Telegram trading-signal notifier.

Sends Darvas-box breakout / breakdown signals to a Telegram chat/channel via the
Bot API. The message builder is a pure function (fully unit-testable); the sender
is a thin, well-guarded HTTP wrapper.

Credentials come from the environment (never hard-coded / never committed):
  TELEGRAM_BOT_TOKEN   the bot token from @BotFather
  TELEGRAM_CHAT_ID     the target chat / channel id (e.g. -1001234567890)
"""
from __future__ import annotations

import os
import re
from datetime import datetime, timezone
from typing import Any

import httpx

# Override with TELEGRAM_API_BASE for testing against a local mock server.
TELEGRAM_API = os.environ.get("TELEGRAM_API_BASE", "https://api.telegram.org")


class TelegramError(Exception):
    """Raised when a Telegram send fails or the notifier is misconfigured."""


# --------------------------------------------------------------------------
# Number formatting
# --------------------------------------------------------------------------

def fmt_price(x: float) -> str:
    """Signal price: whole dollars with commas for big numbers (e.g. 118,250),
    2 decimals for normal prices, more for sub-dollar crypto — so nothing shows
    as noisy cents on a $118k asset, and nothing collapses to $0.00."""
    ax = abs(float(x))
    if ax >= 1000:
        return f"{x:,.0f}"
    if ax >= 1:
        return f"{x:,.2f}"
    if ax >= 0.01:
        return f"{x:,.4f}"
    if ax >= 0.0001:
        return f"{x:,.6f}"
    return f"{x:,.8f}"


# --------------------------------------------------------------------------
# Symbol / TradingView helpers
# --------------------------------------------------------------------------

def _looks_crypto(symbol: str) -> bool:
    s = symbol.upper()
    return s.endswith("-USD") or s.endswith("USDT") or "/" in s


def _crypto_base(symbol: str) -> str:
    """Base ticker from a symbol, stripping Yahoo numeric suffixes
    ('TON11419-USD' -> 'TON', 'BTC-USD' -> 'BTC', 'BTC/USDT' -> 'BTC')."""
    s = symbol.upper().replace("/", "-")
    base = s.split("-")[0]
    base = re.sub(r"(USDT|USD)$", "", base)
    base = re.sub(r"\d+$", "", base)
    return base or s


def signal_asset(symbol: str, asset_type: str) -> str:
    """Asset label shown in the message: 'BTCUSDT' for crypto, the ticker for stocks."""
    if asset_type == "crypto" or _looks_crypto(symbol):
        return f"{_crypto_base(symbol)}USDT"
    return symbol.upper()


def tradingview_symbol(symbol: str, asset_type: str, exchange: str | None = None) -> str:
    if asset_type == "crypto" or _looks_crypto(symbol):
        return f"BINANCE:{_crypto_base(symbol)}USDT"
    sym = symbol.upper()
    ex = (exchange or "").upper()
    if ex in ("NASDAQ", "NYSE", "AMEX"):
        return f"{ex}:{sym}"
    return sym


def tradingview_url(symbol: str, asset_type: str, exchange: str | None = None) -> str:
    tv = tradingview_symbol(symbol, asset_type, exchange)
    return f"https://www.tradingview.com/chart/?symbol={tv}"


# --------------------------------------------------------------------------
# Message building
# --------------------------------------------------------------------------

def build_signal_message(
    signal: dict[str, Any],
    asset_type: str | None = None,
    exchange: str | None = None,
) -> tuple[str, dict[str, Any]]:
    """Render a directional signal dict into (html_text, reply_markup).

    Expected `signal` keys: symbol, action ('BUY'|'SELL'), current_price,
    entry_low, entry_high, take_profit, stop_loss, confidence (0-100),
    timeframe, reasons (list[str]); optional: timestamp (str).
    """
    symbol = signal["symbol"]
    if asset_type is None:
        asset_type = "crypto" if _looks_crypto(symbol) else "stock"

    action = str(signal["action"]).upper()
    arrow = "📈" if action == "BUY" else "📉"
    ts = signal.get("timestamp") or datetime.now(timezone.utc).strftime("%d/%m/%Y %H:%M")
    reasons = signal.get("reasons") or ["Darvas box breakout system"]
    reason_lines = "\n".join(f"• {r}" for r in reasons)

    quality_block = ""
    quality = signal.get("quality")
    if quality:
        q_lines = "\n".join(
            f"• {q['label']}: {'+' if q['points'] >= 0 else '−'}{abs(q['points']):g}"
            for q in quality
        )
        quality_block = f"🧩 <b>Score Breakdown:</b>\n{q_lines}\n\n"

    text = (
        f"🚨 <b>SIGNAL</b>\n"
        f"\n"
        f"🪙 <b>Asset:</b> {signal_asset(symbol, asset_type)}\n"
        f"{arrow} <b>Action:</b> {action}\n"
        f"💰 <b>Current Price:</b> ${fmt_price(signal['current_price'])}\n"
        f"\n"
        f"🎯 <b>Entry:</b> ${fmt_price(signal['entry_low'])} - ${fmt_price(signal['entry_high'])}\n"
        f"✅ <b>Take Profit:</b> ${fmt_price(signal['take_profit'])}\n"
        f"🛑 <b>Stop Loss:</b> ${fmt_price(signal['stop_loss'])}\n"
        f"\n"
        f"📊 <b>Confidence:</b> {int(round(signal['confidence']))}%\n"
        f"⏱ <b>Timeframe:</b> {signal.get('timeframe', '1D')}\n"
        f"\n"
        f"{quality_block}"
        f"📝 <b>Reason:</b>\n"
        f"{reason_lines}\n"
        f"\n"
        f"🕒 {ts} UTC"
    )

    reply_markup = {
        "inline_keyboard": [[
            {"text": "📈 Open Chart on TradingView ↗️",
             "url": tradingview_url(symbol, asset_type, exchange)}
        ]]
    }
    return text, reply_markup


def build_update_message(
    old: dict[str, Any],
    new: dict[str, Any],
    changes: list[str],
    asset_type: str | None = None,
    exchange: str | None = None,
) -> tuple[str, dict[str, Any]]:
    """Render a *change* to an already-sent signal (spec #5), so the user gets a
    concise update instead of a duplicate alert."""
    symbol = new["symbol"]
    if asset_type is None:
        asset_type = "crypto" if _looks_crypto(symbol) else "stock"
    action = str(new["action"]).upper()
    arrow = "📈" if action == "BUY" else "📉"
    ts = new.get("timestamp") or datetime.now(timezone.utc).strftime("%d/%m/%Y %H:%M")
    change_lines = "\n".join(f"• {c}" for c in changes) or "• Signal refreshed"

    text = (
        f"🔄 <b>SIGNAL UPDATE</b>\n"
        f"\n"
        f"🪙 <b>Asset:</b> {signal_asset(symbol, asset_type)}\n"
        f"{arrow} <b>Action:</b> {action}\n"
        f"💰 <b>Current Price:</b> ${fmt_price(new['current_price'])}\n"
        f"\n"
        f"📝 <b>What changed:</b>\n{change_lines}\n"
        f"\n"
        f"🎯 <b>Entry:</b> ${fmt_price(new['entry_low'])} - ${fmt_price(new['entry_high'])}\n"
        f"✅ <b>Take Profit:</b> ${fmt_price(new['take_profit'])}\n"
        f"🛑 <b>Stop Loss:</b> ${fmt_price(new['stop_loss'])}\n"
        f"📊 <b>Confidence:</b> {int(round(new['confidence']))}%\n"
        f"\n"
        f"🕒 {ts} UTC"
    )
    reply_markup = {
        "inline_keyboard": [[
            {"text": "📈 Open Chart on TradingView ↗️",
             "url": tradingview_url(symbol, asset_type, exchange)}
        ]]
    }
    return text, reply_markup


# --------------------------------------------------------------------------
# Sender
# --------------------------------------------------------------------------

class TelegramNotifier:
    def __init__(self, token: str | None = None, chat_id: str | None = None,
                 timeout: float = 15.0):
        self.token = token or os.environ.get("TELEGRAM_BOT_TOKEN")
        self.chat_id = chat_id or os.environ.get("TELEGRAM_CHAT_ID")
        self.timeout = timeout

    @property
    def configured(self) -> bool:
        return bool(self.token and self.chat_id)

    @property
    def token_configured(self) -> bool:
        """Enough to run the registration bot / broadcast (no single chat id needed)."""
        return bool(self.token)

    def send_signal(self, signal: dict[str, Any], asset_type: str | None = None,
                    exchange: str | None = None,
                    chat_id: str | int | None = None) -> dict[str, Any]:
        """Build and send a directional signal message (optionally to a specific chat)."""
        text, reply_markup = build_signal_message(signal, asset_type, exchange)
        return self.send_message(text, reply_markup, chat_id=chat_id)

    def send_update(self, old: dict[str, Any], new: dict[str, Any], changes: list[str],
                    asset_type: str | None = None, exchange: str | None = None,
                    chat_id: str | int | None = None) -> dict[str, Any]:
        """Build and send a signal-update message (spec #5)."""
        text, reply_markup = build_update_message(old, new, changes, asset_type, exchange)
        return self.send_message(text, reply_markup, chat_id=chat_id)

    def send_message(self, text: str, reply_markup: dict | None = None,
                     chat_id: str | int | None = None) -> dict[str, Any]:
        target = chat_id if chat_id is not None else self.chat_id
        if not self.token or target is None:
            raise TelegramError(
                "Telegram not configured: set TELEGRAM_BOT_TOKEN (and a chat id "
                "or register users via the bot)."
            )
        url = f"{TELEGRAM_API}/bot{self.token}/sendMessage"
        payload: dict[str, Any] = {
            "chat_id": target,
            "text": text,
            "parse_mode": "HTML",
            "disable_web_page_preview": True,
        }
        if reply_markup is not None:
            payload["reply_markup"] = reply_markup

        try:
            resp = httpx.post(url, json=payload, timeout=self.timeout)
        except httpx.HTTPError as e:
            return {"ok": False, "error": f"HTTP request failed: {e}"}

        try:
            data = resp.json()
        except ValueError:
            data = {}
        if not resp.is_success or not data.get("ok", False):
            detail = data.get("description") or f"HTTP {resp.status_code}"
            return {"ok": False, "error": f"Telegram API error: {detail}"}
        return {"ok": True, "error": None, "message_id": data["result"].get("message_id")}
