import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { scanTickers } from '../scan.js'
import { addToWatchlist, inWatchlist, removeFromWatchlist } from '../watchlist.js'
import ResultsTable from './ResultsTable.jsx'

const RECS = ['Strong Buy', 'Buy', 'Stay', 'Sell']

export default function ScannerView({ onAnalyze }) {
  const [lists, setLists] = useState([])
  const [sectors, setSectors] = useState([])
  const [source, setSource] = useState('sp500')
  const [custom, setCustom] = useState('')
  const [sector, setSector] = useState('')
  const [cap, setCap] = useState('')
  const [maxTickers, setMaxTickers] = useState(100)
  const [minScore, setMinScore] = useState(0)
  const [recFilter, setRecFilter] = useState(['Strong Buy', 'Buy'])
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(null)
  const [rows, setRows] = useState([])
  const [errors, setErrors] = useState([])
  const [error, setError] = useState(null)
  const [watchVersion, setWatchVersion] = useState(0)

  useEffect(() => {
    api('/api/lists').then((b) => setLists(b.lists)).catch(() => {})
    api('/api/sectors').then((b) => setSectors(b.sectors)).catch(() => {})
  }, [])

  const toggleRec = (rec) =>
    setRecFilter((prev) =>
      prev.includes(rec) ? prev.filter((r) => r !== rec) : [...prev, rec]
    )

  const run = async () => {
    setError(null)
    setRows([])
    setErrors([])
    setRunning(true)
    setProgress({ done: 0, total: 0 })
    try {
      let tickers
      if (source === 'custom') {
        tickers = custom
          .split(/[\s,;]+/)
          .map((t) => t.trim().toUpperCase())
          .filter(Boolean)
      } else {
        const params = new URLSearchParams()
        if (sector) params.set('sector', sector)
        if (cap) params.set('cap', cap)
        const body = await api(`/api/lists/${source}?${params}`)
        tickers = body.symbols
      }
      tickers = [...new Set(tickers)].slice(0, maxTickers)
      if (!tickers.length) throw new Error('no tickers to scan')
      setProgress({ done: 0, total: tickers.length })
      const opts = { min_score: Number(minScore) || 0 }
      if (recFilter.length && recFilter.length < RECS.length) {
        opts.recommendations = recFilter
      }
      const { results, errors: errs } = await scanTickers(tickers, opts, (done, total) =>
        setProgress({ done, total })
      )
      setRows(results)
      setErrors(errs)
    } catch (e) {
      setError(e.message)
    } finally {
      setRunning(false)
    }
  }

  const toggleWatch = (sym) => {
    if (inWatchlist(sym)) removeFromWatchlist(sym)
    else addToWatchlist(sym)
    setWatchVersion((v) => v + 1)
  }

  return (
    <div>
      <section className="card">
        <h2>Bulk scanner</h2>
        <div className="scan-controls">
          <label>
            Universe
            <select value={source} onChange={(e) => setSource(e.target.value)}>
              {lists.map((l) => (
                <option key={l.name} value={l.name}>
                  {l.label} ({l.count})
                </option>
              ))}
              <option value="custom">Custom list…</option>
            </select>
          </label>
          {source === 'custom' ? (
            <label className="wide">
              Tickers (comma / space separated)
              <textarea
                rows="2"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                placeholder="AAPL, MSFT, NVDA…"
              />
            </label>
          ) : (
            <>
              <label>
                Sector
                <select value={sector} onChange={(e) => setSector(e.target.value)}>
                  <option value="">All sectors</option>
                  {sectors.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Size
                <select value={cap} onChange={(e) => setCap(e.target.value)}>
                  <option value="">All caps</option>
                  <option value="large">Large cap (≥$10B)</option>
                  <option value="mid">Mid cap ($2–10B)</option>
                  <option value="small">Small cap (&lt;$2B)</option>
                </select>
              </label>
            </>
          )}
          <label>
            Max tickers
            <input
              type="number"
              min="1"
              max="600"
              value={maxTickers}
              onChange={(e) => setMaxTickers(Number(e.target.value) || 1)}
            />
          </label>
          <label>
            Min score
            <input
              type="number"
              min="0"
              max="100"
              value={minScore}
              onChange={(e) => setMinScore(e.target.value)}
            />
          </label>
        </div>
        <div className="rec-filters">
          {RECS.map((rec) => (
            <label key={rec} className="check">
              <input
                type="checkbox"
                checked={recFilter.includes(rec)}
                onChange={() => toggleRec(rec)}
              />
              {rec}
            </label>
          ))}
        </div>
        <button className="primary" onClick={run} disabled={running}>
          {running ? 'Scanning…' : 'Run scan'}
        </button>
        {progress && progress.total > 0 && (
          <div className="progress">
            <div
              className="progress-fill"
              style={{ width: `${(progress.done / progress.total) * 100}%` }}
            />
            <span>
              {progress.done}/{progress.total} analyzed
            </span>
          </div>
        )}
        {error && <div className="status error">{error}</div>}
      </section>

      {rows.length > 0 && (
        <section className="card">
          <h2>
            Results ({rows.length}
            {errors.length > 0 ? `, ${errors.length} failed` : ''})
          </h2>
          <ResultsTable
            rows={rows}
            onAnalyze={onAnalyze}
            onToggleWatch={toggleWatch}
            watchVersion={watchVersion}
          />
        </section>
      )}
      {!running && rows.length === 0 && progress && progress.total > 0 && !error && (
        <section className="card">
          <p className="status">No tickers passed the filters.</p>
        </section>
      )}
    </div>
  )
}
