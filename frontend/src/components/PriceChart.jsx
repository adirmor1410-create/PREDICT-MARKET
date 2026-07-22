import { useEffect, useRef, useState } from 'react'
import {
  createChart,
  CandlestickSeries,
  createSeriesMarkers,
  LineStyle,
} from 'lightweight-charts'
import { api } from '../api.js'
import { fmtPrice } from '../format.js'

// --- Custom series primitive: draws Darvas boxes as shaded rectangles -----

class BoxesRenderer {
  constructor(source) {
    this._s = source
  }

  draw(target) {
    target.useBitmapCoordinateSpace((scope) => {
      const { chart, series, boxes, fill, stroke } = this._s
      const ctx = scope.context
      const timeScale = chart.timeScale()
      const visible = timeScale.getVisibleRange()
      if (!visible) return

      for (const box of boxes) {
        // Clamp off-screen edges to the pane borders.
        let x1 = timeScale.timeToCoordinate(box.start_time)
        if (x1 === null) {
          if (box.start_time > visible.to) continue
          x1 = 0
        }
        let x2 =
          box.end_time !== null ? timeScale.timeToCoordinate(box.end_time) : null
        if (x2 === null) {
          if (box.end_time !== null && box.end_time < visible.from) continue
          x2 = scope.mediaSize.width // active box extends to the right edge
        }
        const y1 = series.priceToCoordinate(box.top)
        const y2 = series.priceToCoordinate(box.bottom)
        if (y1 === null || y2 === null || x2 <= x1) continue

        const hr = scope.horizontalPixelRatio
        const vr = scope.verticalPixelRatio
        ctx.fillStyle = fill
        ctx.fillRect(x1 * hr, y1 * vr, (x2 - x1) * hr, (y2 - y1) * vr)
        ctx.strokeStyle = stroke
        ctx.lineWidth = Math.max(1, Math.floor(hr))
        ctx.strokeRect(x1 * hr, y1 * vr, (x2 - x1) * hr, (y2 - y1) * vr)
      }
    })
  }
}

class BoxesPaneView {
  constructor(source) {
    this._renderer = new BoxesRenderer(source)
  }

  renderer() {
    return this._renderer
  }

  zOrder() {
    return 'bottom' // behind the candles
  }
}

class BoxesPrimitive {
  constructor(boxes, fill, stroke) {
    this.boxes = boxes
    this.fill = fill
    this.stroke = stroke
    this.chart = null
    this.series = null
    this._views = [new BoxesPaneView(this)]
  }

  attached({ chart, series }) {
    this.chart = chart
    this.series = series
  }

  detached() {
    this.chart = null
    this.series = null
  }

  updateAllViews() {}

  paneViews() {
    return this.chart ? this._views : []
  }
}

// --- Chart component ------------------------------------------------------

const BOX_COLORS = {
  daily: { fill: 'rgba(88, 166, 255, 0.12)', stroke: 'rgba(88, 166, 255, 0.75)' },
  '4h': { fill: 'rgba(187, 134, 252, 0.12)', stroke: 'rgba(187, 134, 252, 0.75)' },
  weekly: { fill: 'rgba(88, 166, 255, 0.12)', stroke: 'rgba(88, 166, 255, 0.75)' },
}

// Width of the "still forming" bar being animated live, in seconds.
const BAR_SECONDS = { daily: 86400, '4h': 14400, weekly: 604800 }
const LIVE_POLL_MS = 5000

