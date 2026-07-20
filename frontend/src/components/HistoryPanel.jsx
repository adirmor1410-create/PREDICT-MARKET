import { useEffect, useState } from 'react'
import { api } from '../api.js'

// Score-over-time sparkline + recent analyses + CSV export.
export default function HistoryPanel({ ticker }) {
  const [entries, setEntries] = useState([])
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!ticker) return
    setEntries([])
    setError(null)
    api(`/api/history/${encodeURIComponent(ticker)}?limit=30`)
      .then((b) => setEntries(b.entries))
      .catch((e) => setError(e.message))
  }, [ticker])

  const downloadCsv = async () => {
    const headers = {}
    const key = localStorage.getItem('apiKey')
    if (key) headers['X-API-Key'] = key
    const res = await fetch(`/api/history/${encodeURIComponent(ticker)}/csv`, { headers })
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${ticker}_history.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (error || entries.length < 2) return null // nothing meaningful to show yet

  // Oldest -> newest, left -> right.
  const points = [...entries].reverse()
  const w = 320
  const h = 60
  const xs = points.map((_, i) => (i / (points.length - 1)) * (w - 8) + 4)
  const ys = points.map((p) => h - 6 - (p.score / 100) * (h - 12))
  const path = xs.map((x, i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${ys[i].toFixed(1)}`).join(' ')
  const last = points.at(-1)

  return (
    <section className="card">
      <div className="chart-header">
        <h2>Score history ({entries.length} analyses)</h2>
        <button className="link" onClick={downloadCsv}>
          ⭳ CSV
        </button>
      </div>
      <div className="history-body">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          width={w}
          height={h}
          className="sparkline"
          role="img"
          aria-label={`Confidence score history, latest ${last.score}`}
        >
          <line x1="4" y1={h - 6 - 0.75 * (h - 12)} x2={w - 4} y2={h - 6 - 0.75 * (h - 12)}
                className="spark-guide" />
          <path d={path} className="spark-path" />
          <circle cx={xs.at(-1)} cy={ys.at(-1)} r="3" className="spark-dot" />
        </svg>
        <ul className="history-list">
          {entries.slice(0, 5).map((e, i) => (
            <li key={i}>
              <span className="muted">
                {new Date(e.timestamp * 1000).toLocaleString(undefined, {
                  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
                })}
              </span>{' '}
              {e.score.toFixed(1)} · {e.recommendation}
              {e.source === 'scan' ? ' · (scan)' : ''}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
