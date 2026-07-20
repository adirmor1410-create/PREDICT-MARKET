"""FastAPI app: ticker search (autocomplete), analysis endpoint, frontend host."""
from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import load_config
from .data import DataUnavailableError, make_provider
from .data.symbols import search_symbols
from .engine.analyzer import analyze_ticker

app = FastAPI(title="Darvas Box Scanner", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # dev convenience; tighten for production deployments
    allow_methods=["GET"],
    allow_headers=["*"],
)

_cfg = load_config()
_provider = make_provider(_cfg)


@app.get("/api/health")
def health():
    return {"status": "ok", "provider": type(_provider.inner).__name__}


@app.get("/api/search")
def search(q: str = Query(..., min_length=1, max_length=32), limit: int = Query(10, ge=1, le=25)):
    """Search-as-you-type autocomplete over the static symbol database."""
    return {"query": q, "results": search_symbols(q, limit)}


@app.get("/api/analyze/{ticker}")
def analyze(
    ticker: str,
    equity: float | None = Query(None, gt=0, description="account equity for position sizing"),
    risk_pct: float | None = Query(None, gt=0, le=100, description="percent of equity risked"),
):
    """Run the full decision engine for one ticker."""
    try:
        return analyze_ticker(ticker, _provider, _cfg, account_equity=equity, risk_pct=risk_pct)
    except DataUnavailableError as e:
        raise HTTPException(status_code=502, detail=f"Market data unavailable: {e}")
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))


@app.get("/api/config")
def config_view():
    """Expose the tunable engine config (read-only) for the transparency panel."""
    view = dict(_cfg)
    view.pop("data", None)  # internal plumbing, not part of the math
    return view


# --- Serve the built frontend (frontend/dist) if present ---
_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if _dist.is_dir():
    app.mount("/assets", StaticFiles(directory=_dist / "assets"), name="assets")

    @app.get("/", include_in_schema=False)
    def index():
        return FileResponse(_dist / "index.html")
