"""Config layer: single YAML file loaded at startup, no hardcoded engine constants."""
from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import yaml

DEFAULT_CONFIG_PATH = Path(__file__).resolve().parents[2] / "config.yaml"

_cached: dict[str, Any] | None = None
_cached_path: Path | None = None


def load_config(path: str | os.PathLike | None = None) -> dict[str, Any]:
    """Load and cache the YAML config. `CONFIG_PATH` env var overrides the default."""
    global _cached, _cached_path
    cfg_path = Path(path or os.environ.get("CONFIG_PATH") or DEFAULT_CONFIG_PATH)
    if _cached is not None and _cached_path == cfg_path:
        return _cached
    with open(cfg_path) as f:
        cfg = yaml.safe_load(f)
    _validate(cfg)
    _cached, _cached_path = cfg, cfg_path
    return cfg


def reset_config_cache() -> None:
    global _cached, _cached_path
    _cached = None
    _cached_path = None


def _validate(cfg: dict[str, Any]) -> None:
    required = [
        "box_candle_periods", "box_confirm_candles", "ema_fast", "ema_slow",
        "rvol_period", "rvol_threshold", "atr_period", "atr_multiplier",
        "target_r_multiple", "account_equity", "risk_pct",
        "confidence_score_weights", "market_context", "recommendation", "data",
    ]
    missing = [k for k in required if k not in cfg]
    if missing:
        raise ValueError(f"config.yaml missing required keys: {missing}")
    weights = cfg["confidence_score_weights"]
    total = sum(weights.values())
    if abs(total - 1.0) > 1e-6:
        raise ValueError(f"confidence_score_weights must sum to 1.0 (got {total})")
