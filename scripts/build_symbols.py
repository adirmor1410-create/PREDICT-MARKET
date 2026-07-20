#!/usr/bin/env python3
"""Build backend/app/static_data/symbols.json from public exchange listings.

Each entry: symbol, name, exchange, sector, market_cap, indexes (membership).
Run daily (cron) to refresh the autocomplete/scanner database:
    python scripts/build_symbols.py
"""
import csv
import io
import json
import sys
import urllib.request
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "backend" / "app" / "static_data" / "symbols.json"

SOURCES = {
    "NASDAQ": "https://raw.githubusercontent.com/rreichel3/US-Stock-Symbols/main/nasdaq/nasdaq_full_tickers.json",
    "NYSE": "https://raw.githubusercontent.com/rreichel3/US-Stock-Symbols/main/nyse/nyse_full_tickers.json",
    "AMEX": "https://raw.githubusercontent.com/rreichel3/US-Stock-Symbols/main/amex/amex_full_tickers.json",
}
SP500_URL = "https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv"

# Always include the market-context references and common ETFs.
EXTRAS = [
    {"symbol": "SPY", "name": "SPDR S&P 500 ETF Trust", "exchange": "AMEX"},
    {"symbol": "QQQ", "name": "Invesco QQQ Trust", "exchange": "NASDAQ"},
    {"symbol": "^VIX", "name": "CBOE Volatility Index", "exchange": "INDEX"},
    {"symbol": "^GSPC", "name": "S&P 500 Index", "exchange": "INDEX"},
    {"symbol": "IWM", "name": "iShares Russell 2000 ETF", "exchange": "AMEX"},
    {"symbol": "DIA", "name": "SPDR Dow Jones Industrial Average ETF", "exchange": "AMEX"},
]


def fetch(url: str) -> bytes:
    with urllib.request.urlopen(url, timeout=30) as r:
        return r.read()


def parse_market_cap(raw) -> float:
    try:
        v = float(str(raw).replace("$", "").replace(",", ""))
        return v if v > 0 else 0.0
    except (TypeError, ValueError):
        return 0.0


def main() -> int:
    seen: dict[str, dict] = {}
    for exchange, url in SOURCES.items():
        try:
            rows = json.loads(fetch(url).decode())
        except Exception as e:  # keep going if one exchange source is down
            print(f"warning: could not fetch {exchange}: {e}", file=sys.stderr)
            continue
        for row in rows:
            sym = row.get("symbol", "").strip().upper()
            name = (row.get("name") or "").strip()
            if not sym or "^" in sym or "/" in sym:
                continue  # skip warrants/units with odd suffixes
            seen.setdefault(sym, {
                "symbol": sym,
                "name": name,
                "exchange": exchange,
                "sector": (row.get("sector") or "").strip() or None,
                "market_cap": parse_market_cap(row.get("marketCap")),
                "indexes": [],
            })

    # S&P 500 membership (authoritative constituents list).
    try:
        reader = csv.DictReader(io.StringIO(fetch(SP500_URL).decode()))
        for row in reader:
            sym = row["Symbol"].strip().upper().replace(".", "-")  # BRK.B -> BRK-B
            if sym in seen:
                seen[sym]["indexes"].append("sp500")
            elif row["Symbol"].strip().upper() in seen:
                seen[row["Symbol"].strip().upper()]["indexes"].append("sp500")
    except Exception as e:
        print(f"warning: could not fetch S&P 500 constituents: {e}", file=sys.stderr)

    # Nasdaq Top 100 by market cap (approximates the Nasdaq-100 index).
    nasdaq = [s for s in seen.values() if s["exchange"] == "NASDAQ" and s["market_cap"] > 0]
    for s in sorted(nasdaq, key=lambda s: -s["market_cap"])[:100]:
        s["indexes"].append("nasdaq100")

    for extra in EXTRAS:
        entry = seen.setdefault(extra["symbol"], {})
        entry.update(extra)
        entry.setdefault("sector", None)
        entry.setdefault("market_cap", 0.0)
        entry.setdefault("indexes", [])

    symbols = sorted(seen.values(), key=lambda s: s["symbol"])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(symbols, separators=(",", ":")))
    n_sp = sum(1 for s in symbols if "sp500" in s["indexes"])
    n_ndx = sum(1 for s in symbols if "nasdaq100" in s["indexes"])
    print(f"wrote {len(symbols)} symbols ({n_sp} S&P 500, {n_ndx} Nasdaq-100) -> {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
