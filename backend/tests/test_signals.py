"""Signal watcher: breakout/breakdown event alerting, dedupe, and the run_once
dispatch loop (notifier + analyze both faked, so no engine/network needed)."""
from backend.app.notify.signals import (
    SentStore,
    SignalWatcher,
    event_signal,
    is_alertable,
)


def _result(ticker="BTC-USD", event="breakout", action="BUY", key="BTC-USD:BUY:2026-07-21"):
    sig = None
    if event:
        sig = {
            "event": event,
            "action": action,
            "symbol": ticker,
            "current_price": 100.0,
            "entry_low": 99.5, "entry_high": 100.5,
            "take_profit": 120.0, "stop_loss": 90.0,
            "confidence": 80, "timeframe": "1D",
            "reasons": ["Closed above the box top"],
            "dedupe_key": key,
        }
    return {"ticker": ticker, "recommendation": "Buy", "signal": sig}


class FakeNotifier:
    def __init__(self, ok=True):
        self.ok = ok
        self.sent = []

    def send_signal(self, signal, asset_type=None, exchange=None):
        self.sent.append(signal)
        return {"ok": self.ok, "error": None if self.ok else "boom"}


# --- alertability ---------------------------------------------------------

def test_is_alertable_on_configured_events():
    assert is_alertable(_result(event="breakout"), ["breakout", "breakdown"]) is True
    assert is_alertable(_result(event="breakdown", action="SELL"), ["breakout", "breakdown"]) is True
    # only breakouts wanted -> a breakdown is not alertable
    assert is_alertable(_result(event="breakdown", action="SELL"), ["breakout"]) is False
    # no event at all (inside box)
    assert is_alertable(_result(event=None), ["breakout", "breakdown"]) is False


def test_event_signal_accessor():
    assert event_signal(_result())["action"] == "BUY"
    assert event_signal(_result(event=None)) is None


# --- SentStore dedupe -----------------------------------------------------

def test_sent_store_dedupe(tmp_path):
    store = SentStore(tmp_path / "sig.sqlite")
    assert store.was_sent("k1") is False
    store.mark("k1")
    assert store.was_sent("k1") is True


# --- run_once dispatch ----------------------------------------------------

def test_breakout_sent_once_then_deduped(tmp_path):
    notifier = FakeNotifier(ok=True)
    results = {"BTC-USD": _result(event="breakout", key="BTC-USD:BUY:2026-07-21")}
    watcher = SignalWatcher(notifier, lambda s: results[s], ["BTC-USD"],
                            sent_store=SentStore(tmp_path / "s.sqlite"))
    first = watcher.run_once()
    assert first[0]["status"] == "sent"
    assert first[0]["action"] == "BUY"
    assert len(notifier.sent) == 1
    # same breakout candle -> deduped
    assert watcher.run_once()[0]["status"] == "duplicate"
    assert len(notifier.sent) == 1
    # a NEW breakout candle (new key) -> sent again
    results["BTC-USD"] = _result(event="breakout", key="BTC-USD:BUY:2026-08-01")
    assert watcher.run_once()[0]["status"] == "sent"
    assert len(notifier.sent) == 2


def test_breakdown_sends_sell(tmp_path):
    notifier = FakeNotifier(ok=True)
    watcher = SignalWatcher(
        notifier, lambda s: _result(event="breakdown", action="SELL",
                                    key="BTC-USD:SELL:2026-07-21"),
        ["BTC-USD"], sent_store=SentStore(tmp_path / "s.sqlite"),
    )
    out = watcher.run_once()
    assert out[0]["status"] == "sent"
    assert notifier.sent[0]["action"] == "SELL"


def test_no_event_is_skipped(tmp_path):
    notifier = FakeNotifier()
    watcher = SignalWatcher(notifier, lambda s: _result(event=None), ["BTC-USD"],
                            sent_store=SentStore(tmp_path / "s.sqlite"))
    assert watcher.run_once()[0]["status"] == "no_event"
    assert notifier.sent == []


def test_analyze_error_is_reported(tmp_path):
    def boom(_):
        raise RuntimeError("no data")

    watcher = SignalWatcher(FakeNotifier(), boom, ["BTC-USD"],
                            sent_store=SentStore(tmp_path / "s.sqlite"))
    assert watcher.run_once()[0]["status"] == "error"


def test_send_failure_not_marked(tmp_path):
    notifier = FakeNotifier(ok=False)
    store = SentStore(tmp_path / "s.sqlite")
    watcher = SignalWatcher(notifier, lambda s: _result(key="BTC-USD:BUY:2026-07-21"),
                            ["BTC-USD"], sent_store=store)
    out = watcher.run_once()
    assert out[0]["status"] == "send_failed"
    assert store.was_sent("BTC-USD:BUY:2026-07-21") is False
