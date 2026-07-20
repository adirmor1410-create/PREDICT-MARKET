import { useState } from 'react'

// Expandable "show the math" transparency panel: sub-scores, weights, trend
// values, RVOL, RSI, MACD, box/breakout state, and market context.
export default function MathPanel({ math }) {
  const [open, setOpen] = useState(false)
  const subs = math.sub_scores
  const weights = math.weights

  const yn = (b) => (b === null || b === undefined ? '—' : b ? 'yes' : 'no')

  return (
    <section className="card">
      <button className="math-toggle" onClick={() => setOpen(!open)}>
        {open ? '▾' : '▸'} Show the math
      </button>
      {open && (
        <div className="math-body">
          <h3>Confidence sub-scores (weighted sum)</h3>
          <table>
            <thead>
              <tr>
                <th>signal</th>
                <th>sub-score</th>
                <th>weight</th>
                <th>contribution</th>
              </tr>
            </thead>
            <tbody>
              {Object.keys(weights).map((k) => (
                <tr key={k}>
                  <td>{k.replace('_', ' ')}</td>
                  <td>
                    <div className="bar-wrap">
                      <div className="bar" style={{ width: `${subs[k]}%` }} />
                      <span>{subs[k].toFixed(0)}</span>
                    </div>
                  </td>
                  <td>{(weights[k] * 100).toFixed(0)}%</td>
                  <td>{(subs[k] * weights[k]).toFixed(1)}</td>
                </tr>
              ))}
              <tr className="total">
                <td>weighted total</td>
                <td colSpan="2" />
                <td>{math.weighted_total.toFixed(1)}</td>
              </tr>
              <tr>
                <td>market context ({math.market_context.description})</td>
                <td colSpan="2" />
                <td>
                  {math.context_adjustment >= 0 ? '+' : ''}
                  {math.context_adjustment.toFixed(1)}
                </td>
              </tr>
              {math.earnings_penalty > 0 && (
                <tr>
                  <td>earnings proximity penalty</td>
                  <td colSpan="2" />
                  <td>-{math.earnings_penalty.toFixed(1)}</td>
                </tr>
              )}
            </tbody>
          </table>

          <div className="math-cols">
            <div>
              <h3>Trend (daily)</h3>
              <ul>
                <li>price: ${math.trend.price}</li>
                <li>EMA50: ${math.trend.ema_fast}</li>
                <li>EMA200: ${math.trend.ema_slow}</li>
                <li>price &gt; EMA50 &gt; EMA200: {yn(math.trend.aligned_long)}</li>
                <li>
                  ADX: {math.trend.adx ?? '—'} ({math.trend.adx_ok ? 'trending' : 'choppy'})
                </li>
              </ul>
              <h3>Weekly (macro)</h3>
              <ul>
                <li>trend up: {yn(math.weekly.up)}</li>
                <li>close: ${math.weekly.close} vs EMA ${math.weekly.ema}</li>
                <li>EMA rising: {yn(math.weekly.ema_rising)}</li>
              </ul>
              <h3>Momentum &amp; volume</h3>
              <ul>
                <li>RVOL (20-bar): {math.rvol ?? '—'}x</li>
                <li>RSI(14): {math.rsi ?? '—'}</li>
                <li>
                  MACD: {math.macd.line} / signal {math.macd.signal} / hist {math.macd.histogram}
                </li>
              </ul>
            </div>
            <div>
              <h3>Darvas boxes</h3>
              {['daily', '4h'].map((tf) => {
                const b = math.breakout[tf]
                return (
                  <div key={tf} className="box-block">
                    <strong>{tf.toUpperCase()}</strong>: {b.status.replace('_', ' ')}
                    {b.box_top !== null && (
                      <>
                        {' '}
                        (box {b.box_bottom} – {b.box_top}
                        {b.bars_since !== null ? `, ${b.bars_since} bars ago` : ''}
                        {b.nested ? ', nested accumulation zone' : ''})
                      </>
                    )}
                  </div>
                )
              })}
              <h3>MTF alignment</h3>
              <ul>
                <li>weekly up: {yn(math.alignment.weekly_up)}</li>
                <li>daily EMAs aligned: {yn(math.alignment.daily_up)}</li>
                <li>4H breakout: {yn(math.alignment.tactical_up)}</li>
                <li>
                  agreement: {math.alignment.count}/3 {math.alignment.full ? '(full)' : ''}
                </li>
              </ul>
              <h3>Market context</h3>
              <ul>
                <li>SPY bullish: {yn(math.market_context.spy_bullish)}</li>
                <li>QQQ bullish: {yn(math.market_context.qqq_bullish)}</li>
                <li>
                  VIX: {math.market_context.vix_level ?? '—'} ({math.market_context.vix_regime})
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
