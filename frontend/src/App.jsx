import { useCallback, useEffect, useRef, useState } from 'react'
import SearchBar from './components/SearchBar.jsx'
import ScoreGauge from './components/ScoreGauge.jsx'
import RiskCard from './components/RiskCard.jsx'
import MathPanel from './components/MathPanel.jsx'

const REC_CLASS = {
  'Strong Buy': 'rec-strong-buy',
  Buy: 'rec-buy',
  Stay: 'rec-stay',
  Sell: 'rec-sell',
}

export default function App() {
  const [selected, setSelected] = useState(null)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [equity, setEquity] = useState(10000)
  const [riskPct, setRiskPct] = useState(1.0)
  const reqId = useRef(0)

  const analyze = useCallback(async (symbol, eq, rp) => {
    const id = ++reqId.current
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (eq > 0) params.set('equity', eq)
      if (rp > 0) params.set('risk_pct', rp)
      const res = await fetch(`/api/analyze/${encodeURIComponent(symbol)}?${params}`)
      const body = await res.json()
      if (id !== reqId.current) return
      if (!res.ok) throw new Error(body.detail || `analysis failed (${res.status})`)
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

  return (
    <div className="app">
      <header>
        <h1>
          <span className="logo">▣</span> Darvas Box Scanner
        </h1>
        <p className="tagline">
          Box breakouts · multi-timeframe trend · volume validation · risk plan
        </p>
      </header>

      <SearchBar onSelect={setSelected} />

      {loading && <div className="status">Analyzing {selected?.symbol}…</div>}
      {error && <div className="status error">{error}</div>}

      {result && !loading && (
        <main className="result">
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
              </div>
              <div className="asof">as of {result.as_of} (last closed daily candle)</div>
              <p className="explanation">{result.explanation}</p>
            </div>
          </section>

          <RiskCard
            risk={result.risk}
            equity={equity}
            riskPct={riskPct}
            onEquityChange={setEquity}
            onRiskPctChange={setRiskPct}
          />

          <MathPanel math={result.math} />

          <footer className="disclaimer">
            ⚠ This tool produces trade signals and parameters from technical rules — not
            guaranteed predictions and not financial advice. Technical signals can and do
            fail; never risk money you cannot afford to lose.
          </footer>
        </main>
      )}
    </div>
  )
}
