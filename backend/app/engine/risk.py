"""Step 8: ATR-based risk management, order plan, and position sizing.

Produces a complete, actionable trade plan:
  - order type (market vs limit) and the entry price to use
  - stop-loss (SL) and take-profit (TP) levels
  - reward:risk ratio and the actual dollar profit vs dollar loss for the sized
    position
  - whether leverage is typically available for the asset class
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any

from .util import round_price


@dataclass
class RiskPlan:
    # --- order ---
    order_type: str                 # 'market' | 'limit' | 'none'
    entry: float                    # price to enter at
    entry_note: str
    # --- levels ---
    stop: float                     # stop-loss (SL)
    target: float                   # take-profit (TP)
    stop_loss: float                # explicit alias of `stop`
    take_profit: float              # explicit alias of `target`
    risk_per_share: float
    stop_basis: str                 # how the stop was placed (box floor vs risk cap)
    target_r_multiple: float
    # --- ratio & money ---
    reward_risk: float              # profit:loss ratio (e.g. 2.0 == 1:2)
    profit_loss_ratio: str          # human form, e.g. "1 : 2.0"
    meets_min_rr: bool
    potential_profit: float         # $ if TP hit
    potential_loss: float           # $ if SL hit
    risk_amount: float              # alias of potential_loss
    # --- sizing ---
    shares: float
    fractional: bool
    position_value: float
    account_equity: float
    risk_pct: float
    atr: float
    # --- leverage ---
    leverage: dict[str, Any] = field(default_factory=dict)
    valid: bool = True
    reason: str | None = None


def _size(shares_exact: float, fractional: bool) -> float:
    """Whole units for stocks; up to 8 decimals for fractional (crypto)."""
    if fractional:
        return round(shares_exact, 8)
    return float(math.floor(shares_exact))


def _leverage_for(asset_type: str, cfg: dict) -> dict[str, Any]:
    lev = cfg.get("leverage", {})
    info = lev.get(asset_type) or lev.get("stock") or {}
    return {
        "available": bool(info.get("available", False)),
        "typical_max": info.get("typical_max", 1),
        "note": info.get("note", ""),
        "sized_at": "1x (unleveraged)",
    }


def _invalid(order_type: str, entry: float, atr_value: float, cfg: dict,
             equity: float, pct: float, fractional: bool, asset_type: str,
             reason: str, entry_note: str = "") -> RiskPlan:
    tr = float(cfg["target_r_multiple"])
    return RiskPlan(
        order_type=order_type, entry=round_price(entry), entry_note=entry_note,
        stop=0.0, target=0.0, stop_loss=0.0, take_profit=0.0, risk_per_share=0.0,
        stop_basis="", target_r_multiple=tr, reward_risk=0.0, profit_loss_ratio="n/a",
        meets_min_rr=False, potential_profit=0.0, potential_loss=0.0, risk_amount=0.0,
        shares=0, fractional=fractional, position_value=0.0, account_equity=equity,
        risk_pct=pct, atr=round_price(atr_value),
        leverage=_leverage_for(asset_type, cfg), valid=False, reason=reason,
    )


def build_risk_plan(
    entry: float,
    box_floor: float,
    atr_value: float,
    cfg: dict,
    account_equity: float | None = None,
    risk_pct: float | None = None,
    fractional: bool = False,
    order_type: str = "market",
    entry_note: str = "",
    asset_type: str = "stock",
) -> RiskPlan:
    entry = float(entry)
    box_floor = float(box_floor)
    atr_value = float(atr_value)
    equity = float(account_equity if account_equity is not None else cfg["account_equity"])
    pct = float(risk_pct if risk_pct is not None else cfg["risk_pct"])
    atr_mult = float(cfg["atr_multiplier"])
    max_risk_atr = float(cfg.get("max_risk_atr", 0) or 0)
    target_r = float(cfg["target_r_multiple"])
    min_rr = float(cfg["risk_reward_min"])

    if order_type == "none":
        return _invalid(order_type, entry, atr_value, cfg, equity, pct, fractional,
                        asset_type, reason=entry_note or "No long entry setup.",
                        entry_note=entry_note)

    # Stop below the box floor (Darvas), but never risk more than `max_risk_atr`
    # ATRs from entry — a tall/volatile box would otherwise push the stop (and
    # the 2R target) absurdly far. Whichever stop is TIGHTER (higher) wins.
    box_stop = box_floor - atr_mult * atr_value
    stop = box_stop
    stop_basis = f"box floor − {atr_mult:g}×ATR"
    if max_risk_atr > 0:
        cap_stop = entry - max_risk_atr * atr_value
        if cap_stop > box_stop:
            stop = cap_stop
            stop_basis = f"risk capped at {max_risk_atr:g}×ATR from entry (box wider than cap)"
    risk_per_share = entry - stop

    if risk_per_share <= 0 or entry <= 0 or atr_value <= 0:
        return _invalid(order_type, entry, atr_value, cfg, equity, pct, fractional,
                        asset_type, reason="Stop is at or above entry; no viable long setup.",
                        entry_note=entry_note)

    target = entry + risk_per_share * target_r
    reward_risk = (target - entry) / risk_per_share
    risk_budget = equity * (pct / 100.0)
    shares_exact = risk_budget / risk_per_share
    max_affordable = equity / entry            # never larger than buying power (1x)
    shares = max(0.0, _size(min(shares_exact, max_affordable), fractional))

    potential_loss = round(shares * risk_per_share, 2)
    potential_profit = round(shares * (target - entry), 2)

    return RiskPlan(
        order_type=order_type,
        entry=round_price(entry),
        entry_note=entry_note,
        stop=round_price(stop),
        target=round_price(target),
        stop_loss=round_price(stop),
        take_profit=round_price(target),
        risk_per_share=round_price(risk_per_share),
        stop_basis=stop_basis,
        target_r_multiple=target_r,
        reward_risk=round(reward_risk, 2),
        profit_loss_ratio=f"1 : {round(reward_risk, 2)}",
        meets_min_rr=reward_risk >= min_rr,
        potential_profit=potential_profit,
        potential_loss=potential_loss,
        risk_amount=potential_loss,
        shares=shares,
        fractional=fractional,
        position_value=round(shares * entry, 2),
        account_equity=equity,
        risk_pct=pct,
        atr=round_price(atr_value),
        leverage=_leverage_for(asset_type, cfg),
        valid=True,
    )
