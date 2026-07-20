import { api } from './api.js'

const CHUNK = 20

// Scan a (possibly long) ticker list in chunks so the UI can show progress.
// onProgress(done, total) fires after each chunk.
export async function scanTickers(tickers, options = {}, onProgress = () => {}) {
  const results = []
  const errors = []
  const total = tickers.length
  for (let i = 0; i < total; i += CHUNK) {
    const chunk = tickers.slice(i, i + CHUNK)
    const body = await api('/api/scan', {
      method: 'POST',
      body: JSON.stringify({ tickers: chunk, ...options }),
    })
    results.push(...body.results)
    errors.push(...body.errors)
    onProgress(Math.min(i + CHUNK, total), total)
  }
  results.sort((a, b) => b.score - a.score)
  return { results, errors }
}
