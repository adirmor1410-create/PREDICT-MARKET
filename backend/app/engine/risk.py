"""Step 8: ATR-based risk management and position sizing."""
from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass
class RiskPlan:
    entry: float
    stop: float
    risk_per_share: float
    target: float
    target_r_multiple: float
    reward_risk: float
    meets_min_rr: bool
    shares: int
    position_value: float
    risk_amount: float          # dollars at risk if stopped out
    account_equity: float
    risk_pct: float
    atr: float
    valid: bool
    reason: str | None = None


def build_risk_plan(
    entry: float,
    box_floor: float,
    atr_value: float,
    cfg: dict,
    account_equity: float | None = None,
    risk_pct: float | None = None,
) -> RiskPlan:
    entry = float(entry)
    box_floor = float(box_floor)
    atr_value = float(atr_value)
    equity = float(account_equity if account_equity is not None else cfg["account_equity"])
    pct = float(risk_pct if risk_pct is not None else cfg["risk_pct"])
    atr_mult = float(cfg["atr_multiplier"])
    target_r = float(cfg["target_r_multiple"])
    min_rr = float(cfg["risk_reward_min"])

    stop = box_floor - atr_mult * atr_value
    risk_per_share = entry - stop

    if risk_per_share <= 0 or entry <= 0 or atr_value <= 0:
        return RiskPlan(
            entry=round(entry, 2), stop=round(stop, 2), risk_per_share=0.0,
            target=0.0, target_r_multiple=target_r, reward_risk=0.0,
            meets_min_rr=False, shares=0, position_value=0.0, risk_amount=0.0,
            account_equity=equity, risk_pct=pct, atr=round(atr_value, 4),
            valid=False, reason="Stop is at or above entry; no viable long setup.",
        )

    target = entry + risk_per_share * target_r
    reward_risk = (target - entry) / risk_per_share
    risk_amount = equity * (pct / 100.0)
    shares = math.floor(risk_amount / risk_per_share)
    # Never size a position larger than the account can buy.
    max_affordable = math.floor(equity / entry)
    shares = max(0, min(shares, max_affordable))

    return RiskPlan(
        entry=round(entry, 2),
        stop=round(stop, 2),
        risk_per_share=round(risk_per_share, 2),
        target=round(target, 2),
        target_r_multiple=target_r,
        reward_risk=round(reward_risk, 2),
        meets_min_rr=reward_risk >= min_rr,
        shares=shares,
        position_value=round(shares * entry, 2),
        risk_amount=round(shares * risk_per_share, 2),
        account_equity=equity,
        risk_pct=pct,
        atr=round(atr_value, 4),
        valid=True,
    )
