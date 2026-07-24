"""FastAPI app: ticker search, analysis, bulk scan, charts, history, live
config editing, cache introspection — plus rate limiting and optional API-key
auth. Serves the built React frontend."""
from __future__ import annotations

import os
import time
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from pathlib import Path
from threading import Lock

from fastapi import Body, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import config as config_layer
from .config import get_config, load_config
from .data import DataUnavailableError, make_provider
from .data.symbols import (
    asset_type_of,
    describe_lists,
    get_list_symbols,
    list_sectors,
    search_symbols,
)
from .backtest import run_backtest
from .engine.analyzer import analyze_ticker
from .engine.boxes import detect_boxes
from .journal import TradeJournal
from .lifecycle import SignalLifecycle
from .paper import PaperTrader
from .scheduler import PriceScheduler
from .engine.util import price_decimals, round_price
from .history import HistoryStore
from .notify import (
    SignalWatcher,
    TelegramBot,
    TelegramError,
    TelegramNotifier,
    UserStore,
)
from .notify.signals import SentStore

@asynccontextmanager
async def lifespan(app: FastAPI):
    _start_price_scheduler()  # single loop refreshing live prices into one cache
    _start_telegram_bot()     # user registration (long-polling), if a token is set
    _start_signal_watcher()   # defined below; module is fully loaded by startup
    yield
    if _watcher:
        _watcher.stop()
    if _bot:
        _bot.stop()
    if _scheduler:
        _scheduler.stop()


app = FastAPI(title="Darvas Box Scanner", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # dev convenience; tighten for production deployments
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["*"],
)

_cfg_file = load_config()
_provider = make_provider(_cfg_file)
_history = HistoryStore(os.environ.get("HISTORY_DB") or "history.sqlite")
_notifier = TelegramNotifier()
_users = UserStore(os.environ.get("USERS_DB") or "users.sqlite")
_watcher: SignalWatcher | None = None
_bot: TelegramBot | None = None

_paper_cfg = _cfg_file.get("paper_trading", {})
_lifecycle = SignalLifecycle(os.environ.get("LIFECYCLE_DB") or "lifecycle.sqlite")
_paper = PaperTrader(
    os.environ.get("PAPER_DB") or "paper.sqlite",
    starting_balance=float(_paper_cfg.get("starting_balance", 10_000)),
    risk_pct=float(_paper_cfg.get("risk_pct", 1.0)),
)
_journal = TradeJournal(os.environ.get("JOURNAL_DB") or "journal.sqlite")


def _resolve_on_prices(snapshot: dict) -> None:
    """Scheduler hook: advance lifecycle + paper positions against fresh prices."""
    for sym, entry in snapshot.items():
        price = entry.get("price")
        if price is None:
            continue
        _lifecycle.update_from_price(sym, price)
        _paper.update_from_price(sym, price)


_scheduler = PriceScheduler(
    _provider,
    interval=float(_cfg_file.get("data", {}).get("live_price_ttl_seconds", 5)),
    initial_symbols=[s.upper() for s in _cfg_file.get("signals", {}).get("watch", [])],
    on_refresh=_resolve_on_prices,
)

# --------------------------------------------------------------------------
# Middleware: optional API-key auth + per-IP rate limiting
# --------------------------------------------------------------------------

_rate_buckets: dict[str, deque] = {}
_rate_lock = Lock()

_API_KEY = os.environ.get("API_KEY")  # unset => auth disabled (local use)


@app.middleware("http")
async def guard(request: Request, call_next):
    path = request.url.path
    if path.startswith("/api") and path != "/api/health":
        # --- Auth (only when API_KEY env var is set) ---
        if _API_KEY and request.headers.get("X-API-Key") != _API_KEY:
            return JSONResponse({"detail": "invalid or missing X-API-Key"}, status_code=401)
        # --- Rate limit (sliding 60s window per client IP) ---
        limit = int(get_config().get("server", {}).get("rate_limit_per_minute", 240))
        if limit > 0:
            ip = request.client.host if request.client else "unknown"
            now = time.time()
            with _rate_lock:
                bucket = _rate_buckets.setdefault(ip, deque())
                while bucket and now - bucket[0] > 60.0:
                    bucket.popleft()
                if len(bucket) >= limit:
                    return JSONResponse(
                        {"detail": "rate limit exceeded, slow down"}, status_code=429
                    )
                bucket.append(now)
    return await call_next(request)


# --------------------------------------------------------------------------
# Health, search, lists
# --------------------------------------------------------------------------

@app.get("/api/health")
def health():
    return {"status": "ok", "provider": type(_provider.inner).__name__}


