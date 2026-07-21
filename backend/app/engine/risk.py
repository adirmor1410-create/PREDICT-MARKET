"""Step 8: ATR-based risk management and position sizing."""
from __future__ import annotations

import math
from dataclasses import dataclass

from .util import round_price


@dataclass
class RiskPlan:
    entry: float
    stop: float
    risk_per_share: float
    target: float
    target_r_multiple: float
    reward_risk: float
    meets_min_rr: bool
    shares: float
    position_value: float
    risk_amount: float          # dollars at risk if stopped out
    account_equity: float
    risk_pct: float
    atr: float
    fractional: bool            # crypto trades in fractional units
    valid: bool
    reason: str | None = None


def _size(shares_exact: float, fractional: bool) -> float:
    """Whole units for stocks; up to 8 decimals for fractional (crypto)."""
    if fractional:
        return round(shares_exact, 8)
    return float(math.floor(shares_exact))


def build_risk_plan(
    entry: float,
    box_floor: float,
    atr_value: float,
    cfg: dict,
    account_equity: float | None = None,
    risk_pct: float | None = None,
    fractional: bool = False,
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
            entry=round_price(entry), stop=round_price(stop), risk_per_share=0.0,
            target=0.0, target_r_multiple=target_r, reward_risk=0.0,
            meets_min_rr=False, shares=0, position_value=0.0, risk_amount=0.0,
            account_equity=equity, risk_pct=pct, atr=round_price(atr_value),
            fractional=fractional,
            valid=False, reason="Stop is at or above entry; no viable long setup.",
        )

    target = entry + risk_per_share * target_r
    reward_risk = (target - entry) / risk_per_share
    risk_budget = equity * (pct / 100.0)
    shares_exact = risk_budget / risk_per_share
    # Never size a position larger than the account can buy.
    max_affordable = equity / entry
    shares = _size(min(shares_exact, max_affordable), fractional)
    shares = max(0.0, shares)

    return RiskPlan(
        entry=round_price(entry),
        stop=round_price(stop),
        risk_per_share=round_price(risk_per_share),
        target=round_price(target),
        target_r_multiple=target_r,
        reward_risk=round(reward_risk, 2),
        meets_min_rr=reward_risk >= min_rr,
        shares=shares,
        position_value=round(shares * entry, 2),
        risk_amount=round(shares * risk_per_share, 2),
        account_equity=equity,
        risk_pct=pct,
        atr=round_price(atr_value),
        fractional=fractional,
        valid=True,
    )
