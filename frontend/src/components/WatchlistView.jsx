import { useCallback, useEffect, useState } from 'react'
import { scanTickers } from '../scan.js'
import { getWatchlist, removeFromWatchlist } from '../watchlist.js'
import ResultsTable from './ResultsTable.jsx'

export default function WatchlistView({ onAnalyze }) {
  const [symbols, setSymbols] = useState(getWatchlist())
  const [rows, setRows] = useState([])
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState(null)
  const [watchVersion, setWatchVersion] = useState(0)

  const refresh = useCallback(async () => {
    const list = getWatchlist()
    setSymbols(list)
    if (!list.length) {
      setRows([])
      return
    }
    setRunning(true)
    setError(null)
    setProgress({ done: 0, total: list.length })
    try {
      const { results } = await scanTickers(list, {}, (done, total) =>
        setProgress({ done, total })
      )
      setRows(results)
    } catch (e) {
      setError(e.message)
    } finally {
      setRunning(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const toggleWatch = (sym) => {
    removeFromWatchlist(sym)
    const list = getWatchlist()
    setSymbols(list)
    setRows((prev) => prev.filter((r) => r.ticker !== sym))
    setWatchVersion((v) => v + 1)
  }

  return (
    <section className="card">
      <div className="chart-header">
        <h2>Watchlist ({symbols.length})</h2>
        <button className="primary" onClick={refresh} disabled={running || !symbols.length}>
          {running ? 'Refreshing…' : '↻ Refresh all'}
        </button>
      </div>
      {!symbols.length && (
        <p className="status">
          Your watchlist is empty. Analyze a ticker and press “☆ Add to watchlist”,
          or add tickers from a scan.
        </p>
      )}
      {running && progress && (
        <div className="progress">
          <div
            className="progress-fill"
            style={{ width: `${(progress.done / progress.total) * 100}%` }}
          />
          <span>
            {progress.done}/{progress.total} refreshed
          </span>
        </div>
      )}
      {error && <div className="status error">{error}</div>}
      <ResultsTable
        rows={rows}
        onAnalyze={onAnalyze}
        onToggleWatch={toggleWatch}
        watchVersion={watchVersion}
      />
    </section>
  )
}
