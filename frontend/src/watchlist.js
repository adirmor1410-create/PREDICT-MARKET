// Watchlist persisted client-side in localStorage (no backend state needed).
const KEY = 'watchlist'

export function getWatchlist() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function inWatchlist(symbol) {
  return getWatchlist().includes(symbol.toUpperCase())
}

export function addToWatchlist(symbol) {
  const sym = symbol.toUpperCase()
  const list = getWatchlist()
  if (!list.includes(sym)) {
    list.push(sym)
    localStorage.setItem(KEY, JSON.stringify(list))
  }
  return list
}

export function removeFromWatchlist(symbol) {
  const sym = symbol.toUpperCase()
  const list = getWatchlist().filter((s) => s !== sym)
  localStorage.setItem(KEY, JSON.stringify(list))
  return list
}
