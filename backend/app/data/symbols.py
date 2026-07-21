"""Ticker symbol database for autocomplete, filters and pre-built scan lists
(static list, refreshed daily via scripts/build_symbols.py — never hit a live
API per keystroke)."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

SYMBOLS_PATH = Path(__file__).resolve().parents[1] / "static_data" / "symbols.json"

LARGE_CAP = 10e9
MID_CAP = 2e9

PREBUILT_LISTS = {
    "sp500": "S&P 500",
    "nasdaq100": "Nasdaq 100 (largest 100 Nasdaq stocks by market cap)",
    "crypto": "Crypto (top cryptocurrencies)",
}


@lru_cache(maxsize=1)
def load_symbols() -> list[dict]:
    with open(SYMBOLS_PATH) as f:
        return json.load(f)


def cap_bucket(market_cap: float | None) -> str | None:
    if not market_cap or market_cap <= 0:
        return None
    if market_cap >= LARGE_CAP:
        return "large"
    if market_cap >= MID_CAP:
        return "mid"
    return "small"


def _matches_filters(
    s: dict,
    sector: str | None,
    index: str | None,
    cap: str | None,
    asset_type: str | None = None,
) -> bool:
    if asset_type and (s.get("asset_type") or "stock") != asset_type:
        return False
    if sector and (s.get("sector") or "").lower() != sector.lower():
        return False
    if index and index not in (s.get("indexes") or []):
        return False
    # Market-cap buckets only apply to stocks; crypto market_cap is a rank proxy.
    if cap and (s.get("asset_type") or "stock") == "stock" and cap_bucket(s.get("market_cap")) != cap:
        return False
    return True


def search_symbols(
    query: str,
    limit: int = 10,
    sector: str | None = None,
    index: str | None = None,
    cap: str | None = None,
    asset_type: str | None = None,
) -> list[dict]:
    """Rank: exact symbol > symbol prefix > name prefix > substring."""
    q = query.strip().upper()
    if not q:
        return []
    exact, sym_prefix, name_prefix, substring = [], [], [], []
    for s in load_symbols():
        if not _matches_filters(s, sector, index, cap, asset_type):
            continue
        sym = s["symbol"]
        name_u = s["name"].upper()
        if sym == q:
            exact.append(s)
        elif sym.startswith(q):
            sym_prefix.append(s)
        elif name_u.startswith(q):
            name_prefix.append(s)
        elif q in sym or q in name_u:
            substring.append(s)
    ranked = exact + sorted(sym_prefix, key=lambda s: s["symbol"]) + name_prefix + substring
    return ranked[:limit]


def is_known_symbol(symbol: str) -> bool:
    q = symbol.strip().upper()
    return any(s["symbol"] == q for s in load_symbols())


def asset_type_of(symbol: str) -> str:
    """'crypto' | 'stock'. Known symbols use the DB tag; unknown symbols fall
    back to the Yahoo '-USD' crypto naming convention."""
    q = symbol.strip().upper()
    for s in load_symbols():
        if s["symbol"] == q:
            return s.get("asset_type") or "stock"
    return "crypto" if q.endswith("-USD") else "stock"


def is_crypto(symbol: str) -> bool:
    return asset_type_of(symbol) == "crypto"


def list_sectors() -> list[str]:
    return sorted({s["sector"] for s in load_symbols() if s.get("sector")})


def get_list_symbols(
    name: str, sector: str | None = None, cap: str | None = None
) -> list[str]:
    """Symbols of a pre-built index list, optionally filtered, sorted by
    descending market cap (scan the big names first)."""
    if name not in PREBUILT_LISTS:
        raise KeyError(f"unknown list '{name}'")
    members = [
        s for s in load_symbols()
        if name in (s.get("indexes") or []) and _matches_filters(s, sector, None, cap)
    ]
    members.sort(key=lambda s: -(s.get("market_cap") or 0))
    return [s["symbol"] for s in members]


def describe_lists() -> list[dict]:
    counts: dict[str, int] = {k: 0 for k in PREBUILT_LISTS}
    for s in load_symbols():
        for idx in s.get("indexes") or []:
            if idx in counts:
                counts[idx] += 1
    return [
        {"name": k, "label": label, "count": counts[k]}
        for k, label in PREBUILT_LISTS.items()
    ]
