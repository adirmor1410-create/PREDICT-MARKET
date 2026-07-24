"""Signal update notifications (#5): significant-change detection, the update
message, and the watcher sending an update instead of a duplicate."""
from backend.app.notify.signals import (
    SentStore,
    SignalWatcher,
    significant_change,
)
from backend.app.notify.telegram import build_update_message


def _sig(conf=80, tp=120.0, sl=90.0, vol=18.0, key="BTC-USD:BUY:1D:2026-07-21"):
    return {"event": "breakout", "action": "BUY", "symbol": "BTC-USD",
            "current_price": 100.0, "entry_low": 99.5, "entry_high": 100.5,
            "take_profit": tp, "stop_loss": sl, "confidence": conf, "timeframe": "1D",
            "reasons": ["x"], "dedupe_key": key,
            "quality": [{"factor": "rvol", "label": "Volume", "points": vol}]}


def _result(sig):
    return {"ticker": sig["symbol"], "recommendation": "Buy", "signal": sig}


class FakeNotifier:
    def __init__(self):
        self.chat_id = "C"
        self.signals = []
        self.updates = []

    def send_signal(self, signal, asset_type=None, exchange=None, chat_id=None):
        self.signals.append(signal)
        return {"ok": True}

    def send_update(self, old, new, changes, asset_type=None, exchange=None, chat_id=None):
        self.updates.append((old, new, changes))
        return {"ok": True}


# --- change detection -----------------------------------------------------

def test_no_change_is_not_significant():
    changed, reasons = significant_change(_sig(), _sig())
    assert changed is False and reasons == []


def test_confidence_jump_is_significant():
    changed, reasons = significant_change(_sig(conf=70), _sig(conf=85),
                                          {"min_confidence_delta": 10})
    assert changed is True
    assert any("Confidence" in r for r in reasons)


def test_level_move_is_significant():
    changed, reasons = significant_change(_sig(tp=120), _sig(tp=130),
                                          {"min_level_change_pct": 1.0})
    assert changed is True
    assert any("Take-profit" in r for r in reasons)


def test_volume_improvement_is_significant():
    changed, reasons = significant_change(_sig(vol=10), _sig(vol=20),
                                          {"min_volume_points_delta": 5})
    assert changed is True
    assert any("Volume" in r for r in reasons)


def test_small_change_below_threshold_ignored():
    changed, _ = significant_change(_sig(conf=80), _sig(conf=83),
                                    {"min_confidence_delta": 10})
    assert changed is False


# --- update message -------------------------------------------------------

def test_update_message_layout():
    text, markup = build_update_message(_sig(conf=70), _sig(conf=85),
                                        ["Confidence up 70% → 85%"], asset_type="crypto")
    assert text.startswith("🔄 <b>SIGNAL UPDATE</b>")
    assert "📝 <b>What changed:</b>" in text
    assert "• Confidence up 70% → 85%" in text
    assert markup["inline_keyboard"][0][0]["url"].endswith("BINANCE:BTCUSDT")


# --- watcher integration --------------------------------------------------

def test_watcher_sends_update_on_significant_change(tmp_path):
    notifier = FakeNotifier()
    state = {"sig": _sig(conf=70)}
    watcher = SignalWatcher(
        notifier, lambda s: _result(state["sig"]), ["BTC-USD"],
        sent_store=SentStore(tmp_path / "s.sqlite"),
        updates={"enabled": True, "min_confidence_delta": 10},
    )
    # first pass: fresh signal is sent
    assert watcher.run_once()[0]["status"] == "sent"
    assert len(notifier.signals) == 1
    # same candle, confidence jumps -> UPDATE, not duplicate
    state["sig"] = _sig(conf=85)
    out = watcher.run_once()[0]
    assert out["status"] == "updated"
    assert len(notifier.updates) == 1
    # same candle, no further change -> duplicate (silent)
    out = watcher.run_once()[0]
    assert out["status"] == "duplicate"
    assert len(notifier.updates) == 1


def test_watcher_updates_disabled_stays_duplicate(tmp_path):
    notifier = FakeNotifier()
    state = {"sig": _sig(conf=70)}
    watcher = SignalWatcher(
        notifier, lambda s: _result(state["sig"]), ["BTC-USD"],
        sent_store=SentStore(tmp_path / "s.sqlite"),
        updates={"enabled": False},
    )
    watcher.run_once()
    state["sig"] = _sig(conf=90)
    assert watcher.run_once()[0]["status"] == "duplicate"
    assert notifier.updates == []