@app.get("/api/search")
def search(
    q: str = Query(..., min_length=1, max_length=64),
    limit: int = Query(10, ge=1, le=25),
    sector: str | None = Query(None, max_length=40),
    index: str | None = Query(None, max_length=20),
    cap: str | None = Query(None, pattern="^(large|mid|small)$"),
    asset_type: str | None = Query(None, pattern="^(stock|crypto)$"),
):
    """Search-as-you-type autocomplete with optional sector/index/cap/type filters."""
    return {"query": q, "results": search_symbols(q, limit, sector, index, cap, asset_type)}


@app.get("/api/sectors")
def sectors():
    return {"sectors": list_sectors()}


@app.get("/api/lists")
def lists():
    return {"lists": describe_lists()}


@app.get("/api/lists/{name}")
def list_members(
    name: str,
    sector: str | None = Query(None, max_length=40),
    cap: str | None = Query(None, pattern="^(large|mid|small)$"),
):
    try:
        return {"name": name, "symbols": get_list_symbols(name, sector, cap)}
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))


# --------------------------------------------------------------------------
# Analysis
# --------------------------------------------------------------------------

@app.get("/api/analyze/{ticker}")
def analyze(
    ticker: str,
    equity: float | None = Query(None, gt=0, description="account equity for position sizing"),
    risk_pct: float | None = Query(None, gt=0, le=100, description="percent of equity risked"),
    refresh: bool = Query(False, description="bypass the TTL cache and fetch live data"),
):
    """Run the full decision engine for one ticker."""
    try:
        result = analyze_ticker(
            ticker, _provider, get_config(),
            account_equity=equity, risk_pct=risk_pct, refresh=refresh,
            asset_type=asset_type_of(ticker),
        )
    except DataUnavailableError as e:
        raise HTTPException(status_code=502, detail=f"Market data unavailable: {e}")
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    _history.record(result, source="analyze")
    return result


class ScanRequest(BaseModel):
    tickers: list[str] = Field(..., min_length=1)
    recommendations: list[str] | None = None   # e.g. ["Strong Buy", "Buy"]
    min_score: float = Field(0, ge=0, le=100)
    equity: float | None = Field(None, gt=0)
    risk_pct: float | None = Field(None, gt=0, le=100)


@app.post("/api/scan")
def scan(req: ScanRequest):
    """Bulk-scan a batch of tickers; returns compact results sorted by score.

    The batch size is capped (server.scan_batch_max) — the frontend chunks
    larger lists and shows progress per chunk.
    """
    cfg = get_config()
    batch_max = int(cfg.get("server", {}).get("scan_batch_max", 30))
    workers = int(cfg.get("server", {}).get("scan_workers", 4))
    tickers = [t.strip().upper() for t in req.tickers if t.strip()][:batch_max]
    if not tickers:
        raise HTTPException(status_code=422, detail="no valid tickers in request")

    def one(sym: str) -> dict:
        try:
            r = analyze_ticker(sym, _provider, cfg,
                               account_equity=req.equity, risk_pct=req.risk_pct,
                               asset_type=asset_type_of(sym))
            _history.record(r, source="scan")
            return {
                "ticker": sym,
                "score": r["confidence_score"],
                "recommendation": r["recommendation"],
                "price": r["math"]["trend"]["price"],
                "breakout": r["math"]["breakout"]["daily"]["status"],
                "rvol": r["math"]["rvol"],
                "order_type": r["risk"]["order_type"],
                "reward_risk": r["risk"]["reward_risk"],
                "earnings_warning": r["earnings"]["warning"],
                "as_of": r["as_of"],
            }
        except Exception as e:
            return {"ticker": sym, "error": str(e)[:200]}

    with ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
        results = list(pool.map(one, tickers))

    ok = [r for r in results if "error" not in r]
    errors = [r for r in results if "error" in r]
    if req.recommendations:
        ok = [r for r in ok if r["recommendation"] in req.recommendations]
    ok = [r for r in ok if r["score"] >= req.min_score]
    ok.sort(key=lambda r: -r["score"])
    return {"results": ok, "errors": errors, "scanned": len(tickers)}


