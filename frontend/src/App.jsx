import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import SearchBar from './components/SearchBar.jsx'
import ScoreGauge from './components/ScoreGauge.jsx'
import RiskCard from './components/RiskCard.jsx'
import MathPanel from './components/MathPanel.jsx'
import PriceChart from './components/PriceChart.jsx'
import HistoryPanel from './components/HistoryPanel.jsx'
import ScannerView from './components/ScannerView.jsx'
import WatchlistView from './components/WatchlistView.jsx'
import SettingsView from './components/SettingsView.jsx'
import { addToWatchlist, inWatchlist, removeFromWatchlist } from './watchlist.js'
import { fmtPrice } from './format.js'

const REC_CLASS = {
  'Strong Buy': 'rec-strong-buy',
  Buy: 'rec-buy',
  Stay: 'rec-stay',
  Sell: 'rec-sell',
}

const TABS = [
  ['analyze', 'Analyze'],
  ['scanner', 'Scanner'],
  ['watchlist', 'Watchlist'],
  ['settings', 'Settings'],
]

function freshness(meta) {
  const daily = meta?.cache?.daily
  if (!daily || !daily.cached) return null
  const fetched = new Date(daily.fetched_at)
  return `data fetched ${fetched.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  })}${daily.stale ? ' (stale — refresh recommended)' : ''}`
}

export default function App() {
  const [tab, setTab] = useState('analyze')
  const [selected, setSelected] = useState(null)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [equity, setEquity] = useState(10000)
  const [riskPct, setRiskPct] = useState(1.0)
  const [watchVersion, setWatchVersion] = useState(0)
  const reqId = useRef(0)

  const analyze = useCallback(async (symbol, eq, rp, refresh = false) => {
    const id = ++reqId.current
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (eq > 0) params.set('equity', eq)
      if (rp > 0) params.set('risk_pct', rp)
      if (refresh) params.set('refresh', 'true')
      const body = await api(`/api/analyze/${encodeURIComponent(symbol)}?${params}`)
      if (id !== reqId.current) return
      setResult(body)
    } catch (e) {
      if (id !== reqId.current) return
      setResult(null)
      setError(e.message)
    } finally {
      if (id === reqId.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (selected) analyze(selected.symbol, equity, riskPct)
  }, [selected, equity, riskPct, analyze])

  // Jump to the Analyze tab from Scanner/Watchlist rows.
  const openAnalyze = useCallback((symbol) => {
    setTab('analyze')
    setSelected({ symbol: symbol.toUpperCase(), name: symbol.toUpperCase() })
  }, [])

  const toggleWatch = () => {
    if (!result) return
    if (inWatchlist(result.ticker)) removeFromWatchlist(result.ticker)
    else addToWatchlist(result.ticker)
    setWatchVersion((v) => v + 1)
  }

  const watched = result ? inWatchlist(result.ticker) : false

  return (
    <div className="app">
      <header>
        <h1>
          <span className="logo">▣</span> Darvas Box Scanner
        </h1>
        <p className="tagline">
          Box breakouts · multi-timeframe trend · volume validation · risk plan
        </p>
        <nav className="tabs" role="tablist">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? 'active' : ''}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {tab === 'scanner' && <ScannerView onAnalyze={openAnalyze} />}
      {tab === 'watchlist' && <WatchlistView onAnalyze={openAnalyze} />}
      {tab === 'settings' && <SettingsView />}

      {tab === 'analyze' && (
        <>
          <SearchBar onSelect={setSelected} />

          {loading && <div className="status">Analyzing {selected?.symbol}…</div>}
          {error && <div className="status error">{error}</div>}

          {result && !loading && (
            <main className="result">
              {result.earnings?.warning && (
                <div className="earnings-banner" role="alert">
                  ⚠ Earnings in {result.earnings.trading_days_until} trading day
                  {result.earnings.trading_days_until === 1 ? '' : 's'} (
                  {result.earnings.date}) — confidence reduced by{' '}
                  {result.earnings.penalty} points. Breakouts before earnings are
                  high-risk.
                </div>
              )}

              <section className="card headline">
                <div className="headline-left">
                  <ScoreGauge score={result.confidence_score} />
                </div>
                <div className="headline-right">
                  <div className="ticker-row">
                    <span className="ticker">{result.ticker}</span>
                    <span className={`rec ${REC_CLASS[result.recommendation] || ''}`}>
                      {result.recommendation}
                    </span>
                    <button className="link watch-btn" onClick={toggleWatch} key={watchVersion}>
                      {watched ? '★ In watchlist' : '☆ Add to watchlist'}
                    </button>
                  </div>
                  <div className="price-line">
                    <span className="closed-price" title="Signals use the last closed daily candle">
                      Closed {fmtPrice(result.meta?.closed_price)}
                    </span>
                    {result.meta?.live_price != null && (
                      <span
                        className="live-price"
                        title="Current live price. May differ from the closed candle and from TradingView (which uses an exchange feed)."
                      >
                        · Live {fmtPrice(result.meta.live_price)}
                      </span>
                    )}
                  </div>
                  <div className="asof">
                    as of {result.as_of} (last closed daily candle)
                    {freshness(result.meta) && <> · {freshness(result.meta)}</>}
                    <button
                      className="link"
                      title="Bypass cache and fetch live data"
                      onClick={() => analyze(result.ticker, equity, riskPct, true)}
                    >
                      ↻ refresh
                    </button>
                  </div>
                  <p className="explanation">{result.explanation}</p>
                </div>
              </section>

              <PriceChart ticker={result.ticker} risk={result.risk} />

              <RiskCard
                risk={result.risk}
                ticker={result.ticker}
                equity={equity}
                riskPct={riskPct}
                onEquityChange={setEquity}
                onRiskPctChange={setRiskPct}
              />

              <MathPanel math={result.math} />

              <HistoryPanel ticker={result.ticker} />
            </main>
          )}
        </>
      )}

      <footer className="disclaimer">
        ⚠ This tool produces trade signals and parameters from technical rules — not
        guaranteed predictions and not financial advice. Technical signals can and do
        fail; never risk money you cannot afford to lose.
      </footer>
    </div>
  )
}
