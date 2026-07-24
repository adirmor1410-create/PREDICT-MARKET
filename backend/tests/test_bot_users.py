"""Telegram user registry (#1), per-user preferences (#2), and the bot's
command handling + pref-filtered broadcast."""
from backend.app.notify.bot import TelegramBot, handle_command
from backend.app.notify.signals import SentStore, SignalWatcher
from backend.app.notify.users import UserStore, wants


def _sig(symbol="BTC-USD", action="BUY", confidence=80, timeframe="1D",
         key="BTC-USD:BUY:1D:2026-07-21"):
    return {"event": "breakout" if action == "BUY" else "breakdown", "action": action,
            "symbol": symbol, "current_price": 100.0, "entry_low": 99.5, "entry_high": 100.5,
            "take_profit": 120.0, "stop_loss": 90.0, "confidence": confidence,
            "timeframe": timeframe, "reasons": ["x"], "dedupe_key": key}


def _result(sig):
    return {"ticker": sig["symbol"], "recommendation": "Buy", "signal": sig}


class FakeNotifier:
    def __init__(self, ok=True):
        self.ok = ok
        self.chat_id = None
        self.sent = []  # (chat_id, signal)

    def send_signal(self, signal, asset_type=None, exchange=None, chat_id=None):
        self.sent.append((chat_id, signal))
        return {"ok": self.ok, "error": None if self.ok else "boom"}


# --- UserStore ------------------------------------------------------------

def test_register_and_deactivate(tmp_path):
    store = UserStore(tmp_path / "u.sqlite")
    u = store.register(111, "alice")
    assert u["active"] is True
    assert u["username"] == "alice"
    assert store.count_active() == 1
    # idempotent re-register keeps one row
    store.register(111, "alice")
    assert store.count_active() == 1
    assert store.deactivate(111) is True
    assert store.count_active() == 0
    # /start again reactivates
    store.register(111)
    assert store.count_active() == 1


def test_default_prefs_and_update(tmp_path):
    store = UserStore(tmp_path / "u.sqlite")
    store.register(1, "bob")
    u = store.set_prefs(1, symbols=["btc-usd", "eth-usd"], min_confidence=70,
                        actions=["buy"], timeframes=["1d"])
    p = u["prefs"]
    assert p["symbols"] == ["BTC-USD", "ETH-USD"]   # upper-cased
    assert p["min_confidence"] == 70
    assert p["actions"] == ["BUY"]
    assert p["timeframes"] == ["1D"]


def test_min_confidence_clamped(tmp_path):
    store = UserStore(tmp_path / "u.sqlite")
    store.register(1)
    assert store.set_prefs(1, min_confidence=999)["prefs"]["min_confidence"] == 100
    assert store.set_prefs(1, min_confidence=-5)["prefs"]["min_confidence"] == 0


# --- preference matching --------------------------------------------------

def test_wants_filters_by_prefs():
    user = {"prefs": {"symbols": ["BTC-USD"], "min_confidence": 70,
                      "actions": ["BUY"], "timeframes": ["1D"]}}
    assert wants(user, _sig(confidence=80)) is True
    assert wants(user, _sig(confidence=60)) is False           # below min conf
    assert wants(user, _sig(action="SELL", confidence=80)) is False  # wrong action
    assert wants(user, _sig(symbol="ETH-USD", confidence=80)) is False  # wrong symbol
    assert wants(user, _sig(timeframe="4H", confidence=80)) is False    # wrong tf


def test_wants_empty_symbols_means_all():
    user = {"prefs": {"symbols": [], "min_confidence": 0,
                      "actions": ["BUY", "SELL"], "timeframes": ["1D"]}}
    assert wants(user, _sig(symbol="ANYTHING-USD")) is True


# --- bot commands ---------------------------------------------------------

def test_start_registers_user(tmp_path):
    store = UserStore(tmp_path / "u.sqlite")
    reply = handle_command(store, 42, "carol", "/start")
    assert "Welcome" in reply
    assert store.count_active() == 1


def test_stop_deactivates(tmp_path):
    store = UserStore(tmp_path / "u.sqlite")
    handle_command(store, 42, "carol", "/start")
    reply = handle_command(store, 42, "carol", "/stop")
    assert "unsubscribed" in reply.lower()
    assert store.count_active() == 0


def test_pref_commands(tmp_path):
    store = UserStore(tmp_path / "u.sqlite")
    handle_command(store, 7, "dan", "/start")
    handle_command(store, 7, "dan", "/symbols BTC-USD ETH-USD")
    handle_command(store, 7, "dan", "/minconfidence 75")
    handle_command(store, 7, "dan", "/alerts buy")
    handle_command(store, 7, "dan", "/timeframes 1D")
    p = store.get(7)["prefs"]
    assert p["symbols"] == ["BTC-USD", "ETH-USD"]
    assert p["min_confidence"] == 75
    assert p["actions"] == ["BUY"]
    # /symbols all clears the filter
    handle_command(store, 7, "dan", "/symbols all")
    assert store.get(7)["prefs"]["symbols"] == []


def test_status_and_help(tmp_path):
    store = UserStore(tmp_path / "u.sqlite")
    handle_command(store, 7, "dan", "/start")
    assert "preferences" in handle_command(store, 7, "dan", "/status").lower()
    assert "/symbols" in handle_command(store, 7, "dan", "/help")


def test_unknown_command(tmp_path):
    store = UserStore(tmp_path / "u.sqlite")
    handle_command(store, 7, "dan", "/start")
    assert "Unknown" in handle_command(store, 7, "dan", "/wat")


def test_handle_update_end_to_end(tmp_path):
    store = UserStore(tmp_path / "u.sqlite")
    bot = TelegramBot(token="T", store=store)
    outbox = []
    bot._send = lambda cid, text: outbox.append((cid, text))
    bot.handle_update({"update_id": 5, "message": {"text": "/start",
                       "chat": {"id": 99, "username": "erin"}}})
    assert store.count_active() == 1
    assert outbox and outbox[0][0] == 99
    assert bot._offset == 6  # advanced past this update


# --- broadcast via the watcher -------------------------------------------

def test_watcher_broadcasts_to_matching_users(tmp_path):
    store = UserStore(tmp_path / "u.sqlite")
    store.register(1, "a")                                   # default: all, both
    store.set_prefs(store.register(2, "b")["chat_id"], min_confidence=90)  # too strict
    notifier = FakeNotifier(ok=True)
    watcher = SignalWatcher(notifier, lambda s: _result(_sig(confidence=80)),
                            ["BTC-USD"], sent_store=SentStore(tmp_path / "s.sqlite"),
                            user_store=store)
    out = watcher.run_once()
    assert out[0]["status"] == "sent"
    # only user 1 matched (user 2 requires >=90 confidence)
    assert [c for c, _ in notifier.sent] == ["1"]


def test_watcher_no_users_no_legacy_chat_is_skipped(tmp_path):
    store = UserStore(tmp_path / "u.sqlite")   # no users registered
    notifier = FakeNotifier(ok=True)           # chat_id is None
    watcher = SignalWatcher(notifier, lambda s: _result(_sig()), ["BTC-USD"],
                            sent_store=SentStore(tmp_path / "s.sqlite"), user_store=store)
    out = watcher.run_once()
    assert out[0]["status"] == "send_failed"
    assert notifier.sent == []
