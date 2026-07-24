# PREDICT-MARKET — Darvas Box Scanner

Type a ticker, pick it from the autocomplete, and get back a **confidence score
(0–100)**, a **recommendation** (Strong Buy / Buy / Stay / Sell), a
**plain-English explanation**, and **risk parameters** (entry, ATR-based stop,
target, position size) — computed by a deterministic Darvas-box decision engine.

> ⚠ This tool produces trade signals from technical rules, not guaranteed
> predictions and not financial advice. Technical signals can and do fail.

## Features

- **Live price chart** — the price chart polls a live tick every 5s and animates
  the still-forming bar on the right edge in real time (like TradingView's live
  candle), plus a pulsing **LIVE $price** badge (green on an uptick, red on a
  downtick) and a dotted live-price line. Historical bars stay exactly as
  Darvas requires (closed-candle only, for correct signals) — only the current,
  still-open bar ticks live. `GET /api/live/{ticker}` backs it; new provider
  fetches are cached for `data.live_price_ttl_seconds` (5s default) so an open
  chart tab is cheap regardless of how many users have it open.
- **Telegram breakout/breakdown alerts (multi-user, self-registering)** — the
  server messages **every registered user** on **every new breakout (BUY) and
  breakdown (SELL)**, telling them exactly what to do, in a clean signal format
  with a one-tap **Open Chart on TradingView** button and a per-factor score
  breakdown:
  ```
  🚨 SIGNAL

  🪙 Asset: BTCUSDT
  📈 Action: BUY
  💰 Current Price: $118,250

  🎯 Entry: $118,200 - $118,350
  ✅ Take Profit: $119,500
  🛑 Stop Loss: $117,600

  📊 Confidence: 87%
  ⏱ Timeframe: 1D

  🧩 Score Breakdown:
  • Trend: +26
  • Breakout: +20
  • Volume: +18

  📝 Reason:
  • Closed above the 20-day Darvas box top
  • RVOL 1.8× — volume confirms
  • Uptrend intact: price > EMA50 > EMA200

  🕒 22/07/2026 19:35 UTC
  ```
  **Users register themselves** — no manual chat id. Set one env var and a watch
  list, then anyone sends **`/start`** to the bot:
  ```bash
  export TELEGRAM_BOT_TOKEN=123456:ABC...   # from @BotFather (that's all you need)
  # TELEGRAM_CHAT_ID is still honoured as a legacy single-recipient fallback
  ```
  ```yaml
  # config.yaml
  signals:
    watch: [BTC-USD, ETH-USD, AAPL]         # server-side symbols to auto-alert on
    poll_seconds: 300
    alert_on: [breakout, breakdown]         # which events to alert on
  ```
  A long-polling bot (no public URL / webhook needed) handles registration and
  **per-user preferences** — each user controls their own alerts:
  ```
  /start                  register & start receiving alerts
  /stop                   unsubscribe
  /symbols BTC-USD ETH    only these symbols (or "all")
  /minconfidence 70       only alerts at/above this confidence
  /alerts buy|sell|both   which directions to receive
  /timeframes 1D 4H       which timeframes to receive
  /status                 show your settings   ·   /help
  ```
  Users are stored in SQLite (activate/deactivate, multiple recipients); each
  broadcast is filtered by the recipient's preferences. The watcher de-duplicates
  by the breakout candle (symbol + BUY/SELL + timeframe + candle date) so each
  event alerts once. Endpoints: `POST /api/notify/test`, `POST
  /api/notify/signal/{ticker}` (also wired to a **📤 Send to Telegram** button on
  the trade plan), `GET /api/notify/status`, `GET /api/notify/users`.
- **Signal quality breakdown** — every signal shows *why* it scored what it did as
  signed per-factor points (Trend +26, Volume +18, Breakout +20, Market Context +3,
  Earnings Risk −15), in the API (`math.quality_breakdown`) and the Telegram message.
- **Signal update notifications** — instead of a duplicate alert on the same
  breakout candle, the server sends a concise **🔄 SIGNAL UPDATE** only when the
  signal changes materially (confidence moved, volume confirmation improved, or the
  target / stop shifted). Configurable under `signals.updates`.
