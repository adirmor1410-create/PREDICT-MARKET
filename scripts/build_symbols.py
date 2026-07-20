#!/usr/bin/env python3
"""Build backend/app/static_data/symbols.json from public exchange listings.

Run daily (cron) to refresh the autocomplete database:
    python scripts/build_symbols.py
"""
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

# Always include the market-context references and common ETFs.
EXTRAS = [
    {"symbol": "SPY", "name": "SPDR S&P 500 ETF Trust", "exchange": "AMEX"},
    {"symbol": "QQQ", "name": "Invesco QQQ Trust", "exchange": "NASDAQ"},
    {"symbol": "^VIX", "name": "CBOE Volatility Index", "exchange": "INDEX"},
    {"symbol": "^GSPC", "name": "S&P 500 Index", "exchange": "INDEX"},
    {"symbol": "IWM", "name": "iShares Russell 2000 ETF", "exchange": "AMEX"},
    {"symbol": "DIA", "name": "SPDR Dow Jones Industrial Average ETF", "exchange": "AMEX"},
]


def fetch(url: str):
    with urllib.request.urlopen(url, timeout=30) as r:
        return json.loads(r.read().decode())


def main() -> int:
    seen = {}
    for exchange, url in SOURCES.items():
        try:
            rows = fetch(url)
        except Exception as e:  # keep going if one exchange source is down
            print(f"warning: could not fetch {exchange}: {e}", file=sys.stderr)
            continue
        for row in rows:
            sym = row.get("symbol", "").strip().upper()
            name = (row.get("name") or "").strip()
            if not sym or "^" in sym or "/" in sym:
                continue  # skip warrants/units with odd suffixes
            seen.setdefault(sym, {"symbol": sym, "name": name, "exchange": exchange})
    for extra in EXTRAS:
        seen[extra["symbol"]] = extra
    symbols = sorted(seen.values(), key=lambda s: s["symbol"])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(symbols, separators=(",", ":")))
    print(f"wrote {len(symbols)} symbols -> {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