@app.get("/api/candles/{ticker}")
def candles(
    ticker: str,
    timeframe: str = Query("daily", pattern="^(daily|4h|weekly)$"),
    limit: int = Query(250, ge=50, le=1000),
):
    """OHLCV candles + Darvas boxes for the price chart."""
    cfg = get_config()
    try:
        df = _provider.fetch(ticker.upper(), timeframe)
    except DataUnavailableError as e:
        raise HTTPException(status_code=502, detail=f"Market data unavailable: {e}")
    df = df.tail(limit)
    scan_res = detect_boxes(
        df, int(cfg["box_candle_periods"]), int(cfg["box_confirm_candles"]),
        int(cfg.get("box_max_history", 12)),
    )
    candles_out = [
        {
            "time": int(ts.timestamp()),
            "open": round_price(float(row["open"])),
            "high": round_price(float(row["high"])),
            "low": round_price(float(row["low"])),
            "close": round_price(float(row["close"])),
            "volume": float(row["volume"]),
        }
        for ts, row in df.iterrows()
    ]
    boxes_out = [
        {
            "top": round_price(b.top),
            "bottom": round_price(b.bottom),
            "start_time": int(df.index[b.top_index].timestamp()),
            "end_time": int(df.index[b.end_index].timestamp()) if b.end_index is not None else None,
            "outcome": b.outcome,
            "nested": b.nested_in_previous,
        }
        for b in scan_res.boxes
    ]
    last_close = candles_out[-1]["close"] if candles_out else 1.0
    return {"ticker": ticker.upper(), "timeframe": timeframe,
            "price_decimals": price_decimals(last_close),
            "candles": candles_out, "boxes": boxes_out}


@app.get("/api/live/{ticker}")
def live(ticker: str):
    """Live-price poll for the chart's real-time tick. Served from the central
    price scheduler's shared cache — one provider call per symbol per interval no
    matter how many charts are open — and the symbol is subscribed for refresh."""
    if not _scheduler.has_live:
        raise HTTPException(status_code=501, detail="provider has no live price")
    entry = _scheduler.get_price(ticker.upper())
    if entry is None:
        raise HTTPException(status_code=502, detail=f"Live price unavailable for {ticker}")
    return {"ticker": ticker.upper(), "price": round_price(entry["price"]),
            "ts": entry["ts"]}


@app.get("/api/scheduler/status")
def scheduler_status():
    """Introspection for the centralized price scheduler."""
    return _scheduler.status()


# --------------------------------------------------------------------------
# Cache introspection & history
# --------------------------------------------------------------------------

@app.get("/api/cache/status/{ticker}")
def cache_status(ticker: str):
    if not hasattr(_provider, "status"):
        raise HTTPException(status_code=501, detail="provider has no cache")
    return {"ticker": ticker.upper(), "timeframes": _provider.status(ticker)}


@app.get("/api/history/{ticker}")
def history(ticker: str, limit: int = Query(30, ge=1, le=500)):
    return {"ticker": ticker.upper(), "entries": _history.list(ticker, limit)}


@app.get("/api/history/{ticker}/csv")
def history_csv(ticker: str):
    return PlainTextResponse(
        _history.csv(ticker),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{ticker.upper()}_history.csv"'},
    )


# --------------------------------------------------------------------------
# Backtesting (spec #6)
# --------------------------------------------------------------------------

@app.get("/api/backtest/{ticker}")
def backtest(
    ticker: str,
    step: int = Query(3, ge=1, le=20, description="evaluate every Nth bar"),
    horizon: int = Query(40, ge=5, le=120, description="bars to resolve each trade"),
    warmup: int = Query(250, ge=60, le=1000, description="history before first eval"),
    trades: int = Query(50, ge=0, le=500, description="max trades to return"),
):
    """Walk-forward backtest: win rate, profit factor, max drawdown, avg win/loss."""
    try:
        result = run_backtest(ticker, _provider, get_config(),
                              step=step, horizon=horizon, warmup=warmup)
    except (DataUnavailableError, ValueError) as e:
        raise HTTPException(status_code=422, detail=str(e))
    # Trim the trade list in the response (metrics already summarize all of them).
    result["trades"] = result["trades"][-trades:] if trades else []
    return result


# --------------------------------------------------------------------------
# Signal lifecycle (spec #4)
# --------------------------------------------------------------------------

@app.get("/api/lifecycle/active")
def lifecycle_active():
    """Signals currently being tracked toward TP/SL."""
    return {"signals": _lifecycle.active()}


@app.get("/api/lifecycle/recent")
def lifecycle_recent(limit: int = Query(100, ge=1, le=500)):
    return {"signals": _lifecycle.list_recent(limit)}


@app.get("/api/lifecycle/stats")
def lifecycle_stats():
    return _lifecycle.stats()


# --------------------------------------------------------------------------
# Paper trading (spec #7)
# --------------------------------------------------------------------------