- **Signal lifecycle tracking** — every signal is tracked
  `DETECTED → CONFIRMED → SENT → ACTIVE → (TP Hit | SL Hit | Expired)` and resolved
  against live prices. `GET /api/lifecycle/{active,recent,stats}`.
- **Paper-trading simulator** — a virtual account auto-opens a position on every
  delivered signal (sized to risk `paper_trading.risk_pct` of the balance), closes
  it on TP/SL, and compounds the balance so you can evaluate the strategy with no
  real money. `GET /api/paper/{summary,positions}`, `POST /api/paper/reset`.
- **Trade journal** — record what you actually did after a signal (entered /
  ignored / watching, plus notes) and compare your decisions to how the signals
  resolved (did the ones you skipped go on to hit target?). `GET`/`POST
  /api/journal`, `GET /api/journal/compare`.
- **Backtesting API** — walk-forward replay with full strategy metrics (win rate,
  profit factor, max drawdown, avg win/loss, expectancy, total trades) at
  `GET /api/backtest/{ticker}`, sharing one engine with the CLI so both agree.
- **Centralized price scheduler** — a single background loop refreshes live prices
  for all watched/requested symbols into one shared cache (Scheduler → Provider →
  Cache → Users), so N open charts cost one provider call per symbol per interval.
  `GET /api/scheduler/status`.
- **Live vs closed price** — signals are computed on the last **closed** daily
  candle (intrabar prices create false breakouts), so the scanner price lags the
  live tick and differs from TradingView (which uses an exchange feed). The header
  now shows **both** "Closed" and "Live" so the difference is explicit.
- **Actionable trade plan** — for every setup the tool tells you:
  - **Order type** — *market* if the breakout is already confirmed (enter now), or
    *limit* if price is still inside the box (a pending buy-stop just above the box
    top, with the exact trigger price); *none* on a breakdown.
  - **Take-Profit (TP) and Stop-Loss (SL)** levels — where to place them (with the
    distance in %), drawn on the chart as labelled lines. The stop sits below the
    box floor (Darvas), but risk is **capped at `max_risk_atr` ATRs from entry** so
    a tall/volatile box (common in crypto) can't produce an absurdly wide stop and
    target — the card shows which basis was used.
  - **Profit : Loss ratio** (e.g. `1 : 2.0`) and the actual **dollar profit vs
    dollar loss** for your sized position, shown as side-by-side bars.
  - **Leverage** — whether it's typically available for the asset (≈2x for
    marginable stocks, up to ~20x for crypto) and its effect. Sizing is always
    unleveraged (1x); this is informational, not advice.
- **Stocks & crypto** — search and analyze both. Crypto uses Yahoo `BTC-USD`-style
  symbols (40 top coins built in), an "All / Stocks / Crypto" search filter, a
  "Crypto" scan universe, and **fractional position sizing** (a $10k account can
  buy 0.1 BTC — whole-unit sizing would return zero). Prices display with adaptive
  precision so sub-cent coins (SHIB, PEPE) don't collapse to "$0.00". The earnings
  guard is automatically inert for crypto (no earnings).
- **Price chart with box overlays** — candlestick chart (daily / 4H) with Darvas
  boxes drawn as shaded rectangles, breakout (▲) / breakdown (▼) markers, and
  dashed entry / stop / target lines.
- **Bulk scanner** — scan the S&P 500, the largest 100 Nasdaq stocks, top crypto,
  or a custom list; filter by sector, market-cap bucket, recommendation and
  minimum score; results sorted by confidence with live progress.
- **Watchlist** — save tickers client-side (localStorage), one-click batch
  refresh of live scores.
- **Analysis history** — every analysis is logged to SQLite; score-over-time
  sparkline per ticker and CSV export (`/api/history/{ticker}[/csv]`).
- **Live config editor** — every engine parameter editable from the Settings
  tab with validation and hot reload (no restart); save/apply named profiles
  ("Aggressive" / "Conservative"); reset to defaults.
