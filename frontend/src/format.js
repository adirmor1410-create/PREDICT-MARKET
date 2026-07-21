// Adaptive price/quantity formatting so crypto (sub-cent to six figures)
// and stocks both display sensibly.
export function priceDecimals(x) {
  const ax = Math.abs(x || 0)
  if (ax >= 1) return 2
  if (ax >= 0.01) return 4
  if (ax >= 0.0001) return 6
  return 10
}

export function fmtPrice(x) {
  if (x === null || x === undefined || Number.isNaN(x)) return '—'
  return `$${Number(x).toLocaleString(undefined, {
    minimumFractionDigits: priceDecimals(x),
    maximumFractionDigits: priceDecimals(x),
  })}`
}

// Position size: whole shares for stocks, fractional units for crypto.
export function fmtShares(shares, fractional) {
  if (!fractional) return `${shares} shares`
  const n = Number(shares)
  const decimals = n >= 1 ? 4 : 8
  return `${n.toLocaleString(undefined, { maximumFractionDigits: decimals })} units`
}
