"""Config layer.

- `load_config()` — the YAML file, loaded once (validated at startup).
- `get_config()` — the *effective* runtime config: file values + any runtime
  overrides applied through the live config editor (PUT /api/config). Hot
  reload: changes apply immediately, no restart.
- `update_config()` / `reset_runtime_config()` — validated runtime edits.
- Named profiles (e.g. "Aggressive" / "Conservative") persisted to JSON.
"""
from __future__ import annotations

import copy
import json
import os
import threading
from pathlib import Path
from typing import Any

import yaml

DEFAULT_CONFIG_PATH = Path(__file__).resolve().parents[2] / "config.yaml"
DEFAULT_PROFILES_PATH = Path(__file__).resolve().parents[2] / "profiles.json"

_cached: dict[str, Any] | None = None
_cached_path: Path | None = None
_runtime: dict[str, Any] | None = None
_lock = threading.Lock()


def load_config(path: str | os.PathLike | None = None) -> dict[str, Any]:
    """Load and cache the YAML config file. `CONFIG_PATH` env var overrides."""
    global _cached, _cached_path
    cfg_path = Path(path or os.environ.get("CONFIG_PATH") or DEFAULT_CONFIG_PATH)
    if _cached is not None and _cached_path == cfg_path:
        return _cached
    with open(cfg_path) as f:
        cfg = yaml.safe_load(f)
    _validate(cfg)
    _cached, _cached_path = cfg, cfg_path
    return cfg


def get_config() -> dict[str, Any]:
    """Effective runtime config (file + live overrides)."""
    global _runtime
    with _lock:
        if _runtime is None:
            _runtime = copy.deepcopy(load_config())
        return _runtime


def reset_config_cache() -> None:
    global _cached, _cached_path, _runtime
    _cached = None
    _cached_path = None
    _runtime = None


# --------------------------------------------------------------------------
# Live editing (PUT /api/config)
# --------------------------------------------------------------------------

# Whitelist of runtime-editable keys: dotted path -> (type, min, max).
EDITABLE: dict[str, tuple[type, float, float]] = {
    "box_candle_periods": (int, 5, 100),
    "box_confirm_candles": (int, 1, 20),
    "box_max_history": (int, 1, 50),
    "ema_fast": (int, 5, 400),
    "ema_slow": (int, 10, 500),
    "adx_period": (int, 2, 100),
    "adx_min": (float, 0, 100),
    "weekly_ema": (int, 2, 100),
    "rvol_period": (int, 5, 100),
    "rvol_threshold": (float, 0.1, 20),
    "rsi_period": (int, 2, 100),
    "macd_fast": (int, 2, 100),
    "macd_slow": (int, 3, 200),
    "macd_signal": (int, 2, 100),
    "atr_period": (int, 2, 100),
    "atr_multiplier": (float, 0.1, 10),
    "max_risk_atr": (float, 0.5, 20),
    "risk_reward_min": (float, 0.5, 20),
    "target_r_multiple": (float, 0.5, 20),
    "account_equity": (float, 1, 1e12),
    "risk_pct": (float, 0.01, 100),
    "confidence_score_weights.breakout_speed": (float, 0, 1),
    "confidence_score_weights.rvol": (float, 0, 1),
    "confidence_score_weights.mtf_alignment": (float, 0, 1),
    "confidence_score_weights.rsi": (float, 0, 1),
    "confidence_score_weights.macd": (float, 0, 1),
    "market_context.vix_low": (float, 1, 100),
    "market_context.vix_high": (float, 1, 200),
    "market_context.max_adjustment": (float, 0, 50),
    "recommendation.strong_buy_min": (float, 0, 100),
    "recommendation.buy_min": (float, 0, 100),
    "recommendation.stay_min": (float, 0, 100),
    "earnings.warning_days": (int, 0, 30),
    "earnings.penalty": (float, 0, 100),
}


def _flatten(d: dict, prefix: str = "") -> dict[str, Any]:
    out: dict[str, Any] = {}
    for k, v in d.items():
        path = f"{prefix}{k}"
        if isinstance(v, dict):
            out.update(_flatten(v, f"{path}."))
        else:
            out[path] = v
    return out


def _set_path(d: dict, path: str, value: Any) -> None:
    keys = path.split(".")
    for k in keys[:-1]:
        d = d.setdefault(k, {})
    d[keys[-1]] = value


