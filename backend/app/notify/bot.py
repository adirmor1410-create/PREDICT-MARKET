"""Telegram bot (long-polling) for user self-registration and preferences.

Users type commands to the bot; there is no public URL / webhook to set up, so
this works on a laptop or a plain server behind NAT:

    /start                  register and start receiving alerts
    /stop                   stop receiving alerts
    /status                 show your current preferences
    /symbols BTC-USD ETH    only alert on these symbols (or "all")
    /minconfidence 70       only alert at/above this confidence
    /alerts buy|sell|both   which directions to receive
    /timeframes 1D 4H       which timeframes to receive
    /help                   list commands

`handle_command()` is pure (store in, reply text out) so it is fully unit
tested; `_get_updates()` / `_send()` are the only network calls and are easily
monkeypatched.
"""
from __future__ import annotations

import threading
import time
from typing import Any

import httpx

from .telegram import TELEGRAM_API
from .users import UserStore

HELP_TEXT = (
    "🤖 <b>Trading Assistant Bot</b>\n\n"
    "<b>Commands</b>\n"
    "/start — register &amp; start receiving alerts\n"
    "/stop — stop receiving alerts\n"
    "/status — show your preferences\n"
    "/symbols BTC-USD ETH-USD — only these symbols (or <code>all</code>)\n"
    "/minconfidence 70 — only alerts at/above this confidence\n"
    "/alerts buy|sell|both — which directions to receive\n"
    "/timeframes 1D 4H — which timeframes to receive\n"
    "/help — this message"
)


def _fmt_prefs(user: dict) -> str:
    p = user["prefs"]
    syms = ", ".join(p["symbols"]) if p["symbols"] else "all watched symbols"
    return (
        f"⚙️ <b>Your preferences</b>\n"
        f"• Status: {'active ✅' if user['active'] else 'inactive ⛔'}\n"
        f"• Symbols: {syms}\n"
        f"• Min confidence: {p['min_confidence']}%\n"
        f"• Alerts: {', '.join(p['actions'])}\n"
        f"• Timeframes: {', '.join(p['timeframes'])}"
    )


def handle_command(store: UserStore, chat_id: str | int, username: str | None,
                   text: str) -> str:
    """Process one text message and return the reply (HTML). Pure w.r.t. network."""
    text = (text or "").strip()
    parts = text.split()
    cmd = parts[0].lower().lstrip("/").split("@")[0] if parts else ""
    args = parts[1:]

    if cmd in ("start", ""):
        store.register(chat_id, username)
        return (
            "👋 <b>Welcome!</b> You're registered and will receive trade signals "
            "on every new breakout (BUY) and breakdown (SELL).\n\n"
            "Use /status to see your settings, /help for all commands, "
            "or /stop to unsubscribe anytime."
        )

    if cmd == "stop":
        store.deactivate(chat_id)
        return "🔕 You've been unsubscribed. Send /start anytime to resume."

    if cmd == "help":
        return HELP_TEXT

    # From here on the user must be known; auto-register so commands never dead-end.
    if store.get(chat_id) is None:
        store.register(chat_id, username)

    if cmd == "status":
        return _fmt_prefs(store.get(chat_id))

    if cmd == "symbols":
        if not args:
            return "Usage: <code>/symbols BTC-USD ETH-USD</code> or <code>/symbols all</code>"
        if len(args) == 1 and args[0].lower() == "all":
            user = store.set_prefs(chat_id, symbols=[])
        else:
            user = store.set_prefs(chat_id, symbols=[a.upper() for a in args])
        return "✅ Symbols updated.\n\n" + _fmt_prefs(user)

    if cmd in ("minconfidence", "confidence"):
        if not args or not args[0].lstrip("+-").isdigit():
            return "Usage: <code>/minconfidence 70</code> (0-100)"
        user = store.set_prefs(chat_id, min_confidence=int(args[0]))
        return "✅ Minimum confidence updated.\n\n" + _fmt_prefs(user)

    if cmd == "alerts":
        choice = args[0].lower() if args else ""
        mapping = {"buy": ["BUY"], "sell": ["SELL"],
                   "both": ["BUY", "SELL"], "all": ["BUY", "SELL"]}
        if choice not in mapping:
            return "Usage: <code>/alerts buy</code>, <code>/alerts sell</code>, or <code>/alerts both</code>"
        user = store.set_prefs(chat_id, actions=mapping[choice])
        return "✅ Alert directions updated.\n\n" + _fmt_prefs(user)

    if cmd == "timeframes":
        if not args:
            return "Usage: <code>/timeframes 1D 4H</code>"
        user = store.set_prefs(chat_id, timeframes=[a.upper() for a in args])
        return "✅ Timeframes updated.\n\n" + _fmt_prefs(user)

    return "🤔 Unknown command. Send /help for the list of commands."


class TelegramBot:
    """Long-polling bot: pulls updates from Telegram and answers commands."""

    def __init__(self, token: str, store: UserStore, timeout: float = 25.0,
                 poll_interval: float = 1.0):
        self.token = token
        self.store = store
        self.timeout = timeout
        self.poll_interval = poll_interval
        self._offset = 0
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()

    # --- network (monkeypatched in tests) ---------------------------------

    def _get_updates(self) -> list[dict]:
        url = f"{TELEGRAM_API}/bot{self.token}/getUpdates"
        params = {"offset": self._offset, "timeout": int(self.timeout),
                  "allowed_updates": '["message"]'}
        resp = httpx.get(url, params=params, timeout=self.timeout + 10)
        data = resp.json()
        return data.get("result", []) if data.get("ok") else []

    def _send(self, chat_id: str | int, text: str) -> None:
        url = f"{TELEGRAM_API}/bot{self.token}/sendMessage"
        httpx.post(url, json={"chat_id": chat_id, "text": text,
                              "parse_mode": "HTML", "disable_web_page_preview": True},
                   timeout=15)

    # --- update handling --------------------------------------------------

    def handle_update(self, update: dict[str, Any]) -> None:
        self._offset = max(self._offset, int(update.get("update_id", 0)) + 1)
        msg = update.get("message") or update.get("edited_message")
        if not msg:
            return
        text = msg.get("text")
        if not text:
            return
        chat = msg.get("chat", {})
        chat_id = chat.get("id")
        username = chat.get("username") or chat.get("first_name")
        if chat_id is None:
            return
        reply = handle_command(self.store, chat_id, username, text)
        if reply:
            try:
                self._send(chat_id, reply)
            except httpx.HTTPError:
                pass  # a failed reply must not stall the poll loop

    def poll_once(self) -> int:
        """Fetch and handle one batch of updates. Returns how many were handled."""
        try:
            updates = self._get_updates()
        except httpx.HTTPError:
            return 0
        for u in updates:
            self.handle_update(u)
        return len(updates)

    # --- background loop --------------------------------------------------

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, name="telegram-bot", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()

    def _loop(self) -> None:
        while not self._stop.is_set():
            try:
                self.poll_once()
            except Exception:
                time.sleep(3)  # network hiccup — back off, keep going
            self._stop.wait(self.poll_interval)
