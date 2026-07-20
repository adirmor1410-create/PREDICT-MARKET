// Central fetch wrapper: attaches the API key (if the user set one in
// Settings) and normalizes error handling.
export async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) }
  const key = localStorage.getItem('apiKey')
  if (key) headers['X-API-Key'] = key
  if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json'

  const res = await fetch(path, { ...options, headers })
  let body = null
  try {
    body = await res.json()
  } catch {
    /* non-JSON response */
  }
  if (!res.ok) {
    const detail =
      (body && body.detail) ||
      (res.status === 401
        ? 'Unauthorized — set your API key in Settings'
        : res.status === 429
          ? 'Rate limit exceeded — slow down'
          : `Request failed (${res.status})`)
    throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail))
  }
  return body
}