export default function PriceChart({ ticker, risk }) {
  const containerRef = useRef(null)
  const [timeframe, setTimeframe] = useState('daily')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [liveTick, setLiveTick] = useState(null) // {price, decimals, dir}

  useEffect(() => {
    if (!ticker || !containerRef.current) return undefined
    let disposed = false
    let chart = null
    let series = null
    let observer = null
    let pollId = null
    setError(null)
    setLoading(true)
    setLiveTick(null)

    api(`/api/candles/${encodeURIComponent(ticker)}?timeframe=${timeframe}`)
      .then((body) => {
        if (disposed || !containerRef.current) return
        const el = containerRef.current
        chart = createChart(el, {
          width: el.clientWidth,
          height: 380,
          layout: { background: { color: 'transparent' }, textColor: '#8b949e' },
          grid: {
            vertLines: { color: 'rgba(42, 47, 58, 0.5)' },
            horzLines: { color: 'rgba(42, 47, 58, 0.5)' },
          },
          timeScale: { borderColor: '#2a2f3a', timeVisible: timeframe === '4h' },
          rightPriceScale: { borderColor: '#2a2f3a' },
          crosshair: { mode: 0 },
        })
        // Adaptive price precision so low-priced crypto doesn't collapse to 0.00.
        const decimals = body.price_decimals ?? 2
        series = chart.addSeries(CandlestickSeries, {
          upColor: '#22c55e',
          downColor: '#ef4444',
          borderUpColor: '#22c55e',
          borderDownColor: '#ef4444',
          wickUpColor: '#22c55e',
          wickDownColor: '#ef4444',
          priceFormat: { type: 'price', precision: decimals, minMove: 10 ** -decimals },
        })
        series.setData(body.candles)

        // Darvas boxes as shaded rectangles.
        const colors = BOX_COLORS[timeframe]
        series.attachPrimitive(new BoxesPrimitive(body.boxes, colors.fill, colors.stroke))

        // Breakout / breakdown markers at the candle that closed beyond the box.
        const markers = body.boxes
          .filter((b) => b.outcome && b.end_time !== null)
          .map((b) => ({
            time: b.end_time,
            position: b.outcome === 'breakout' ? 'belowBar' : 'aboveBar',
            color: b.outcome === 'breakout' ? '#22c55e' : '#ef4444',
            shape: b.outcome === 'breakout' ? 'arrowUp' : 'arrowDown',
            text: b.outcome === 'breakout' ? 'BO' : 'BD',
          }))
        if (markers.length) createSeriesMarkers(series, markers)

        // Entry / SL / TP levels from the trade plan.
        if (risk && risk.valid) {
          const levels = [
            { price: risk.entry, color: '#58a6ff', title: `entry (${risk.order_type})` },
            { price: risk.stop_loss ?? risk.stop, color: '#ef4444', title: 'SL' },
            { price: risk.take_profit ?? risk.target, color: '#22c55e', title: 'TP' },
          ]
          for (const { price, color, title } of levels) {
            series.createPriceLine({
              price,
              color,
              lineWidth: 1,
              lineStyle: LineStyle.Dashed,
              axisLabelVisible: true,
              title,
            })
          }
        }

        chart.timeScale().fitContent()
        observer = new ResizeObserver(() => {
          if (containerRef.current && chart) {
            chart.applyOptions({ width: containerRef.current.clientWidth })
          }
        })
        observer.observe(el)
        setLoading(false)

        // --- Live updates: poll the current price and animate the still-
        // forming bar on the right edge of the chart, like a live ticker. ---
        const lastBar = body.candles.at(-1)
        const barSeconds = BAR_SECONDS[timeframe] || 86400
        let liveBar = null // the synthetic in-progress bar
        let lastPrice = lastBar ? lastBar.close : null
        const livePriceLine = series.createPriceLine({
          price: lastPrice ?? 0,
          color: '#f5a623',
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: 'live',
        })

        const poll = async () => {
          if (disposed) return
          try {
            const tick = await api(`/api/live/${encodeURIComponent(ticker)}`)
            if (disposed || !series) return
            const price = tick.price
            const dir = lastPrice != null ? (price >= lastPrice ? 'up' : 'down') : null
            lastPrice = price
            setLiveTick({ price, decimals, dir })
            livePriceLine.applyOptions({ price })

            if (lastBar) {
              if (!liveBar) {
                liveBar = {
                  time: lastBar.time + barSeconds,
                  open: lastBar.close,
                  high: price,
                  low: price,
                  close: price,
                }
              } else {
                liveBar = {
                  ...liveBar,
                  high: Math.max(liveBar.high, price),
                  low: Math.min(liveBar.low, price),
                  close: price,
                }
              }
              series.update(liveBar)
            }
          } catch {
            // Live price is best-effort (e.g. offline demo data) — never break the chart.
          }
        }
        poll()
        pollId = setInterval(poll, LIVE_POLL_MS)
      })
      .catch((e) => {
        if (!disposed) {
          setError(e.message)
          setLoading(false)
        }
      })

    return () => {
      disposed = true
      if (pollId) clearInterval(pollId)
      if (observer) observer.disconnect()
      if (chart) chart.remove()
    }
  }, [ticker, timeframe, risk])

  return (
    <section className="card">
      <div className="chart-header">
        <h2>Price chart · Darvas boxes</h2>
        <div className="chart-header-right">
          {liveTick && (
            <span className={`live-badge ${liveTick.dir || ''}`}>
              <i className="live-dot" />
              LIVE {fmtPrice(liveTick.price)}
            </span>
          )}
          <div className="tf-toggle" role="tablist" aria-label="Chart timeframe">
            {['daily', '4h'].map((tf) => (
              <button
                key={tf}
                className={tf === timeframe ? 'active' : ''}
                onClick={() => setTimeframe(tf)}
              >
                {tf.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>
      {loading && <div className="status">Loading chart…</div>}
      {error && <div className="status error">{error}</div>}
      <div ref={containerRef} className="chart-container" />
      <div className="chart-legend">
        <span>
          <i className="swatch" style={{ background: BOX_COLORS[timeframe].stroke }} /> Darvas box
        </span>
        <span>
          <i className="swatch" style={{ background: '#22c55e' }} /> breakout ▲
        </span>
        <span>
          <i className="swatch" style={{ background: '#ef4444' }} /> breakdown ▼
        </span>
        <span>dashed lines: entry / SL / TP · dotted: live price</span>
      </div>
    </section>
  )
}
