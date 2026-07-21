import { inWatchlist } from '../watchlist.js'
import { fmtPrice } from '../format.js'

const REC_CLASS = {
  'Strong Buy': 'rec-strong-buy',
  Buy: 'rec-buy',
  Stay: 'rec-stay',
  Sell: 'rec-sell',
}

// Shared scan-results table for the Scanner and Watchlist views.
export default function ResultsTable({ rows, onAnalyze, onToggleWatch, watchVersion }) {
  if (!rows.length) return null
  return (
    <div className="table-wrap">
      <table className="results-table">
        <thead>
          <tr>
            <th>ticker</th>
            <th>score</th>
            <th>recommendation</th>
            <th>price</th>
            <th>breakout</th>
            <th>order</th>
            <th>P:L</th>
            <th>RVOL</th>
            <th></th>
          </tr>
        </thead>
        <tbody key={watchVersion}>
          {rows.map((r) => (
            <tr key={r.ticker}>
              <td>
                <button className="link" onClick={() => onAnalyze(r.ticker)}>
                  {r.ticker}
                </button>
                {r.earnings_warning && (
                  <span className="earnings-flag" title="Earnings within warning window">
                    E!
                  </span>
                )}
              </td>
              <td className="num">{r.score.toFixed(1)}</td>
              <td>
                <span className={`rec small ${REC_CLASS[r.recommendation] || ''}`}>
                  {r.recommendation}
                </span>
              </td>
              <td className="num">{fmtPrice(r.price)}</td>
              <td>{r.breakout.replace('_', ' ')}</td>
              <td>{r.order_type ?? '—'}</td>
              <td className="num">{r.reward_risk ? `1:${r.reward_risk}` : '—'}</td>
              <td className="num">{r.rvol ?? '—'}</td>
              <td>
                <button className="link" onClick={() => onToggleWatch(r.ticker)}>
                  {inWatchlist(r.ticker) ? '★ remove' : '☆ watch'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
