"""Notification layer: Telegram delivery, user registry, and the signal watcher."""
from .bot import TelegramBot, handle_command
from .signals import (
    SentStore,
    SignalWatcher,
    event_signal,
    is_alertable,
    significant_change,
)
from .telegram import (
    TelegramError,
    TelegramNotifier,
    build_signal_message,
    build_update_message,
    tradingview_url,
)
from .users import DEFAULT_PREFS, UserStore, wants

__all__ = [
    "TelegramNotifier",
    "TelegramError",
    "build_signal_message",
    "tradingview_url",
    "build_update_message",
    "SignalWatcher",
    "SentStore",
    "is_alertable",
    "event_signal",
    "significant_change",
    "TelegramBot",
    "handle_command",
    "UserStore",
    "DEFAULT_PREFS",
    "wants",
]