- **Earnings guard** — if earnings are within `earnings.warning_days` trading
  days, the confidence score is penalized and a red banner explains why.
- **Data freshness + manual refresh** — per-timeframe cache age shown in the
  UI; the ↻ refresh button (or `?refresh=true`) bypasses the TTL cache;
  `GET /api/cache/status/{ticker}` for introspection.
- **Infrastructure** — per-IP rate limiting (`server.rate_limit_per_minute`),
  a fetch semaphore so bulk scans can't hammer the data provider, and optional
  API-key auth: start the server with `API_KEY=...` set and every `/api/*`
  request must carry the `X-API-Key` header (enter it in Settings).
- **Mobile responsive** — stacked layout and touch-friendly controls on phones.

## Quick start

```bash
# 1. Backend deps
pip install -r requirements.txt

# 2. Frontend build (one-time, and after frontend changes)
cd frontend && npm install && npm run build && cd ..

# 3. Run (serves API + UI on http://localhost:8000)
./run.sh
```

Live market data comes from Yahoo Finance via `yfinance` (free, no API key).
To demo fully offline with deterministic synthetic data:

```bash
DATA_PROVIDER=synthetic ./run.sh
```

### Windows (cmd.exe)

The `#` lines above are comments — don't paste them. On Windows use the batch
launcher instead of `./run.sh`:

```bat
pip install -r requirements.txt
cd frontend && npm install && npm run build && cd ..
run.bat
```

For offline demo data on Windows:

```bat
set DATA_PROVIDER=synthetic
run.bat
```

For frontend development with hot reload, run the backend (`./run.sh`) and, in
another terminal, `cd frontend && npm run dev` (Vite proxies `/api` to :8000).

## Architecture

```
Frontend (React) ──▶ Ticker Search API (autocomplete, static symbol DB)
                 ──▶ Decision Engine ──▶ score + recommendation + explanation + risk
                          │
                     Market Data Layer (weekly / daily / 4H OHLCV, TTL + SQLite cache)
                          │
                     Config Layer (config.yaml — every threshold & weight)
```

### Decision engine (backend/app/engine/)

| Step | Module | What it does |
|---|---|---|
| 1 | `boxes.py` | Darvas box construction per timeframe; nested boxes flagged as multilayered accumulation zones |
| 2 | `boxes.py` | Breakout confirmation on **closed candles only** — wicks never count |
| 3 | `trend.py` | Daily trend filter: `price > EMA50 > EMA200`, optional ADX chop filter |
| 4 | `scoring.py` | Multi-timeframe alignment: weekly macro + daily structure + 4H tactical breakout |
| 5 | `indicators.py` | RVOL = volume ÷ 20-bar average (previous bars only) |
| 6 | `context.py` | SPY/QQQ trend + VIX regime → bounded confidence adjustment |
| 7 | `scoring.py` | Sub-scores (0–100) × `confidence_score_weights` → final score |
| 8 | `risk.py` | Stop = box floor − ATR×mult; target in R-multiples; position sizing |
| 9 | `explain.py` | Template-based explanation from computed values (auditable, never influences the score) |

The engine is fully deterministic: same candles in, same score out.

### API

- `GET /api/search?q=BTC&asset_type=crypto&sector=Technology&index=sp500&cap=large`
  — autocomplete with filters over a 6,700+ symbol static database (stocks + crypto)
- `GET /api/analyze/{ticker}?equity=25000&risk_pct=1&refresh=true` — full analysis
  (crypto tickers like `BTC-USD` get fractional position sizing automatically)
