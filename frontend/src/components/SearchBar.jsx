import { useEffect, useRef, useState } from 'react'
import useDebounce from '../useDebounce.js'
import { api } from '../api.js'

const TYPES = [
  ['', 'All'],
  ['stock', 'Stocks'],
  ['crypto', 'Crypto'],
]

export default function SearchBar({ onSelect }) {
  const [query, setQuery] = useState('')
  const [assetType, setAssetType] = useState('')
  const [suggestions, setSuggestions] = useState([])
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(-1)
  const debounced = useDebounce(query, 250)
  const boxRef = useRef(null)
  const pickedLabel = useRef(null)

  useEffect(() => {
    const q = debounced.trim()
    if (q === pickedLabel.current) return // don't re-search the chosen label
    if (!q) {
      setSuggestions([])
      setOpen(false)
      return
    }
    let cancelled = false
    const params = new URLSearchParams({ q })
    if (assetType) params.set('asset_type', assetType)
    api(`/api/search?${params}`)
      .then((body) => {
        if (cancelled) return
        setSuggestions(body.results || [])
        setOpen(true)
        setHighlight(-1)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [debounced, assetType])

  useEffect(() => {
    const close = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const pick = (s) => {
    const label = `${s.symbol} — ${s.name}`
    pickedLabel.current = label
    setQuery(label)
    setOpen(false)
    setSuggestions([])
    onSelect(s)
  }

  const onKeyDown = (e) => {
    if (!open || suggestions.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlight((h) => Math.min(h + 1, suggestions.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlight((h) => Math.max(h - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      pick(suggestions[highlight >= 0 ? highlight : 0])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="search" ref={boxRef}>
      <div className="asset-toggle" role="tablist" aria-label="Asset type">
        {TYPES.map(([value, label]) => (
          <button
            key={value || 'all'}
            role="tab"
            aria-selected={assetType === value}
            className={assetType === value ? 'active' : ''}
            onClick={() => setAssetType(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <input
        type="text"
        value={query}
        placeholder="Search a ticker… (e.g. AAPL, NVDA, Bitcoin, ETH-USD)"
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => suggestions.length > 0 && setOpen(true)}
        onKeyDown={onKeyDown}
        aria-label="Ticker search"
        autoFocus
      />
      {open && suggestions.length > 0 && (
        <ul className="suggestions">
          {suggestions.map((s, i) => (
            <li
              key={s.symbol}
              className={i === highlight ? 'active' : ''}
              onMouseEnter={() => setHighlight(i)}
              onMouseDown={() => pick(s)}
            >
              <span className="sym">{s.symbol}</span>
              <span className="name">{s.name}</span>
              <span className={`exch ${s.asset_type === 'crypto' ? 'crypto' : ''}`}>
                {s.asset_type === 'crypto' ? 'CRYPTO' : s.exchange}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
