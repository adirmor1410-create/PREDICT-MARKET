"""Telegram trading-signal notifier.

Sends Darvas-box breakout signals to a Telegram channel/chat via the Bot API.
The message builder is a pure function (fully unit-testable); the sender is a
thin, well-guarded HTTP wrapper.

Credentials come from the environment (never hard-coded / never committed):
  TELEGRAM_BOT_TOKEN   the bot token from @BotFather
  TELEGRAM_CHAT_ID     the target chat / channel id (e.g. -1001234567890)

Number formatting rules (per spec):
  - Prices & fiat: 2 decimals, comma thousands separators  -> 65,230.03
  - Crypto/asset unit sizes: up to 4 decimals               -> 0.0181
  - Risk/Reward: 2 decimals                                 -> 2.00
"""
from __future__ import annotations

import os
import re
from dataclasses import dataclass
from typing import Any

import httpx

# Override with TELEGRAM_API_BASE for testing against a local mock server.
TELEGRAM_API = os.environ.get("TELEGRAM_API_BASE", "https://api.telegram.org")
STRATEGY_NAME = "Darvas Box Breakout"


class TelegramError(Exception):
    """Raised when a Telegram send fails or the notifier is misconfigured."""


# --------------------------------------------------------------------------
# Number formatting
# --------------------------------------------------------------------------

def fmt_price(x: float) -> str:
    """Fiat/price: 2 decimals with comma separators (e.g. '65,230.03')."""
    return f"{float(x):,.2f}"


def fmt_units(x: float) -> str:
    """Asset units: up to 4 decimals, trailing zeros trimmed (e.g. '0.0181',
    '12', '1,500.5')."""
    s = f"{float(x):,.4f}"
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    return s or "0"


def fmt_rr(x: float) -> str:
    """Risk/Reward: always 2 decimals (e.g. '2.00')."""
    return f"{float(x):.2f}"


def fmt_pct(x: float) -> str:
    """Percent: trim trailing zeros (1.0 -> '1', 1.5 -> '1.5')."""
    return f"{float(x):g}"


def safe_div(a: float, b: float) -> float:
    """Division that returns 0.0 instead of raising on a zero denominator."""
    return a / b if b else 0.0


# --------------------------------------------------------------------------
# Symbol / TradingView helpers
# --------------------------------------------------------------------------

def _looks_crypto(symbol: str) -> bool:
    s = symbol.upper()
    return s.endswith("-USD") or s.endswith("USDT") or "/" in s


def _crypto_base(symbol: str) -> str:
    """Extract the base asset ticker from a symbol, stripping Yahoo's numeric
    disambiguation suffixes ('TON11419-USD' -> 'TON', 'BTC-USD' -> 'BTC',
    'BTC/USDT' -> 'BTC')."""
    s = symbol.upper().replace("/", "-")
    base = s.split("-")[0]
    base = re.sub(r"(USDT|USD)$", "", base)      # BTCUSDT -> BTC
    base = re.sub(r"\d+$", "", base)             # TON11419 -> TON
    return base or s


def tradingview_symbol(symbol: str, asset_type: str, exchange: str | None = None) -> str:
    """Build a TradingView symbol string.

    Crypto -> 'BINANCE:<BASE>USDT' (e.g. 'BTC-USD' -> 'BINANCE:BTCUSDT').
    Stocks -> '<EXCHANGE>:<SYM>' when the exchange is known, else the bare
    ticker (TradingView resolves it)."""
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


def base_asset(symbol: str, asset_type: str) -> str:
    """Unit label: the coin ticker for crypto, 'shares' for stocks."""
    if asset_type == "crypto" or _looks_crypto(symbol):
        return _crypto_base(symbol)
    return "shares"


def display_symbol(symbol: str, asset_type: str) -> str:
    if asset_type == "crypto" or _looks_crypto(symbol):
        return f"{_crypto_base(symbol)}/USDT"
    return symbol.upper()


# --------------------------------------------------------------------------
# Signal computation + message building
# --------------------------------------------------------------------------