@app.get("/api/paper/summary")
def paper_summary():
    """Virtual account: balance, realized P/L, win rate, open/closed counts."""
    return _paper.summary()


@app.get("/api/paper/positions")
def paper_positions(status: str | None = Query(None, pattern="^(open|closed)$"),
                    limit: int = Query(100, ge=1, le=500)):
    return {"positions": _paper.positions(status=status, limit=limit)}


@app.post("/api/paper/reset")
def paper_reset():
    _paper.reset()
    return {"ok": True, **_paper.summary()}


# --------------------------------------------------------------------------
# Trade journal (spec #8)
# --------------------------------------------------------------------------

class JournalEntry(BaseModel):
    decision: str = Field(..., description="entered | ignored | watching")
    signal_key: str | None = None
    symbol: str | None = None
    notes: str = ""


@app.post("/api/journal")
def journal_add(entry: JournalEntry):
    try:
        row = _journal.record(entry.signal_key, entry.symbol, entry.decision, entry.notes)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    return {"ok": True, "entry": row}


@app.get("/api/journal")
def journal_list(limit: int = Query(100, ge=1, le=500)):
    return {"entries": _journal.list(limit)}


@app.get("/api/journal/compare")
def journal_compare():
    """Compare the user's entered/ignored decisions to how signals resolved."""
    return _journal.compare_to_system(_lifecycle)


# --------------------------------------------------------------------------
# Telegram signal alerts
# --------------------------------------------------------------------------

def _analyze_for_alert(sym: str) -> dict:
    return analyze_ticker(sym, _provider, get_config(), asset_type=asset_type_of(sym))


@app.get("/api/notify/status")
def notify_status():
    cfg = get_config().get("signals", {})
    return {
        "configured": _notifier.configured,          # legacy single-chat config
        "bot_configured": _notifier.token_configured,  # enough to register users
        "registered_users": _users.count_active(),
        "bot_running": bool(_bot and _bot._thread and _bot._thread.is_alive()),
        "watch": cfg.get("watch", []),
        "poll_seconds": cfg.get("poll_seconds", 300),
        "alert_on": cfg.get("alert_on", ["breakout", "breakdown"]),
        "running": bool(_watcher and _watcher._thread and _watcher._thread.is_alive()),
    }


@app.get("/api/notify/users")
def notify_users():
    """Registered Telegram users (chat ids masked) and their preferences."""
    def _mask(cid: str) -> str:
        return cid if len(cid) <= 4 else "…" + cid[-4:]
    return {"users": [
        {"chat_id": _mask(u["chat_id"]), "username": u["username"],
         "active": u["active"], "prefs": u["prefs"]}
        for u in _users.all_users()
    ]}


@app.post("/api/notify/test")
def notify_test():
    """Send a sample signal to all registered users (or the legacy chat) to verify."""
    if not _notifier.token_configured:
        raise HTTPException(status_code=400,
                            detail="Set TELEGRAM_BOT_TOKEN first, then /start the bot.")
    sample = {
        "symbol": "BTC-USD", "action": "BUY", "current_price": 118250,
        "entry_low": 118200, "entry_high": 118350,
        "take_profit": 119500, "stop_loss": 117600,
        "confidence": 87, "timeframe": "1D",
        "reasons": [
            "Closed above the 20-day Darvas box top",
            "RVOL 1.8× — volume confirms",
            "Uptrend intact: price > EMA50 > EMA200",
        ],
        "quality": [
            {"factor": "mtf_alignment", "label": "Trend", "points": 26.0},
            {"factor": "rvol", "label": "Volume", "points": 18.0},
            {"factor": "breakout_speed", "label": "Breakout", "points": 20.0},
        ],
    }
    try:
        res = _broadcast_signal(sample, asset_type="crypto")
    except TelegramError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not res.get("ok"):
        raise HTTPException(status_code=502, detail=res.get("error"))
    return res


def _broadcast_signal(sig: dict, asset_type: str | None = None) -> dict:
    """Send a signal to every active registered user (pref-filtered), falling
    back to the legacy single chat id when there are no registered recipients."""
    from .notify.users import wants
    users = [u for u in _users.active_users() if wants(u, sig)]
    if not users:
        if _notifier.chat_id:
            return _notifier.send_signal(sig, asset_type=asset_type)
        raise TelegramError("No registered users yet — send /start to the bot first.")
    delivered, last_error = 0, None
    for u in users:
        r = _notifier.send_signal(sig, asset_type=asset_type, chat_id=u["chat_id"])
        if r.get("ok"):
            delivered += 1
        else:
            last_error = r.get("error")
    return {"ok": delivered > 0, "sent": delivered > 0, "delivered": delivered,
            "recipients": len(users), "error": last_error}


