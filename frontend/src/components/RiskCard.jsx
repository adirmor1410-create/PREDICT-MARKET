import { useState } from 'react'
import { api } from '../api.js'
import { fmtPrice, fmtShares } from '../format.js'

const ORDER_LABEL = {
  market: 'Market order',
  limit: 'Limit order (pending)',
  none: 'No entry',
}

export default function RiskCard({ risk, ticker, equity, riskPct, onEquityChange, onRiskPctChange }) {
  const lev = risk.leverage || {}
  const [tg, setTg] = useState(null) // {ok, msg}
  const [sending, setSending] = useState(false)

  const sendTelegram = async () => {
    setSending(true)
    setTg(null)
    try {
      const res = await api(`/api/notify/signal/${encodeURIComponent(ticker)}`, { method: 'POST' })
      setTg({ ok: res.sent, msg: res.sent ? 'Signal sent to Telegram ✓' : res.reason })
    } catch (e) {
      setTg({ ok: false, msg: e.message })
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="card">
      <h2>Trade plan</h2>

      {/* Order type + entry (request #2) */}
      <div className={`order-banner order-${risk.order_type}`}>
        <div className="order-top">
          <span className={`order-badge order-${risk.order_type}`}>
            {ORDER_LABEL[risk.order_type] || risk.order_type}
          </span>
          {risk.order_type !== 'none' && (
            <span className="order-entry">
              Entry @ {fmtPrice(risk.entry)}
              {risk.order_type === 'limit' ? ' (when triggered)' : ' (now)'}
            </span>
          )}
        </div>
        {risk.entry_note && <p className="order-note">{risk.entry_note}</p>}
      </div>

      {risk.valid ? (
        <>
          {/* TP / SL levels (request #1) */}
          <div className="risk-grid">
            <div className="risk-item">
              <span className="k">Take Profit (TP)</span>
              <span className="v target">{fmtPrice(risk.take_profit)}</span>
              <span className="sub">
                +{fmtPrice(risk.take_profit - risk.entry).slice(1)} / unit
                {' '}(+{(((risk.take_profit - risk.entry) / risk.entry) * 100).toFixed(1)}%)
              </span>
            </div>
            <div className="risk-item">
              <span className="k">Stop Loss (SL)</span>
              <span className="v stop">{fmtPrice(risk.stop_loss)}</span>
              <span className="sub" title={risk.stop_basis}>
                −{fmtPrice(risk.entry - risk.stop_loss).slice(1)} / unit
                {' '}({(((risk.entry - risk.stop_loss) / risk.entry) * 100).toFixed(1)}%)
              </span>
            </div>
            <div className="risk-item">
              <span className="k">Profit : Loss ratio</span>
              <span className="v">{risk.profit_loss_ratio}</span>
              <span className="sub">{risk.meets_min_rr ? '✓ meets minimum' : 'below minimum'}</span>
            </div>
            <div className="risk-item">
              <span className="k">Position size</span>
              <span className="v">{fmtShares(risk.shares, risk.fractional)}</span>
              <span className="sub">${risk.position_value.toLocaleString()}</span>
            </div>
          </div>

          {/* Money: profit vs loss (requests #3, #4) */}
          <div className="pl-bars">
            <div className="pl-row">
              <span className="pl-label">If TP hits</span>
              <div className="pl-track">
                <div
                  className="pl-fill profit"
                  style={{ width: `${pctWidth(risk.potential_profit, risk)}%` }}
                />
              </div>
              <span className="pl-amt profit">+${risk.potential_profit.toLocaleString()}</span>
            </div>
            <div className="pl-row">
              <span className="pl-label">If SL hits</span>
              <div className="pl-track">
                <div
                  className="pl-fill loss"
                  style={{ width: `${pctWidth(risk.potential_loss, risk)}%` }}
                />
              </div>
              <span className="pl-amt loss">−${risk.potential_loss.toLocaleString()}</span>
            </div>
          </div>
          {risk.stop_basis && <p className="stop-basis">Stop placed: {risk.stop_basis}.</p>}
        </>
      ) : (
        <p className="invalid-risk">{risk.reason}</p>
      )}

      {/* Leverage (request #5) */}
      <div className={`leverage-row ${lev.available ? 'lev-yes' : 'lev-no'}`}>
        <span className="lev-tag">
          {lev.available ? `⚡ Leverage available (up to ~${lev.typical_max}x)` : '⚡ Leverage: not available'}
        </span>
        {lev.available && <span className="lev-sized">sized here at {lev.sized_at}</span>}
        {lev.note && <p className="lev-note">{lev.note}</p>}
      </div>

      {risk.valid && (
        <div className="telegram-send">
          <button className="primary" onClick={sendTelegram} disabled={sending}>
            {sending ? 'Sending…' : '📤 Send to Telegram'}
          </button>
          {tg && <span className={tg.ok ? 'status ok' : 'status error'}>{tg.msg}</span>}
        </div>
      )}

      <div className="risk-inputs">
        <label>
          Account equity $
          <input
            type="number"
            min="1"
            value={equity}
            onChange={(e) => onEquityChange(Number(e.target.value) || 0)}
          />
        </label>
        <label>
          Risk per trade %
          <input
            type="number"
            min="0.1"
            max="100"
            step="0.1"
            value={riskPct}
            onChange={(e) => onRiskPctChange(Number(e.target.value) || 0)}
          />
        </label>
      </div>
    </section>
  )
}

// Scale the loss bar relative to profit so the ratio is visible at a glance.
function pctWidth(amount, risk) {
  const max = Math.max(risk.potential_profit, risk.potential_loss, 1)
  return Math.max(4, (amount / max) * 100)
}
