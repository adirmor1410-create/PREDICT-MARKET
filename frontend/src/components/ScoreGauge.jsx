// SVG arc gauge: 0-100 confidence with color-coded band (red/yellow/green).
export default function ScoreGauge({ score }) {
  const clamped = Math.max(0, Math.min(100, score))
  const color = clamped >= 75 ? '#22c55e' : clamped >= 60 ? '#84cc16' : clamped >= 40 ? '#eab308' : '#ef4444'
  const r = 70
  const circumference = Math.PI * r // half circle
  const filled = (clamped / 100) * circumference

  return (
    <div className="gauge" role="img" aria-label={`Confidence score ${clamped} out of 100`}>
      <svg viewBox="0 0 180 110" width="180" height="110">
        <path
          d="M 20 100 A 70 70 0 0 1 160 100"
          fill="none"
          stroke="#2a2f3a"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M 20 100 A 70 70 0 0 1 160 100"
          fill="none"
          stroke={color}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
        />
        <text x="90" y="82" textAnchor="middle" className="gauge-num" fill={color}>
          {Math.round(clamped)}
        </text>
        <text x="90" y="102" textAnchor="middle" className="gauge-label">
          confidence
        </text>
      </svg>
    </div>
  )
}