@app.post("/api/notify/signal/{ticker}")
def notify_signal(ticker: str):
    """Analyze one ticker and, if there's a fresh breakout/breakdown, send it."""
    if not _notifier.token_configured:
        raise HTTPException(status_code=400,
                            detail="Set TELEGRAM_BOT_TOKEN first, then /start the bot.")
    try:
        result = analyze_ticker(ticker, _provider, get_config(),
                                asset_type=asset_type_of(ticker))
    except (DataUnavailableError, ValueError) as e:
        raise HTTPException(status_code=422, detail=str(e))
    sig = result.get("signal")
    if not sig:
        return {"ok": False, "sent": False,
                "reason": f"No breakout/breakdown right now ({result['recommendation']})."}
    try:
        res = _broadcast_signal(sig, asset_type=asset_type_of(ticker))
    except TelegramError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not res.get("ok"):
        raise HTTPException(status_code=502, detail=res.get("error"))
    return {"ok": True, "sent": True, "action": sig["action"], "event": sig["event"],
            "delivered": res.get("delivered"), "recipients": res.get("recipients")}


def _start_price_scheduler():
    """Start the single background loop that keeps live prices warm in one cache."""
    _scheduler.start()


def _start_telegram_bot():
    """Launch the long-polling registration bot when a bot token is set. Users
    then connect with /start — no manual chat id needed."""
    global _bot
    if _notifier.token_configured:
        _bot = TelegramBot(token=_notifier.token, store=_users)
        _bot.start()


def _start_signal_watcher():
    """Launch the background signal watcher when a bot token is set and a
    server-side watch list is present. Alerts broadcast to every registered
    user (filtered by their preferences); a legacy TELEGRAM_CHAT_ID still works."""
    global _watcher
    cfg = get_config().get("signals", {})
    watch = cfg.get("watch") or []
    if _notifier.token_configured and watch:
        _watcher = SignalWatcher(
            notifier=_notifier,
            analyze_fn=_analyze_for_alert,
            symbols=[s.upper() for s in watch],
            alert_on=cfg.get("alert_on", ["breakout", "breakdown"]),
            poll_seconds=float(cfg.get("poll_seconds", 300)),
            sent_store=SentStore(os.environ.get("SIGNALS_DB") or "signals.sqlite"),
            user_store=_users,
            on_sent=_on_signal_sent,
            updates=cfg.get("updates", {}),
        )
        _watcher.start()


def _on_signal_sent(sig: dict) -> None:
    """When a signal is delivered: start lifecycle tracking and open a paper trade."""
    _lifecycle.record_and_send(sig)
    if _cfg_file.get("paper_trading", {}).get("auto_trade", True):
        _paper.open_from_signal(sig)


# --------------------------------------------------------------------------
# Live config editor
# --------------------------------------------------------------------------

def _config_view() -> dict:
    view = dict(get_config())
    view.pop("data", None)  # internal plumbing, not part of the math
    return view


@app.get("/api/config")
def config_view():
    """The effective (runtime) engine config, plus which keys are editable."""
    return {
        "config": _config_view(),
        "editable": sorted(config_layer.EDITABLE.keys()),
        "profiles": config_layer.list_profiles(),
    }


@app.put("/api/config")
def config_update(updates: dict = Body(...)):
    """Hot-reload validated parameter changes (no restart needed)."""
    try:
        config_layer.update_config(updates)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    return {"ok": True, "config": _config_view()}


@app.post("/api/config/reset")
def config_reset():
    config_layer.reset_runtime_config()
    return {"ok": True, "config": _config_view()}


@app.post("/api/config/profiles/{name}")
def profile_save(name: str):
    try:
        config_layer.save_profile(name)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    return {"ok": True, "profiles": config_layer.list_profiles()}


@app.post("/api/config/profiles/{name}/apply")
def profile_apply(name: str):
    try:
        config_layer.apply_profile(name)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    return {"ok": True, "config": _config_view()}


@app.delete("/api/config/profiles/{name}")
def profile_delete(name: str):
    try:
        config_layer.delete_profile(name)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    return {"ok": True, "profiles": config_layer.list_profiles()}


# --------------------------------------------------------------------------
# Serve the built frontend (frontend/dist) if present
# --------------------------------------------------------------------------

_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if _dist.is_dir():
    app.mount("/assets", StaticFiles(directory=_dist / "assets"), name="assets")

    @app.get("/", include_in_schema=False)
    def index():
        return FileResponse(_dist / "index.html")
