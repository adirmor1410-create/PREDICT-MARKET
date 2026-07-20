"""Step 1 & 2: Darvas box construction, nesting detection, breakout confirmation.

Box lifecycle (classic Darvas, simplified to deterministic rules):
  1. A candidate TOP is the highest high inside the rolling lookback window.
     It is confirmed once `confirm_candles` consecutive candles fail to make a
     new high above it.
  2. After a top is confirmed, the candidate BOTTOM is the lowest low since the
     top candle. It is confirmed once `confirm_candles` consecutive candles fail
     to make a new low below it. Top + bottom => an active box.
  3. The box stays active until a CLOSED candle finishes beyond it:
     close > top => upside breakout, close < bottom => breakdown. Wicks that
     pierce the boundary intrabar and reverse never count.

All historical boxes are kept so a new box that overlaps a previous box's range
is flagged as a multilayered accumulation zone.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import pandas as pd


@dataclass
class Box:
    top: float
    bottom: float
    top_index: int          # bar index where the top candle occurred
    confirmed_index: int    # bar index where the bottom (and box) was confirmed
    end_index: int | None = None    # bar index of the breakout/breakdown candle
    outcome: str | None = None      # 'breakout' | 'breakdown' | None (active)
    nested_in_previous: bool = False

    @property
    def height(self) -> float:
        return self.top - self.bottom

    def overlaps(self, other: "Box") -> bool:
        return self.bottom <= other.top and other.bottom <= self.top


@dataclass
class BoxScanResult:
    boxes: list[Box] = field(default_factory=list)

    @property
    def active_box(self) -> Box | None:
        if self.boxes and self.boxes[-1].outcome is None:
            return self.boxes[-1]
        return None

    @property
    def last_box(self) -> Box | None:
        return self.boxes[-1] if self.boxes else None


def detect_boxes(
    df: pd.DataFrame,
    lookback: int = 20,
    confirm_candles: int = 3,
    max_history: int = 12,
) -> BoxScanResult:
    """Scan an OHLCV frame chronologically and return every box found."""
    highs = df["high"].to_numpy()
    lows = df["low"].to_numpy()
    closes = df["close"].to_numpy()
    n = len(df)
    result = BoxScanResult()

    state = "seek_top"          # seek_top -> seek_bottom -> in_box -> seek_top...
    cand_top = float("-inf")
    cand_top_i = -1
    cand_bottom = float("inf")
    fails = 0
    box: Box | None = None

    for i in range(n):
        h, l, c = float(highs[i]), float(lows[i]), float(closes[i])

        if state == "seek_top":
            window_start = max(0, i - lookback + 1)
            if h >= cand_top or cand_top_i < window_start:
                # new rolling high (or stale candidate fell out of the window)
                win_hi = highs[window_start : i + 1]
                j = int(win_hi.argmax())
                cand_top = float(win_hi[j])
                cand_top_i = window_start + j
                fails = 0 if cand_top_i == i else i - cand_top_i
            else:
                fails = i - cand_top_i
            if cand_top_i >= 0 and fails >= confirm_candles:
                state = "seek_bottom"
                cand_bottom = float(lows[cand_top_i : i + 1].min())
                fails = 0

        elif state == "seek_bottom":
            if h > cand_top:
                # top invalidated before the box completed; restart top search
                state = "seek_top"
                cand_top = h
                cand_top_i = i
                fails = 0
                continue
            if l < cand_bottom:
                cand_bottom = l
                fails = 0
            else:
                fails += 1
            if fails >= confirm_candles:
                box = Box(
                    top=cand_top,
                    bottom=cand_bottom,
                    top_index=cand_top_i,
                    confirmed_index=i,
                )
                if any(box.overlaps(prev) for prev in result.boxes):
                    box.nested_in_previous = True
                result.boxes.append(box)
                state = "in_box"

        elif state == "in_box":
            assert box is not None
            # Breakouts count only on CLOSED candles beyond the boundary.
            if c > box.top:
                box.outcome = "breakout"
                box.end_index = i
                state = "seek_top"
                cand_top = h
                cand_top_i = i
                fails = 0
            elif c < box.bottom:
                box.outcome = "breakdown"
                box.end_index = i
                state = "seek_top"
                cand_top = h
                cand_top_i = i
                fails = 0

    if len(result.boxes) > max_history:
        result.boxes = result.boxes[-max_history:]
    return result


@dataclass
class BreakoutSignal:
    status: str                 # 'breakout' | 'breakdown' | 'inside_box' | 'no_box'
    box: Box | None
    bars_since: int | None      # bars since the breakout candle closed
    strength: float | None      # (close - top) / box height, for upside breakouts
    is_fresh: bool              # breakout happened within `fresh_bars` closed candles


def evaluate_breakout(df: pd.DataFrame, scan: BoxScanResult, fresh_bars: int = 5) -> BreakoutSignal:
    """Classify the latest CLOSED candle against the most recent box."""
    last = scan.last_box
    if last is None:
        return BreakoutSignal("no_box", None, None, None, False)

    last_i = len(df) - 1
    close = float(df["close"].iloc[-1])

    if last.outcome is None:
        return BreakoutSignal("inside_box", last, None, None, False)

    bars_since = last_i - int(last.end_index)
    if last.outcome == "breakout" and close > last.top:
        height = max(last.height, 1e-9)
        strength = (close - last.top) / height
        return BreakoutSignal("breakout", last, bars_since, strength, bars_since <= fresh_bars)
    if last.outcome == "breakdown" and close < last.bottom:
        return BreakoutSignal("breakdown", last, bars_since, None, bars_since <= fresh_bars)
    # Broke a boundary earlier but price has since re-entered the range: treat
    # as back inside the box (failed break).
    return BreakoutSignal("inside_box", last, bars_since, None, False)
