import { useCallback, useEffect, useState } from 'react'
import { api } from '../api.js'

// Grouped editable parameters: [dotted path, label, integer?]
const GROUPS = [
  {
    title: 'Darvas boxes',
    fields: [
      ['box_candle_periods', 'Box lookback (candles)', true],
      ['box_confirm_candles', 'Confirm candles', true],
    ],
  },
  {
    title: 'Trend filters',
    fields: [
      ['ema_fast', 'EMA fast', true],
      ['ema_slow', 'EMA slow', true],
      ['adx_min', 'ADX minimum (0 = off)', false],
      ['weekly_ema', 'Weekly EMA', true],
    ],
  },
  {
    title: 'Volume & momentum',
    fields: [
      ['rvol_period', 'RVOL period', true],
      ['rvol_threshold', 'RVOL threshold', false],
      ['rsi_period', 'RSI period', true],
    ],
  },
  {
    title: 'Risk management',
    fields: [
      ['atr_multiplier', 'Stop buffer below box (ATRs)', false],
      ['max_risk_atr', 'Max risk cap (ATRs from entry)', false],
      ['target_r_multiple', 'Target (R multiple)', false],
      ['risk_reward_min', 'Minimum R:R', false],
      ['account_equity', 'Default equity $', false],
      ['risk_pct', 'Default risk %', false],
    ],
  },
  {
    title: 'Score weights (must sum to 1.0)',
    weights: true,
    fields: [
      ['confidence_score_weights.breakout_speed', 'Breakout speed', false],
      ['confidence_score_weights.rvol', 'RVOL', false],
      ['confidence_score_weights.mtf_alignment', 'MTF alignment', false],
      ['confidence_score_weights.rsi', 'RSI', false],
      ['confidence_score_weights.macd', 'MACD', false],
    ],
  },
  {
    title: 'Market context',
    fields: [
      ['market_context.vix_low', 'VIX calm below', false],
      ['market_context.vix_high', 'VIX spike above', false],
      ['market_context.max_adjustment', 'Max context adjustment', false],
    ],
  },
  {
    title: 'Recommendation bands',
    fields: [
      ['recommendation.strong_buy_min', 'Strong Buy ≥', false],
      ['recommendation.buy_min', 'Buy ≥', false],
      ['recommendation.stay_min', 'Stay ≥', false],
    ],
  },
  {
    title: 'Earnings guard',
    fields: [
      ['earnings.warning_days', 'Warn within (trading days)', true],
      ['earnings.penalty', 'Score penalty', false],
    ],
  },
]

const getPath = (obj, path) =>
  path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj)

const setPath = (obj, path, value) => {
  const keys = path.split('.')
  let cur = obj
  for (const k of keys.slice(0, -1)) {
    cur[k] = cur[k] || {}
    cur = cur[k]
  }
  cur[keys.at(-1)] = value
}