def validate_updates(patch: dict[str, Any]) -> dict[str, Any]:
    """Validate a (possibly nested) patch of editable values.

    Returns the normalized flat {dotted_path: value} dict, or raises ValueError.
    """
    flat = _flatten(patch)
    if not flat:
        raise ValueError("no updates provided")
    normalized: dict[str, Any] = {}
    for path, value in flat.items():
        if path not in EDITABLE:
            raise ValueError(f"'{path}' is not an editable setting")
        typ, lo, hi = EDITABLE[path]
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError(f"'{path}' must be a number")
        if typ is int and float(value) != int(value):
            raise ValueError(f"'{path}' must be an integer")
        value = typ(value)
        if not (lo <= value <= hi):
            raise ValueError(f"'{path}' must be between {lo} and {hi}")
        normalized[path] = value
    return normalized


def _cross_validate(cfg: dict[str, Any]) -> None:
    weights = cfg["confidence_score_weights"]
    total = sum(weights.values())
    if abs(total - 1.0) > 1e-6:
        raise ValueError(f"confidence_score_weights must sum to 1.0 (got {round(total, 4)})")
    if cfg["ema_fast"] >= cfg["ema_slow"]:
        raise ValueError("ema_fast must be smaller than ema_slow")
    if cfg["macd_fast"] >= cfg["macd_slow"]:
        raise ValueError("macd_fast must be smaller than macd_slow")
    rec = cfg["recommendation"]
    if not (rec["stay_min"] < rec["buy_min"] < rec["strong_buy_min"]):
        raise ValueError("recommendation bands must satisfy stay_min < buy_min < strong_buy_min")
    mc = cfg["market_context"]
    if mc["vix_low"] >= mc["vix_high"]:
        raise ValueError("vix_low must be smaller than vix_high")


def update_config(patch: dict[str, Any]) -> dict[str, Any]:
    """Apply a validated patch to the runtime config (hot reload). Atomic:
    either every update applies or none do."""
    normalized = validate_updates(patch)
    with _lock:
        current = _runtime if _runtime is not None else copy.deepcopy(load_config())
        candidate = copy.deepcopy(current)
        for path, value in normalized.items():
            _set_path(candidate, path, value)
        _cross_validate(candidate)
        globals()["_runtime"] = candidate
        return candidate


def reset_runtime_config() -> dict[str, Any]:
    """Discard runtime overrides; back to the config.yaml values."""
    global _runtime
    with _lock:
        _runtime = copy.deepcopy(load_config())
        return _runtime


def editable_snapshot() -> dict[str, Any]:
    """Current values of every editable setting (flat dotted paths)."""
    flat = _flatten(get_config())
    return {path: flat[path] for path in EDITABLE if path in flat}


# --------------------------------------------------------------------------
# Named profiles
# --------------------------------------------------------------------------

def _profiles_path() -> Path:
    return Path(os.environ.get("PROFILES_PATH") or DEFAULT_PROFILES_PATH)


def _load_profiles() -> dict[str, dict]:
    p = _profiles_path()
    if p.exists():
        try:
            return json.loads(p.read_text())
        except (json.JSONDecodeError, OSError):
            return {}
    return {}


def list_profiles() -> list[str]:
    return sorted(_load_profiles().keys())


def save_profile(name: str) -> None:
    name = name.strip()
    if not name or len(name) > 40:
        raise ValueError("profile name must be 1-40 characters")
    profiles = _load_profiles()
    profiles[name] = editable_snapshot()
    _profiles_path().write_text(json.dumps(profiles, indent=2))


def apply_profile(name: str) -> dict[str, Any]:
    profiles = _load_profiles()
    if name not in profiles:
        raise KeyError(f"profile '{name}' not found")
    nested: dict[str, Any] = {}
    for path, value in profiles[name].items():
        if path in EDITABLE:  # ignore stale keys from older versions
            _set_path(nested, path, value)
    return update_config(nested)


def delete_profile(name: str) -> None:
    profiles = _load_profiles()
    if name not in profiles:
        raise KeyError(f"profile '{name}' not found")
    del profiles[name]
    _profiles_path().write_text(json.dumps(profiles, indent=2))


# --------------------------------------------------------------------------
# File validation (startup)
# --------------------------------------------------------------------------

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
