"""Signal lifecycle (#4), paper trading (#7), and trade journal (#8)."""
import pytest

from backend.app.journal import ENTERED, IGNORED, TradeJournal
from backend.app.lifecycle import (
    ACTIVE,
    EXPIRED,
    SL_HIT,
    TP_HIT,
    SignalLifecycle,
)
from backend.app.paper import PaperTrader


def _sig(action="BUY", key="BTC-USD:BUY:1D:2026-07-21", symbol="BTC-USD",
         entry_low=99.5, entry_high=100.5, tp=120.0, sl=90.0, conf=80):
    return {"dedupe_key": key, "symbol": symbol, "action": action, "timeframe": "1D",
            "entry_low": entry_low, "entry_high": entry_high,
            "take_profit": tp, "stop_loss": sl, "confidence": conf}


# --- lifecycle ------------------------------------------------------------

def test_record_and_send_advances_to_active(tmp_path):
    lc = SignalLifecycle(tmp_path / "lc.sqlite")
    lc.record_and_send(_sig())
    sig = lc.get("BTC-USD:BUY:1D:2026-07-21")
    assert sig["state"] == ACTIVE
    assert sig["sent_ts"] is not None


def test_record_is_idempotent(tmp_path):
    lc = SignalLifecycle(tmp_path / "lc.sqlite")
    lc.record(_sig())
    lc.record(_sig())
    assert len(lc.list_recent()) == 1


def test_buy_resolves_tp_and_sl(tmp_path):
    lc = SignalLifecycle(tmp_path / "lc.sqlite")
    lc.record_and_send(_sig(key="k1"))
    resolved = lc.update_from_price("BTC-USD", 121.0)   # >= tp
    assert resolved and resolved[0]["state"] == TP_HIT
    assert lc.get("k1")["state"] == TP_HIT
    # further price moves don't re-resolve a closed signal
    assert lc.update_from_price("BTC-USD", 80.0) == []


def test_buy_stop_loss(tmp_path):
    lc = SignalLifecycle(tmp_path / "lc.sqlite")
    lc.record_and_send(_sig(key="k2"))
    resolved = lc.update_from_price("BTC-USD", 89.0)    # <= sl
    assert resolved[0]["state"] == SL_HIT


def test_sell_resolution_is_inverted(tmp_path):
    lc = SignalLifecycle(tmp_path / "lc.sqlite")
    # short: tp below entry, sl above entry
    lc.record_and_send(_sig(action="SELL", key="s1", tp=80.0, sl=110.0))
    resolved = lc.update_from_price("BTC-USD", 79.0)    # price falls to tp
    assert resolved[0]["state"] == TP_HIT


def test_expiry(tmp_path):
    lc = SignalLifecycle(tmp_path / "lc.sqlite", expiry_seconds=0)  # instant expiry
    lc.record_and_send(_sig(key="e1"))
    resolved = lc.update_from_price("BTC-USD", 100.0)   # neither tp nor sl
    assert resolved[0]["state"] == EXPIRED


def test_lifecycle_stats(tmp_path):
    lc = SignalLifecycle(tmp_path / "lc.sqlite")
    lc.record_and_send(_sig(key="w"))
    lc.record_and_send(_sig(key="l"))
    lc.update_from_price("BTC-USD", 121.0)   # both resolve on same price? both BUY tp=120
    stats = lc.stats()
    assert stats["resolved"] == 2
    assert stats["win_rate"] == 100.0


# --- paper trading --------------------------------------------------------

def test_open_position_sizes_to_risk(tmp_path):
    pt = PaperTrader(tmp_path / "p.sqlite", starting_balance=10_000, risk_pct=1.0)
    pos = pt.open_from_signal(_sig())          # entry 100, stop 90 -> risk 10/unit
    # risk amount = 1% of 10k = $100; qty = 100 / 10 = 10 units
    assert pos["qty"] == pytest.approx(10.0)
    assert pt.summary()["open_positions"] == 1


def test_open_is_idempotent(tmp_path):
    pt = PaperTrader(tmp_path / "p.sqlite")
    pt.open_from_signal(_sig())
    pt.open_from_signal(_sig())
    assert pt.summary()["open_positions"] == 1


def test_win_updates_balance(tmp_path):
    pt = PaperTrader(tmp_path / "p.sqlite", starting_balance=10_000, risk_pct=1.0)
    pt.open_from_signal(_sig())                # entry 100, tp 120, qty 10
    closed = pt.update_from_price("BTC-USD", 120.0)
    assert closed and closed[0]["outcome"] == TP_HIT
    # profit = (120-100)*10 = 200
    assert pt.balance() == pytest.approx(10_200.0)
    s = pt.summary()
    assert s["wins"] == 1 and s["win_rate"] == 100.0


def test_loss_updates_balance(tmp_path):
    pt = PaperTrader(tmp_path / "p.sqlite", starting_balance=10_000, risk_pct=1.0)
    pt.open_from_signal(_sig())                # entry 100, sl 90, qty 10
    pt.update_from_price("BTC-USD", 90.0)
    # loss = (90-100)*10 = -100  (== the risked amount)
    assert pt.balance() == pytest.approx(9_900.0)


def test_short_position_profit(tmp_path):
    pt = PaperTrader(tmp_path / "p.sqlite", starting_balance=10_000, risk_pct=1.0)
    pt.open_from_signal(_sig(action="SELL", tp=80.0, sl=110.0))  # entry 100
    pt.update_from_price("BTC-USD", 80.0)      # price falls -> short profits
    assert pt.balance() > 10_000


def test_paper_reset(tmp_path):
    pt = PaperTrader(tmp_path / "p.sqlite", starting_balance=5_000)
    pt.open_from_signal(_sig())
    pt.update_from_price("BTC-USD", 120.0)
    pt.reset()
    assert pt.balance() == 5_000
    assert pt.summary()["closed_positions"] == 0


# --- trade journal --------------------------------------------------------

def test_journal_record_and_list(tmp_path):
    j = TradeJournal(tmp_path / "j.sqlite")
    j.record("k1", "BTC-USD", "entered", "looked strong")
    j.record("k2", "ETH-USD", "ignored", "too extended")
    entries = j.list()
    assert len(entries) == 2
    assert entries[0]["decision"] in ("entered", "ignored")


def test_journal_rejects_bad_decision(tmp_path):
    j = TradeJournal(tmp_path / "j.sqlite")
    with pytest.raises(ValueError):
        j.record("k1", "BTC-USD", "maybe")


def test_journal_compare_to_system(tmp_path):
    lc = SignalLifecycle(tmp_path / "lc.sqlite")
    j = TradeJournal(tmp_path / "j.sqlite")
    # entered a signal that then hit TP; ignored one that also hit TP (missed winner)
    lc.record_and_send(_sig(key="taken"))
    lc.record_and_send(_sig(key="skipped"))
    lc.update_from_price("BTC-USD", 121.0)     # both resolve TP
    j.record("taken", "BTC-USD", ENTERED)
    j.record("skipped", "BTC-USD", IGNORED)
    cmp = j.compare_to_system(lc)
    assert cmp["entered"]["resolved"] == 1 and cmp["entered"]["tp"] == 1
    assert cmp["ignored"]["missed_winners"] == 1
    assert cmp["insight"]