@dataclass
class ComputedSignal:
    symbol: str
    display_symbol: str
    base_asset: str
    entry_price: float
    stop_price: float
    target_price: float
    account_equity: float
    risk_percent: float
    risk_amount: float
    risk_per_unit: float
    position_units: float
    position_dollars: float
    rr_ratio: float
    tv_url: str


def compute_signal(
    symbol: str,
    entry_price: float,
    stop_price: float,
    target_price: float,
    account_equity: float,
    risk_percent: float,
    asset_type: str | None = None,
    exchange: str | None = None,
) -> ComputedSignal:
    """Run every auto-calculation the spec requires (division-by-zero safe)."""
    if asset_type is None:
        asset_type = "crypto" if _looks_crypto(symbol) else "stock"

    risk_amount = account_equity * (risk_percent / 100.0)
    risk_per_unit = abs(entry_price - stop_price)
    position_units = safe_div(risk_amount, risk_per_unit)
    position_dollars = position_units * entry_price
    rr_ratio = safe_div(abs(target_price - entry_price), risk_per_unit)

    return ComputedSignal(
        symbol=symbol,
        display_symbol=display_symbol(symbol, asset_type),
        base_asset=base_asset(symbol, asset_type),
        entry_price=entry_price,
        stop_price=stop_price,
        target_price=target_price,
        account_equity=account_equity,
        risk_percent=risk_percent,
        risk_amount=risk_amount,
        risk_per_unit=risk_per_unit,
        position_units=position_units,
        position_dollars=position_dollars,
        rr_ratio=rr_ratio,
        tv_url=tradingview_url(symbol, asset_type, exchange),
    )


def build_signal_message(
    symbol: str,
    entry_price: float,
    stop_price: float,
    target_price: float,
    account_equity: float,
    risk_percent: float,
    asset_type: str | None = None,
    exchange: str | None = None,
) -> tuple[str, dict[str, Any]]:
    """Return (html_text, reply_markup) ready for Telegram sendMessage.

    Uses HTML parse mode with fixed-width <code> tags for alignment, and an
    inline keyboard button linking to the TradingView chart.
    """
    s = compute_signal(symbol, entry_price, stop_price, target_price,
                       account_equity, risk_percent, asset_type, exchange)

    text = (
        f"📊 <b>AUTOMATED TRADING SIGNAL | {s.display_symbol}</b>\n"
        f"<i>Strategy: {STRATEGY_NAME}</i>\n"
        f"━━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
        f"\n"
        f"🎯 <b>Key Parameters:</b>\n"
        f"• <b>Entry:</b> <code>${fmt_price(s.entry_price)}</code>\n"
        f"• <b>Target (2R):</b> <code>${fmt_price(s.target_price)}</code> 🟢\n"
        f"• <b>Stop Loss (ATR):</b> <code>${fmt_price(s.stop_price)}</code> 🔴\n"
        f"• <b>Risk / Reward:</b> <code>{fmt_rr(s.rr_ratio)}</code> 🎯\n"
        f"\n"
        f"⚖️ <b>Position &amp; Risk Management:</b>\n"
        f"• <b>Position Size:</b> <code>{fmt_units(s.position_units)} {s.base_asset} "
        f"(${fmt_price(s.position_dollars)})</code>\n"
        f"• <b>Amount at Risk:</b> <code>${fmt_price(s.risk_amount)} "
        f"({fmt_pct(s.risk_percent)}%)</code> ⚠️\n"
        f"• <b>Account Equity:</b> <code>${fmt_price(s.account_equity)}</code>"
    )

    reply_markup = {
        "inline_keyboard": [[
            {"text": "📈 Open Chart on TradingView ↗️", "url": s.tv_url}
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

    def send_signal(self, **params: Any) -> dict[str, Any]:
        """Build and send a trading-signal message. Returns
        {'ok': bool, 'error': str|None}."""
        text, reply_markup = build_signal_message(**params)
        return self.send_message(text, reply_markup)

    def send_message(self, text: str, reply_markup: dict | None = None) -> dict[str, Any]:
        if not self.configured:
            raise TelegramError(
                "Telegram not configured: set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID."
            )
        url = f"{TELEGRAM_API}/bot{self.token}/sendMessage"
        payload: dict[str, Any] = {
            "chat_id": self.chat_id,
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
