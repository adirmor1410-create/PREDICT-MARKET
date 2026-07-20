import pandas as pd

from backend.app.engine.boxes import detect_boxes, evaluate_breakout


def make_df(bars):
    """bars: list of (open, high, low, close); volume constant."""
    df = pd.DataFrame(bars, columns=["open", "high", "low", "close"])
    df["volume"] = 1e6
    df.index = pd.date_range("2024-01-01", periods=len(df), freq="B")
    return df


def flat_bar(px, spread=0.5):
    return (px, px + spread, px - spread, px)


def test_box_forms_after_top_and_bottom_confirm():
    bars = [flat_bar(10 + i) for i in range(5)]        # rally to a high of ~14.5
    bars += [flat_bar(13.0)] * 6                        # fail to make new highs/lows
    df = make_df(bars)
    scan = detect_boxes(df, lookback=20, confirm_candles=3)
    assert len(scan.boxes) == 1
    box = scan.boxes[0]
    assert box.top == 14.5           # high of the peak candle
    assert box.bottom == 12.5        # low of the consolidation candles
    assert box.outcome is None       # still active


def test_wick_above_top_does_not_break_out():
    bars = [flat_bar(10 + i) for i in range(5)]
    bars += [flat_bar(13.0)] * 6
    # Wick pierces the top but the candle CLOSES back inside the box.
    bars += [(13.0, 15.5, 12.8, 13.2)]
    df = make_df(bars)
    scan = detect_boxes(df, lookback=20, confirm_candles=3)
    sig = evaluate_breakout(df, scan)
    assert scan.boxes[0].outcome is None
    assert sig.status == "inside_box"


def test_close_above_top_is_breakout():
    bars = [flat_bar(10 + i) for i in range(5)]
    bars += [flat_bar(13.0)] * 6
    bars += [(13.0, 15.5, 13.0, 15.0)]   # closes above 14.5 top
    df = make_df(bars)
    scan = detect_boxes(df, lookback=20, confirm_candles=3)
    sig = evaluate_breakout(df, scan)
    assert scan.boxes[0].outcome == "breakout"
    assert sig.status == "breakout"
    assert sig.bars_since == 0
    assert sig.is_fresh
    assert sig.strength is not None and sig.strength > 0


def test_close_below_bottom_is_breakdown():
    bars = [flat_bar(10 + i) for i in range(5)]
    bars += [flat_bar(13.0)] * 6
    bars += [(13.0, 13.2, 11.0, 11.5)]   # closes below 12.5 bottom
    df = make_df(bars)
    scan = detect_boxes(df, lookback=20, confirm_candles=3)
    sig = evaluate_breakout(df, scan)
    assert scan.boxes[0].outcome == "breakdown"
    assert sig.status == "breakdown"


def test_failed_breakout_reentry_reads_inside_box():
    bars = [flat_bar(10 + i) for i in range(5)]
    bars += [flat_bar(13.0)] * 6
    bars += [(13.0, 15.5, 13.0, 15.0)]   # breakout close
    bars += [(15.0, 15.1, 12.9, 13.0)]   # falls back inside the old range
    df = make_df(bars)
    scan = detect_boxes(df, lookback=20, confirm_candles=3)
    sig = evaluate_breakout(df, scan)
    assert sig.status == "inside_box"


def test_nested_box_flags_multilayered_accumulation():
    bars = [flat_bar(10 + i) for i in range(5)]      # run-up
    bars += [flat_bar(13.0)] * 6                      # box 1: ~12.5-14.5
    bars += [(13.0, 15.5, 13.0, 15.0)]               # breakout
    bars += [flat_bar(13.5)] * 8                      # box 2 forms back inside box 1's range
    df = make_df(bars)
    scan = detect_boxes(df, lookback=20, confirm_candles=3)
    assert len(scan.boxes) >= 2
    assert scan.boxes[-1].nested_in_previous


def test_no_box_in_straight_trend():
    bars = [flat_bar(10 + i * 2) for i in range(30)]  # new high every single bar
    df = make_df(bars)
    scan = detect_boxes(df, lookback=20, confirm_candles=3)
    sig = evaluate_breakout(df, scan)
    assert scan.boxes == []
    assert sig.status == "no_box"


def test_breakout_goes_stale_after_fresh_window():
    bars = [flat_bar(10 + i) for i in range(5)]
    bars += [flat_bar(13.0)] * 6
    bars += [(13.0, 15.5, 13.0, 15.0)]
    # keeps making marginal new highs (no new box can confirm), stays above top
    bars += [flat_bar(15.6 + 0.2 * i, spread=0.1) for i in range(7)]
    df = make_df(bars)
    scan = detect_boxes(df, lookback=20, confirm_candles=3)
    sig = evaluate_breakout(df, scan, fresh_bars=5)
    assert sig.status == "breakout"
    assert not sig.is_fresh
