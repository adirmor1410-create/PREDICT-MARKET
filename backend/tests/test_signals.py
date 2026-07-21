"""Signal watcher: actionability rules, dedupe, and the run_once dispatch loop
(notifier + analyze both faked, so no engine/network needed)."""
from backend.app.notify.signals import (
    SentStore,
    SignalWatcher,
    is_actionable,
    signal_key,
    signal_params,
)


def _result(ticker="BTC-USD", rec="Buy", valid=True, order_type="market", as_of="2026-07-21"):
    return {
        "ticker": ticker,
        "as_of": as_of,
        "recommendation": rec,
        "risk": {
            "valid": valid,
            "order_type": order_type,
            "entry": 100.0,
            "stop_loss": 90.0,
            "take_profit": 120.0,
            "account_equity": 10000.0,
            "risk_pct": 1.0,
        },
    }


class FakeNotifier:
    def __init__(self, ok=True):
        self.ok = ok
        self.sent = []

    def send_signal(self, **params):
        self.sent.append(params)
        return {"ok": self.ok, "error": None if self.ok else "boom"}


# --- actionability --------------------------------------------------------

def test_is_actionable_thresholds():
    assert is_actionable(_result(rec="Buy"), "Buy") is True
    assert is_actionable(_result(rec="Strong Buy"), "Buy") is True
    assert is_actionable(_result(rec="Stay"), "Buy") is False
    assert is_actionable(_result(rec="Buy"), "Strong Buy") is False


def test_is_actionable_requires_valid_plan():
    assert is_actionable(_result(valid=False)) is False
    assert is_actionable(_result(order_type="none")) is False


def test_signal_params_mapping():
    p = signal_params(_result())
    assert p == {
        "symbol": "BTC-USD", "entry_price": 100.0, "stop_price": 90.0,
        "target_price": 120.0, "account_equity": 10000.0, "risk_percent": 1.0,
    }


def test_signal_key_includes_as_of_and_rec():
    assert signal_key(_result(as_of="2026-07-21", rec="Buy")) == "BTC-USD:2026-07-21:Buy"


# --- SentStore dedupe -----------------------------------------------------

def test_sent_store_dedupe(tmp_path):
    store = SentStore(tmp_path / "sig.sqlite")
    assert store.was_sent("k1") is False
    store.mark("k1")
    assert store.was_sent("k1") is True


# --- run_once dispatch ----------------------------------------------------

def test_run_once_sends_new_signal_then_dedupes(tmp_path):
    notifier = FakeNotifier(ok=True)
    results = {"BTC-USD": _result(rec="Strong Buy")}
    watcher = SignalWatcher(
        notifier, lambda s: results[s], ["BTC-USD"],
        min_recommendation="Buy", sent_store=SentStore(tmp_path / "s.sqlite"),
    )
    first = watcher.run_once()
    assert first[0]["status"] == "sent"
    assert len(notifier.sent) == 1
    # same closed candle -> not sent again
    second = watcher.run_once()
    assert second[0]["status"] == "duplicate"
    assert len(notifier.sent) == 1
    # new candle (new as_of) -> sent again
    results["BTC-USD"] = _result(rec="Strong Buy", as_of="2026-07-22")
    third = watcher.run_once()
    assert third[0]["status"] == "sent"
    assert len(notifier.sent) == 2


def test_run_once_skips_non_actionable(tmp_path):
    notifier = FakeNotifier()
    watcher = SignalWatcher(
        notifier, lambda s: _result(rec="Stay"), ["BTC-USD"],
        sent_store=SentStore(tmp_path / "s.sqlite"),
    )
    out = watcher.run_once()
    assert out[0]["status"] == "not_actionable"
    assert notifier.sent == []


def test_run_once_handles_analyze_error(tmp_path):
    def boom(_):
        raise RuntimeError("no data")

    watcher = SignalWatcher(FakeNotifier(), boom, ["BTC-USD"],
                            sent_store=SentStore(tmp_path / "s.sqlite"))
    out = watcher.run_once()
    assert out[0]["status"] == "error"


def test_run_once_reports_send_failure_and_does_not_mark(tmp_path):
    notifier = FakeNotifier(ok=False)
    store = SentStore(tmp_path / "s.sqlite")
    watcher = SignalWatcher(notifier, lambda s: _result(rec="Buy"), ["BTC-USD"],
                            sent_store=store)
    out = watcher.run_once()
    assert out[0]["status"] == "send_failed"
    # not marked, so a later successful run can retry
    assert store.was_sent("BTC-USD:2026-07-21:Buy") is False
