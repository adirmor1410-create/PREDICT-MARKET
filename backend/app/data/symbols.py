"""Ticker symbol database for autocomplete (static list, refreshed daily via
scripts/build_symbols.py — never hit a live API per keystroke)."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

SYMBOLS_PATH = Path(__file__).resolve().parents[1] / "static_data" / "symbols.json"


@lru_cache(maxsize=1)
def load_symbols() -> list[dict]:
    with open(SYMBOLS_PATH) as f:
        return json.load(f)


def search_symbols(query: str, limit: int = 10) -> list[dict]:
    """Rank: exact symbol > symbol prefix > name prefix > substring."""
    q = query.strip().upper()
    if not q:
        return []
    exact, sym_prefix, name_prefix, substring = [], [], [], []
    for s in load_symbols():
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
