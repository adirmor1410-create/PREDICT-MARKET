export default function RiskCard({ risk, equity, riskPct, onEquityChange, onRiskPctChange }) {
  return (
    <section className="card">
      <h2>Risk parameters</h2>
      {risk.valid ? (
        <div className="risk-grid">
          <div className="risk-item">
            <span className="k">Entry</span>
            <span className="v">${risk.entry.toFixed(2)}</span>
          </div>
          <div className="risk-item">
            <span className="k">Stop (ATR-based)</span>
            <span className="v stop">${risk.stop.toFixed(2)}</span>
          </div>
          <div className="risk-item">
            <span className="k">Target ({risk.target_r_multiple}R)</span>
            <span className="v target">${risk.target.toFixed(2)}</span>
          </div>
          <div className="risk-item">
            <span className="k">Reward : Risk</span>
            <span className="v">
              {risk.reward_risk.toFixed(2)} {risk.meets_min_rr ? '✓' : '(below minimum)'}
            </span>
          </div>
          <div className="risk-item">
            <span className="k">Position size</span>
            <span className="v">
              {risk.shares} shares (${risk.position_value.toLocaleString()})
            </span>
          </div>
          <div className="risk-item">
            <span className="k">$ at risk</span>
            <span className="v">${risk.risk_amount.toLocaleString()}</span>
          </div>
        </div>
      ) : (
        <p className="invalid-risk">{risk.reason}</p>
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