export default function SettingsView() {
  const [values, setValues] = useState({})   // dotted path -> string
  const [profiles, setProfiles] = useState([])
  const [profileName, setProfileName] = useState('')
  const [message, setMessage] = useState(null)
  const [error, setError] = useState(null)
  const [apiKey, setApiKey] = useState(localStorage.getItem('apiKey') || '')

  const load = useCallback(async () => {
    const body = await api('/api/config')
    const next = {}
    for (const group of GROUPS) {
      for (const [path] of group.fields) {
        const v = getPath(body.config, path)
        if (v !== undefined) next[path] = String(v)
      }
    }
    setValues(next)
    setProfiles(body.profiles)
  }, [])

  useEffect(() => {
    load().catch((e) => setError(e.message))
  }, [load])

  const weightSum = GROUPS.find((g) => g.weights)
    .fields.reduce((sum, [path]) => sum + (parseFloat(values[path]) || 0), 0)

  const save = async () => {
    setError(null)
    setMessage(null)
    try {
      const patch = {}
      for (const group of GROUPS) {
        for (const [path, , isInt] of group.fields) {
          const raw = values[path]
          const num = isInt ? parseInt(raw, 10) : parseFloat(raw)
          if (Number.isNaN(num)) throw new Error(`"${path}" is not a number`)
          setPath(patch, path, num)
        }
      }
      await api('/api/config', { method: 'PUT', body: JSON.stringify(patch) })
      setMessage('Saved — the engine is now using these values (no restart needed).')
    } catch (e) {
      setError(e.message)
    }
  }

  const reset = async () => {
    setError(null)
    setMessage(null)
    try {
      await api('/api/config/reset', { method: 'POST' })
      await load()
      setMessage('Reset to config.yaml defaults.')
    } catch (e) {
      setError(e.message)
    }
  }

  const saveProfile = async () => {
    setError(null)
    try {
      await save()
      const body = await api(`/api/config/profiles/${encodeURIComponent(profileName)}`, {
        method: 'POST',
      })
      setProfiles(body.profiles)
      setMessage(`Profile "${profileName}" saved.`)
      setProfileName('')
    } catch (e) {
      setError(e.message)
    }
  }

  const applyProfile = async (name) => {
    setError(null)
    try {
      await api(`/api/config/profiles/${encodeURIComponent(name)}/apply`, { method: 'POST' })
      await load()
      setMessage(`Profile "${name}" applied.`)
    } catch (e) {
      setError(e.message)
    }
  }

  const deleteProfile = async (name) => {
    setError(null)
    try {
      const body = await api(`/api/config/profiles/${encodeURIComponent(name)}`, {
        method: 'DELETE',
      })
      setProfiles(body.profiles)
    } catch (e) {
      setError(e.message)
    }
  }

  const saveApiKey = () => {
    if (apiKey.trim()) localStorage.setItem('apiKey', apiKey.trim())
    else localStorage.removeItem('apiKey')
    setMessage('API key saved locally (sent as X-API-Key).')
  }

  return (
    <div>
      <section className="card">
        <h2>Engine parameters (live — applied without restart)</h2>
        {GROUPS.map((group) => (
          <div key={group.title} className="settings-group">
            <h3>
              {group.title}
              {group.weights && (
                <span className={Math.abs(weightSum - 1) < 1e-6 ? 'sum ok' : 'sum bad'}>
                  {' '}
                  sum = {weightSum.toFixed(2)}
                </span>
              )}
            </h3>
            <div className="settings-grid">
              {group.fields.map(([path, label, isInt]) => (
                <label key={path}>
                  {label}
                  <input
                    type="number"
                    step={isInt ? 1 : 'any'}
                    value={values[path] ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [path]: e.target.value }))}
                  />
                </label>
              ))}
            </div>
          </div>
        ))}
        <div className="settings-actions">
          <button className="primary" onClick={save}>
            Save &amp; hot-reload
          </button>
          <button onClick={reset}>Reset to defaults</button>
        </div>
        {message && <div className="status ok">{message}</div>}
        {error && <div className="status error">{error}</div>}
      </section>

      <section className="card">
        <h2>Profiles</h2>
        <div className="profile-row">
          <input
            type="text"
            placeholder='Profile name (e.g. "Aggressive")'
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
          />
          <button className="primary" onClick={saveProfile} disabled={!profileName.trim()}>
            Save current as profile
          </button>
        </div>
        {profiles.length > 0 && (
          <ul className="profile-list">
            {profiles.map((name) => (
              <li key={name}>
                <span>{name}</span>
                <button className="link" onClick={() => applyProfile(name)}>
                  apply
                </button>
                <button className="link danger" onClick={() => deleteProfile(name)}>
                  delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>API key</h2>
        <p className="status">
          Only needed if the server was started with the <code>API_KEY</code> environment
          variable. Stored in this browser only.
        </p>
        <div className="profile-row">
          <input
            type="password"
            placeholder="X-API-Key value"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
          <button className="primary" onClick={saveApiKey}>
            Save key
          </button>
        </div>
      </section>
    </div>
  )
}