- `POST /api/scan` — bulk scan `{tickers, recommendations?, min_score?}` (batched)
- `GET /api/candles/{ticker}?timeframe=daily|4h|weekly` — OHLCV + boxes for the chart
- `GET /api/lists` / `GET /api/lists/{sp500|nasdaq100|crypto}` — pre-built scan universes
- `GET /api/sectors` — sector list for filters
- `GET /api/cache/status/{ticker}` — cache age per timeframe
- `GET /api/history/{ticker}` / `GET /api/history/{ticker}/csv` — analysis log
- `GET /api/backtest/{ticker}` — walk-forward backtest metrics
- `GET /api/lifecycle/{active|recent|stats}` — signal lifecycle
- `GET /api/paper/{summary|positions}` / `POST /api/paper/reset` — paper trading
- `GET`/`POST /api/journal`, `GET /api/journal/compare` — trade journal
- `GET /api/notify/{status|users}`, `POST /api/notify/test`,
  `POST /api/notify/signal/{ticker}` — Telegram alerts
- `GET /api/scheduler/status` — centralized price scheduler
- `GET/PUT /api/config`, `POST /api/config/reset`,
  `POST /api/config/profiles/{name}[/apply]`, `DELETE /api/config/profiles/{name}`
- `GET /api/health`

### Configuration (`config.yaml`)

Every threshold and weight lives in `config.yaml` — box periods, EMA lengths,
RVOL threshold, ATR multiplier, R-multiples, score weights, VIX bands, cache
TTLs. No constants are hardcoded in the engine, so retuning never needs a code
change.

### Data layer (backend/app/data/)

- `yfinance_provider.py` — weekly/daily from Yahoo; 4H resampled from 1-hour
  bars; the in-progress candle is always dropped so the engine only sees closed
  candles. Swap in a paid provider (Polygon, Twelve Data…) by implementing
  `MarketDataProvider.fetch` and registering it in `data/__init__.py`.
- `provider.py` — TTL cache (in-memory + SQLite): 4H refreshes every ~5 min,
  daily/weekly hold longer; SPY/QQQ/VIX context is cached once and reused
  across all ticker requests. Stale data is served if the provider is down.
- `synthetic_provider.py` — deterministic offline data for demos and tests.

Refresh the autocomplete symbol database (e.g., daily via cron):

```bash
python scripts/build_symbols.py
```

## Backtesting

Replay history through the engine walk-forward (no lookahead) and check
whether Buy/Strong Buy signals actually resolved to target before stop:

```bash
python backtest/backtest.py AAPL --step 2 --horizon 40
```

Use the per-recommendation win rates to retune `confidence_score_weights`
before trusting live signals.

## Tests

```bash
python -m pytest backend/tests
```

182 tests cover the indicator math (EMA/RSI/MACD/ATR/ADX/RVOL against known
values), box lifecycle rules (wick-pierce rejection, breakout/breakdown,
nesting, staleness), risk math, recommendation gating, the API end-to-end,
bulk scanning, chart data, cache status, history logging, live config editing
(including atomicity), the earnings guard, rate limiting, API-key auth, crypto
support (asset-type filters, fractional sizing, adaptive price precision), the
trade plan (market/limit order selection, TP/SL levels, profit:loss ratio,
dollar profit vs loss, leverage identification), the live-tick simulator
(never freezes, never saturates), the directional signal builder (breakout→BUY /
breakdown→SELL with correct level ordering, confidence, reasons and the signed
quality breakdown), the Telegram notifier (message template, TradingView URL,
the send path with HTTP mocked, and the watcher's dedupe + pref-filtered
broadcast), the multi-user registry + bot commands, per-user preference
matching, the backtesting engine (win rate / profit factor / max drawdown /
avg win-loss), the centralized price scheduler (shared cache, on-demand
subscription), the signal lifecycle (TP/SL/expiry resolution), the paper-trading
simulator (risk sizing, P/L, balance) and the trade journal + system comparison,
and the signal-update detector (significant-change gating + update dispatch).

## Roadmap items intentionally deferred

Web-push browser alerts, paid data providers (Polygon / Twelve Data), a
front-end UI for the new backtest / paper-trading / journal endpoints, and a
full authentication / subscription / payment layer need external infrastructure
or API keys to build and verify properly — they slot cleanly into the existing
provider interface and tab layout when you're ready for them. The backend is
kept optimized as a personal / small-group trading assistant (SQLite, no Redis /
Postgres / websocket infrastructure required).
