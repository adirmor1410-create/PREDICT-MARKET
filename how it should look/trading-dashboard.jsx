import React, { useState, useMemo, useEffect } from 'react';
import {
  TrendingUp, TrendingDown, Minus, Bell, Search, Settings,
  LayoutDashboard, LineChart, History, SlidersHorizontal,
  Zap, Radio, Target, Activity, Check,
} from 'lucide-react';

/* ---------------------------------------------------------------------- */
/*  Design tokens — a "phosphor terminal" system: deep void background,   */
/*  amber signature accent (nod to legacy trading-terminal displays),     */
/*  cyan as a secondary data color, semantic green/red reserved strictly  */
/*  for buy/sell so meaning is never ambiguous.                           */
/* ---------------------------------------------------------------------- */
const COLORS = {
  void: '#0A0C10',
  surface: '#12151C',
  raised: '#1B1F29',
  border: '#232830',
  textPrimary: '#E7E9ED',
  textMuted: '#7B8394',
  textFaint: '#454C58',
  amber: '#FF9F0A',
  cyan: '#45D9E0',
  buy: '#2ECC8F',
  buySoft: 'rgba(46,204,143,0.12)',
  sell: '#FF5470',
  sellSoft: 'rgba(255,84,112,0.12)',
  hold: '#8B92A3',
  holdSoft: 'rgba(139,146,163,0.12)',
};

function GlobalStyles() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700&display=swap');
      .font-body { font-family: 'Inter', system-ui, sans-serif; }
      .font-data { font-family: 'JetBrains Mono', ui-monospace, Menlo, monospace; font-variant-numeric: tabular-nums; }
      @keyframes livePulse { 0%,100% { opacity:1; transform:scale(1); } 50% { opacity:.45; transform:scale(.8); } }
      .live-dot { animation: livePulse 2s ease-in-out infinite; }
      .phosphor-glow { text-shadow: 0 0 18px rgba(255,159,10,0.45), 0 0 4px rgba(255,159,10,0.35); }
      ::-webkit-scrollbar { width: 8px; height: 8px; }
      ::-webkit-scrollbar-track { background: ${COLORS.void}; }
      ::-webkit-scrollbar-thumb { background: ${COLORS.border}; border-radius: 4px; }
      @media (prefers-reduced-motion: reduce) {
        .live-dot, .phosphor-glow { animation: none !important; }
      }
    `}</style>
  );
}

/* ---------------------------------------------------------------------- */
/*  Mock data engine — generates a believable OHLCV series per symbol,    */
/*  then runs the same scoring idea described in the architecture doc     */
/*  (RSI + trend + volume confirmation → confidence score).               */
/* ---------------------------------------------------------------------- */
function generateCandles(count, endPrice, volatility, trendBias) {
  const candles = [];
  let price = endPrice / (1 + trendBias);
  const now = Date.now();
  for (let i = 0; i < count; i++) {
    const open = price;
    const drift = trendBias / count;
    const noise = (Math.random() - 0.5) * volatility * 2;
    const close = Math.max(open * (1 + drift + noise), 0.0001);
    const wickUp = Math.random() * volatility * 0.6;
    const wickDown = Math.random() * volatility * 0.6;
    const high = Math.max(open, close) * (1 + wickUp);
    const low = Math.min(open, close) * (1 - wickDown);
    const volume = 200 + Math.random() * 800;
    candles.push({ time: now - (count - i) * 3600000, open, high, low, close, volume });
    price = close;
  }
  return candles;
}

function calculateEMA(values, period) {
  const k = 2 / (period + 1);
  let ema = values[0];
  return values.map((v, i) => { ema = i === 0 ? v : v * k + ema * (1 - k); return ema; });
}

function calculateRSI(closes, period = 14) {
  const rsi = new Array(closes.length).fill(50);
  if (closes.length < period + 1) return rsi;
  let gainSum = 0, lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff; else lossSum -= diff;
  }
  let avgGain = gainSum / period, avgLoss = lossSum / period;
  rsi[period] = 100 - 100 / (1 + (avgLoss === 0 ? 100 : avgGain / avgLoss));
  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0, loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    rsi[i] = 100 - 100 / (1 + rs);
  }
  return rsi;
}

function formatPrice(p) {
  if (p < 10) return p.toFixed(4);
  if (p < 1000) return p.toFixed(2);
  return p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const SYMBOLS_BASE = [
  { ticker: 'BTC/USDT', name: 'Bitcoin', assetType: 'Crypto', price: 67842.50, change: 2.34, volatility: 0.022, trendBias: 0.09 },
  { ticker: 'ETH/USDT', name: 'Ethereum', assetType: 'Crypto', price: 3521.80, change: -1.12, volatility: 0.026, trendBias: -0.05 },
  { ticker: 'NVDA', name: 'NVIDIA Corp.', assetType: 'Stock', price: 138.07, change: 3.21, volatility: 0.029, trendBias: 0.14 },
  { ticker: 'AAPL', name: 'Apple Inc.', assetType: 'Stock', price: 227.35, change: 0.87, volatility: 0.011, trendBias: 0.03 },
  { ticker: 'TSLA', name: 'Tesla Inc.', assetType: 'Stock', price: 248.92, change: -2.45, volatility: 0.032, trendBias: -0.11 },
  { ticker: 'EUR/USD', name: 'Euro / US Dollar', assetType: 'Forex', price: 1.0834, change: 0.15, volatility: 0.004, trendBias: 0.01 },
];

function buildSymbolData(base) {
  const candles = generateCandles(60, base.price, base.volatility, base.trendBias);
  const closes = candles.map((c) => c.close);
  const ema20 = calculateEMA(closes, 20);
  const ema50 = calculateEMA(closes, 50);
  const rsiArr = calculateRSI(closes, 14);
  const lastRSI = rsiArr[rsiArr.length - 1];
  const lastClose = closes[closes.length - 1];
  const lastEma20 = ema20[ema20.length - 1];
  const lastEma50 = ema50[ema50.length - 1];

  let score = 0;
  const reasons = [];
  if (lastRSI < 35) { score += 1; reasons.push('RSI is approaching oversold territory'); }
  else if (lastRSI > 65) { score -= 1; reasons.push('RSI is approaching overbought territory'); }
  if (lastClose > lastEma20 && lastEma20 > lastEma50) { score += 1; reasons.push('Price holding above EMA20, confirming the uptrend'); }
  else if (lastClose < lastEma20 && lastEma20 < lastEma50) { score -= 1; reasons.push('Price under EMA20, confirming the downtrend'); }
  const recentVol = candles.slice(-5).reduce((a, c) => a + c.volume, 0) / 5;
  const priorVol = candles.slice(-20, -5).reduce((a, c) => a + c.volume, 0) / 15;
  if (recentVol > priorVol * 1.05) { score += score >= 0 ? 0.5 : -0.5; reasons.push('Volume running above its recent average'); }

  const confidence = Math.min(94, Math.max(28, Math.round(50 + score * 16)));
  const signal = score >= 1.25 ? 'BUY' : score <= -1.25 ? 'SELL' : 'HOLD';

  return {
    ...base, candles, closes, ema20, ema50, rsiArr,
    rsi: lastRSI, signal, confidence, reasons: reasons.slice(0, 3),
    sparkline: closes.slice(-20),
    stopLoss: (lastClose * (signal === 'SELL' ? 1.02 : 0.98)),
    takeProfit: (lastClose * (signal === 'SELL' ? 0.95 : 1.05)),
  };
}

function useLiveTicker(symbols) {
  const [prices, setPrices] = useState(() => Object.fromEntries(symbols.map((s) => [s.ticker, s.price])));
  useEffect(() => {
    const id = setInterval(() => {
      setPrices((prev) => {
        const next = { ...prev };
        symbols.forEach((s) => {
          const jitter = (Math.random() - 0.5) * s.price * 0.0015;
          next[s.ticker] = Math.max(next[s.ticker] + jitter, 0.0001);
        });
        return next;
      });
    }, 2500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return prices;
}

/* ---------------------------------------------------------------------- */
/*  Small reusable pieces                                                 */
/* ---------------------------------------------------------------------- */
function SignalBadge({ type, confidence, large }) {
  const cfg = {
    BUY: { color: COLORS.buy, bg: COLORS.buySoft, Icon: TrendingUp },
    SELL: { color: COLORS.sell, bg: COLORS.sellSoft, Icon: TrendingDown },
    HOLD: { color: COLORS.hold, bg: COLORS.holdSoft, Icon: Minus },
  }[type];
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg font-bold font-data ${large ? 'px-3 py-1.5 text-base' : 'px-2 py-1 text-xs'}`}
      style={{ backgroundColor: cfg.bg, color: cfg.color, border: `1px solid ${cfg.color}40` }}
    >
      <Icon size={large ? 18 : 12} />
      {type}{!large && confidence ? ` ${confidence}%` : ''}
    </span>
  );
}

function Sparkline({ data, color, width = 88, height = 28 }) {
  const max = Math.max(...data), min = Math.min(...data), range = max - min || 1;
  const points = data.map((v, i) => `${(i / (data.length - 1)) * width},${height - ((v - min) / range) * height}`).join(' ');
  return (
    <svg width={width} height={height}>
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function Toggle({ active }) {
  return (
    <div className="w-10 h-6 rounded-full p-1 transition-colors shrink-0" style={{ backgroundColor: active ? COLORS.amber : COLORS.raised }}>
      <div className="w-4 h-4 rounded-full bg-white transition-transform" style={{ transform: active ? 'translateX(16px)' : 'translateX(0)' }} />
    </div>
  );
}

function StatCard({ label, value, sub, positive, icon: Icon }) {
  return (
    <div className="rounded-xl p-4" style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}>
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs uppercase tracking-wide font-medium font-data" style={{ color: COLORS.textMuted }}>{label}</span>
        <Icon size={16} style={{ color: COLORS.amber }} />
      </div>
      <div className="text-2xl font-bold font-data" style={{ color: COLORS.textPrimary }}>{value}</div>
      <div className="text-xs mt-1 font-medium font-data" style={{ color: positive ? COLORS.buy : COLORS.textMuted }}>{sub}</div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/*  Charts — hand-rolled SVG (candles, volume, RSI)                       */
/* ---------------------------------------------------------------------- */
function CandlestickChart({ candles, ema20, ema50, livePrice, width = 740, height = 280 }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const padding = { top: 10, right: 56, bottom: 8 };
  const chartWidth = width - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  const allValues = [...candles.flatMap((c) => [c.high, c.low]), livePrice].filter(Boolean);
  const maxPrice = Math.max(...allValues), minPrice = Math.min(...allValues);
  const range = (maxPrice - minPrice) || 1;
  const step = chartWidth / candles.length;
  const bodyWidth = Math.max(step * 0.6, 2);

  const yScale = (p) => padding.top + chartHeight - ((p - minPrice) / range) * chartHeight;
  const xScale = (i) => i * step + step / 2;
  const hovered = candles[hoverIdx ?? candles.length - 1];

  return (
    <div className="relative">
      <div className="flex gap-4 text-xs font-data mb-2" style={{ color: COLORS.textMuted }}>
        <span>O <span style={{ color: COLORS.textPrimary }}>{formatPrice(hovered.open)}</span></span>
        <span>H <span style={{ color: COLORS.buy }}>{formatPrice(hovered.high)}</span></span>
        <span>L <span style={{ color: COLORS.sell }}>{formatPrice(hovered.low)}</span></span>
        <span>C <span style={{ color: COLORS.textPrimary }}>{formatPrice(hovered.close)}</span></span>
      </div>
      <svg width="100%" viewBox={`0 0 ${width} ${height}`}>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padding.top + t * chartHeight;
          const price = maxPrice - t * range;
          return (
            <g key={t}>
              <line x1={0} x2={chartWidth} y1={y} y2={y} stroke={COLORS.border} strokeWidth="1" />
              <text x={chartWidth + 8} y={y + 4} fontSize="10" fill={COLORS.textMuted} className="font-data">{formatPrice(price)}</text>
            </g>
          );
        })}

        {ema20 && (
          <polyline points={ema20.map((v, i) => `${xScale(i)},${yScale(v)}`).join(' ')} fill="none" stroke={COLORS.amber} strokeWidth="1.5" opacity="0.85" />
        )}
        {ema50 && (
          <polyline points={ema50.map((v, i) => `${xScale(i)},${yScale(v)}`).join(' ')} fill="none" stroke={COLORS.cyan} strokeWidth="1.5" opacity="0.7" />
        )}

        {candles.map((c, i) => {
          const isUp = c.close >= c.open;
          const color = isUp ? COLORS.buy : COLORS.sell;
          const x = xScale(i);
          const yOpen = yScale(c.open), yClose = yScale(c.close);
          return (
            <g key={i}>
              <line x1={x} x2={x} y1={yScale(c.high)} y2={yScale(c.low)} stroke={color} strokeWidth="1" />
              <rect x={x - bodyWidth / 2} y={Math.min(yOpen, yClose)} width={bodyWidth} height={Math.max(Math.abs(yOpen - yClose), 1)} fill={color} />
            </g>
          );
        })}

        {livePrice && (
          <line x1={0} x2={chartWidth} y1={yScale(livePrice)} y2={yScale(livePrice)} stroke={COLORS.textMuted} strokeWidth="1" strokeDasharray="3 3" />
        )}

        {hoverIdx !== null && (
          <line x1={xScale(hoverIdx)} x2={xScale(hoverIdx)} y1={padding.top} y2={chartHeight + padding.top} stroke={COLORS.textFaint} strokeWidth="1" strokeDasharray="2 2" />
        )}

        {candles.map((c, i) => (
          <rect key={`hit-${i}`} x={xScale(i) - step / 2} y={0} width={step} height={chartHeight + padding.top}
            fill="transparent" onMouseEnter={() => setHoverIdx(i)} onMouseLeave={() => setHoverIdx(null)} />
        ))}
      </svg>
      <div className="flex items-center gap-4 mt-1 text-xs font-data" style={{ color: COLORS.textMuted }}>
        <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 inline-block" style={{ backgroundColor: COLORS.amber }} /> EMA 20</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 inline-block" style={{ backgroundColor: COLORS.cyan }} /> EMA 50</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 inline-block border-t border-dashed" style={{ borderColor: COLORS.textMuted }} /> Live price</span>
      </div>
    </div>
  );
}

function VolumeChart({ candles, width = 740, height = 46 }) {
  const maxVol = Math.max(...candles.map((c) => c.volume));
  const step = width / candles.length;
  const barWidth = Math.max(step * 0.6, 2);
  return (
    <svg width="100%" viewBox={`0 0 ${width} ${height}`}>
      {candles.map((c, i) => {
        const h = (c.volume / maxVol) * height;
        const x = i * step + step / 2;
        return <rect key={i} x={x - barWidth / 2} y={height - h} width={barWidth} height={h} fill={c.close >= c.open ? COLORS.buy : COLORS.sell} opacity="0.45" />;
      })}
    </svg>
  );
}

function RSIPanel({ data, width = 740, height = 64 }) {
  const step = width / (data.length - 1);
  const y = (v) => height - (v / 100) * height;
  const points = data.map((v, i) => `${i * step},${y(v)}`).join(' ');
  return (
    <svg width="100%" viewBox={`0 0 ${width} ${height}`}>
      <line x1={0} x2={width} y1={y(70)} y2={y(70)} stroke={COLORS.sell} strokeOpacity="0.35" strokeDasharray="4 3" />
      <line x1={0} x2={width} y1={y(30)} y2={y(30)} stroke={COLORS.buy} strokeOpacity="0.35" strokeDasharray="4 3" />
      <text x={4} y={y(70) - 3} fontSize="9" fill={COLORS.textMuted} className="font-data">70</text>
      <text x={4} y={y(30) + 10} fontSize="9" fill={COLORS.textMuted} className="font-data">30</text>
      <polyline points={points} fill="none" stroke={COLORS.cyan} strokeWidth="1.5" />
    </svg>
  );
}

/* ---------------------------------------------------------------------- */
/*  Layout — sidebar, top bar                                             */
/* ---------------------------------------------------------------------- */
function Sidebar({ activeView, setActiveView }) {
  const items = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'chart', label: 'Charts', icon: LineChart },
    { id: 'signals', label: 'Signals', icon: History },
    { id: 'strategies', label: 'Strategies', icon: SlidersHorizontal },
  ];
  return (
    <aside className="w-16 md:w-56 shrink-0 flex flex-col" style={{ backgroundColor: COLORS.surface, borderRight: `1px solid ${COLORS.border}` }}>
      <div className="h-16 flex items-center gap-2.5 px-4 md:px-5" style={{ borderBottom: `1px solid ${COLORS.border}` }}>
        <div className="w-7 h-7 rounded-md flex items-center justify-center shrink-0" style={{ backgroundColor: COLORS.amber }}>
          <Zap size={16} style={{ color: COLORS.void }} />
        </div>
        <span className="hidden md:inline font-bold tracking-widest text-sm font-data" style={{ color: COLORS.textPrimary }}>VANTAGE</span>
      </div>
      <nav className="flex-1 py-4 px-2 md:px-3 space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveView(item.id)}
              className="w-full flex items-center justify-center md:justify-start gap-3 px-0 md:px-3 py-2.5 rounded-lg text-sm font-medium transition-colors focus:outline-none focus:ring-2"
              style={{
                backgroundColor: active ? 'rgba(255,159,10,0.1)' : 'transparent',
                color: active ? COLORS.amber : COLORS.textMuted,
                '--tw-ring-color': COLORS.amber,
              }}
            >
              <Icon size={17} />
              <span className="hidden md:inline">{item.label}</span>
            </button>
          );
        })}
      </nav>
      <div className="p-3 md:p-4" style={{ borderTop: `1px solid ${COLORS.border}` }}>
        <div className="flex items-center justify-center md:justify-start gap-2 text-xs font-data" style={{ color: COLORS.textMuted }}>
          <span className="w-2 h-2 rounded-full live-dot" style={{ backgroundColor: COLORS.buy }} />
          <span className="hidden md:inline">Live · Connected</span>
        </div>
      </div>
    </aside>
  );
}

function TopBar() {
  return (
    <header className="h-16 flex items-center justify-between px-4 md:px-6 shrink-0" style={{ borderBottom: `1px solid ${COLORS.border}` }}>
      <div className="relative w-36 sm:w-56 md:w-72">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: COLORS.textMuted }} />
        <input
          placeholder="Search symbol…"
          className="w-full rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 font-data"
          style={{ backgroundColor: COLORS.raised, border: `1px solid ${COLORS.border}`, color: COLORS.textPrimary, '--tw-ring-color': COLORS.amber }}
        />
      </div>
      <div className="flex items-center gap-1 md:gap-3">
        <button className="relative p-2 rounded-lg focus:outline-none focus:ring-2" style={{ color: COLORS.textMuted, '--tw-ring-color': COLORS.amber }}>
          <Bell size={18} />
          <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full text-[10px] flex items-center justify-center font-bold font-data" style={{ backgroundColor: COLORS.sell, color: COLORS.void }}>3</span>
        </button>
        <button className="p-2 rounded-lg focus:outline-none focus:ring-2" style={{ color: COLORS.textMuted, '--tw-ring-color': COLORS.amber }}>
          <Settings size={18} />
        </button>
        <div className="w-8 h-8 rounded-full" style={{ background: `linear-gradient(135deg, ${COLORS.amber}, #C2670A)` }} />
      </div>
    </header>
  );
}

/* ---------------------------------------------------------------------- */
/*  Views                                                                  */
/* ---------------------------------------------------------------------- */
function WatchlistTable({ symbols, livePrices, onSelect }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm min-w-[560px]">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide font-data" style={{ color: COLORS.textMuted, borderBottom: `1px solid ${COLORS.border}` }}>
            <th className="pb-2 font-medium">Symbol</th>
            <th className="pb-2 font-medium">Price</th>
            <th className="pb-2 font-medium">24h</th>
            <th className="pb-2 font-medium">Trend</th>
            <th className="pb-2 font-medium">RSI</th>
            <th className="pb-2 font-medium">Signal</th>
          </tr>
        </thead>
        <tbody>
          {symbols.map((s, i) => (
            <tr key={s.ticker} onClick={() => onSelect(i)} className="cursor-pointer transition-colors" style={{ borderBottom: `1px solid ${COLORS.border}` }}>
              <td className="py-3">
                <div className="font-semibold font-data" style={{ color: COLORS.textPrimary }}>{s.ticker}</div>
                <div className="text-xs" style={{ color: COLORS.textMuted }}>{s.assetType}</div>
              </td>
              <td className="py-3 font-data" style={{ color: COLORS.textPrimary }}>${formatPrice(livePrices[s.ticker] ?? s.price)}</td>
              <td className="py-3 font-data" style={{ color: s.change >= 0 ? COLORS.buy : COLORS.sell }}>{s.change >= 0 ? '+' : ''}{s.change.toFixed(2)}%</td>
              <td className="py-3"><Sparkline data={s.sparkline} color={s.change >= 0 ? COLORS.buy : COLORS.sell} /></td>
              <td className="py-3 font-data" style={{ color: COLORS.textMuted }}>{s.rsi.toFixed(1)}</td>
              <td className="py-3"><SignalBadge type={s.signal} confidence={s.confidence} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SignalFeedCard({ signal }) {
  return (
    <div className="flex items-start gap-3 pb-3 mb-3 last:pb-0 last:mb-0" style={{ borderBottom: `1px solid ${COLORS.border}` }}>
      <div className="mt-0.5"><SignalBadge type={signal.type} /></div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-sm font-data" style={{ color: COLORS.textPrimary }}>{signal.symbol}</span>
          <span className="text-xs font-data shrink-0" style={{ color: COLORS.textMuted }}>{signal.time}</span>
        </div>
        <p className="text-xs mt-0.5 truncate" style={{ color: COLORS.textMuted }}>{signal.reason}</p>
      </div>
    </div>
  );
}

function HeroSignal({ symbol, onOpen }) {
  return (
    <button onClick={onOpen} className="w-full text-left rounded-2xl p-6 md:p-8 focus:outline-none focus:ring-2" style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}`, '--tw-ring-color': COLORS.amber }}>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest mb-3 font-data" style={{ color: COLORS.textMuted }}>
            <span className="w-1.5 h-1.5 rounded-full live-dot" style={{ backgroundColor: COLORS.amber }} />
            Highest-confidence signal right now
          </div>
          <div className="flex flex-wrap items-baseline gap-3 md:gap-4">
            <span className="text-3xl md:text-5xl font-bold font-data" style={{ color: COLORS.textPrimary }}>{symbol.ticker}</span>
            <SignalBadge type={symbol.signal} confidence={symbol.confidence} large />
          </div>
          <p className="mt-3 text-sm md:text-base max-w-lg" style={{ color: COLORS.textMuted }}>{symbol.reasons[0]}</p>
        </div>
        <div className="text-left md:text-right">
          <div className="text-xs uppercase tracking-widest mb-1 font-data" style={{ color: COLORS.textMuted }}>Confidence</div>
          <div className="text-5xl md:text-6xl font-bold font-data phosphor-glow" style={{ color: COLORS.amber }}>
            {symbol.confidence}<span className="text-xl md:text-2xl">%</span>
          </div>
        </div>
      </div>
    </button>
  );
}

function DashboardView({ symbols, livePrices, onSelectSymbol }) {
  const heroSymbol = useMemo(() => {
    const actionable = symbols.filter((s) => s.signal !== 'HOLD');
    return [...actionable].sort((a, b) => b.confidence - a.confidence)[0] || symbols[0];
  }, [symbols]);

  const recentSignals = useMemo(() => symbols
    .filter((s) => s.signal !== 'HOLD')
    .map((s, i) => ({ symbol: s.ticker, type: s.signal, time: `${(i + 1) * 6}m ago`, reason: s.reasons[0] || '—' })),
  [symbols]);

  const avgConfidence = Math.round(symbols.reduce((a, s) => a + s.confidence, 0) / symbols.length);
  const activeSignals = symbols.filter((s) => s.signal !== 'HOLD').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold font-data" style={{ color: COLORS.textPrimary }}>Dashboard</h1>
        <p className="text-sm mt-1" style={{ color: COLORS.textMuted }}>Real-time market overview &amp; signal summary</p>
      </div>

      <HeroSignal symbol={heroSymbol} onOpen={() => onSelectSymbol(symbols.indexOf(heroSymbol))} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Active Signals" value={activeSignals} sub="of 6 tracked" positive icon={Radio} />
        <StatCard label="Avg Confidence" value={`${avgConfidence}%`} sub="last update" icon={Target} />
        <StatCard label="Win Rate (30d)" value="68.4%" sub="+3.1% vs prior" positive icon={TrendingUp} />
        <StatCard label="Symbols Tracked" value={symbols.length} sub="all connected" icon={Activity} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl p-5" style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold font-data" style={{ color: COLORS.textPrimary }}>Watchlist</h2>
            <span className="text-xs font-data" style={{ color: COLORS.textMuted }}>{symbols.length} symbols</span>
          </div>
          <WatchlistTable symbols={symbols} livePrices={livePrices} onSelect={onSelectSymbol} />
        </div>
        <div className="rounded-xl p-5" style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}>
          <h2 className="font-semibold mb-4 font-data" style={{ color: COLORS.textPrimary }}>Recent Signals</h2>
          {recentSignals.length ? recentSignals.map((s, i) => <SignalFeedCard key={i} signal={s} />) : (
            <p className="text-sm" style={{ color: COLORS.textMuted }}>No active signals — all tracked symbols are on HOLD.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function SignalDetailPanel({ symbol }) {
  const [alertSet, setAlertSet] = useState(false);
  return (
    <div className="rounded-xl p-5 space-y-4 h-fit" style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}>
      <div className="flex items-center justify-between">
        <h3 className="font-semibold font-data" style={{ color: COLORS.textPrimary }}>Current Signal</h3>
        <SignalBadge type={symbol.signal} />
      </div>

      <div>
        <div className="flex items-center justify-between text-xs mb-1 font-data" style={{ color: COLORS.textMuted }}>
          <span>Confidence</span><span>{symbol.confidence}%</span>
        </div>
        <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: COLORS.raised }}>
          <div className="h-full rounded-full" style={{ width: `${symbol.confidence}%`, backgroundColor: symbol.signal === 'BUY' ? COLORS.buy : symbol.signal === 'SELL' ? COLORS.sell : COLORS.hold }} />
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-xs uppercase tracking-wide font-data" style={{ color: COLORS.textMuted }}>Reasons</div>
        {symbol.reasons.length ? symbol.reasons.map((r, i) => (
          <div key={i} className="flex items-start gap-2 text-sm" style={{ color: COLORS.textPrimary }}>
            <Check size={14} className="mt-0.5 shrink-0" style={{ color: COLORS.buy }} />
            {r}
          </div>
        )) : <p className="text-sm" style={{ color: COLORS.textMuted }}>No strong conditions triggered — market is neutral.</p>}
      </div>

      <div className="grid grid-cols-2 gap-3 pt-3" style={{ borderTop: `1px solid ${COLORS.border}` }}>
        <div>
          <div className="text-xs font-data" style={{ color: COLORS.textMuted }}>Suggested SL</div>
          <div className="font-mono font-semibold font-data" style={{ color: COLORS.sell }}>${formatPrice(symbol.stopLoss)}</div>
        </div>
        <div>
          <div className="text-xs font-data" style={{ color: COLORS.textMuted }}>Suggested TP</div>
          <div className="font-mono font-semibold font-data" style={{ color: COLORS.buy }}>${formatPrice(symbol.takeProfit)}</div>
        </div>
      </div>

      <button
        onClick={() => setAlertSet(true)}
        className="w-full py-2.5 rounded-lg font-semibold text-sm transition-colors focus:outline-none focus:ring-2 font-data"
        style={{ backgroundColor: alertSet ? COLORS.raised : COLORS.amber, color: alertSet ? COLORS.buy : COLORS.void, '--tw-ring-color': COLORS.amber }}
      >
        {alertSet ? '✓ Alert Set' : 'Set Alert for This Symbol'}
      </button>
    </div>
  );
}

function ChartView({ symbol, livePrice }) {
  const [timeframe, setTimeframe] = useState('1h');
  // Only the candle series is regenerated per timeframe (visual exploration).
  // Signal / confidence / reasons stay pinned to the stable `symbol` passed in,
  // so they always match what the user saw on the Dashboard/Watchlist.
  const chartData = useMemo(() => {
    const candles = generateCandles(60, symbol.price, symbol.volatility, symbol.trendBias);
    const closes = candles.map((c) => c.close);
    return { candles, ema20: calculateEMA(closes, 20), ema50: calculateEMA(closes, 50), rsiArr: calculateRSI(closes, 14) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol.ticker, timeframe]);
  const price = livePrice ?? symbol.price;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold flex flex-wrap items-center gap-2 font-data" style={{ color: COLORS.textPrimary }}>
            {symbol.ticker}
            <span className="text-sm font-normal" style={{ color: COLORS.textMuted }}>{symbol.name}</span>
          </h1>
          <div className="flex items-baseline gap-3 mt-1">
            <span className="text-2xl md:text-3xl font-bold font-data phosphor-glow" style={{ color: COLORS.textPrimary }}>${formatPrice(price)}</span>
            <span className="font-data text-sm" style={{ color: symbol.change >= 0 ? COLORS.buy : COLORS.sell }}>{symbol.change >= 0 ? '+' : ''}{symbol.change}%</span>
          </div>
        </div>
        <div className="flex gap-1 rounded-lg p-1 w-fit" style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}>
          {['5m', '15m', '1h', '4h', '1d'].map((tf) => (
            <button key={tf} onClick={() => setTimeframe(tf)}
              className="px-3 py-1.5 text-xs font-medium rounded-md transition-colors font-data"
              style={{ backgroundColor: timeframe === tf ? COLORS.amber : 'transparent', color: timeframe === tf ? COLORS.void : COLORS.textMuted }}>
              {tf}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl p-5" style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}>
          <CandlestickChart candles={data.candles} ema20={data.ema20} ema50={data.ema50} livePrice={price} />
          <div className="mt-3"><VolumeChart candles={data.candles} /></div>
          <div className="mt-3 pt-3" style={{ borderTop: `1px solid ${COLORS.border}` }}>
            <div className="text-xs mb-1 font-data" style={{ color: COLORS.textMuted }}>RSI (14)</div>
            <RSIPanel data={data.rsiArr} />
          </div>
        </div>
        <SignalDetailPanel symbol={data} />
      </div>
    </div>
  );
}

function SignalsHistoryView({ symbols }) {
  const strategyNames = ['RSI + MACD Combo', 'EMA Golden Cross', 'ATR Volatility Breakout', 'Bollinger Squeeze'];
  const history = useMemo(() => Array.from({ length: 14 }).map((_, i) => {
    const s = symbols[i % symbols.length];
    const type = ['BUY', 'SELL', 'HOLD'][Math.floor(Math.random() * 3)];
    const d = new Date(Date.now() - i * 3600000 * (Math.random() * 4 + 1));
    return {
      time: d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
      symbol: s.ticker, type, confidence: Math.round(45 + Math.random() * 48),
      price: formatPrice(s.price), strategy: strategyNames[i % strategyNames.length],
      sent: Math.random() > 0.15,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold font-data" style={{ color: COLORS.textPrimary }}>Signal History</h1>
      <div className="rounded-xl overflow-hidden" style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[680px]">
            <thead style={{ backgroundColor: COLORS.raised }}>
              <tr className="text-left text-xs uppercase tracking-wide font-data" style={{ color: COLORS.textMuted }}>
                <th className="px-5 py-3 font-medium">Time</th>
                <th className="px-5 py-3 font-medium">Symbol</th>
                <th className="px-5 py-3 font-medium">Signal</th>
                <th className="px-5 py-3 font-medium">Price</th>
                <th className="px-5 py-3 font-medium">Strategy</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {history.map((s, i) => (
                <tr key={i} style={{ borderTop: `1px solid ${COLORS.border}` }}>
                  <td className="px-5 py-3 text-xs font-data" style={{ color: COLORS.textMuted }}>{s.time}</td>
                  <td className="px-5 py-3 font-semibold font-data" style={{ color: COLORS.textPrimary }}>{s.symbol}</td>
                  <td className="px-5 py-3"><SignalBadge type={s.type} confidence={s.confidence} /></td>
                  <td className="px-5 py-3 font-data" style={{ color: COLORS.textPrimary }}>${s.price}</td>
                  <td className="px-5 py-3 text-sm" style={{ color: COLORS.textMuted }}>{s.strategy}</td>
                  <td className="px-5 py-3">
                    <span className="text-xs px-2 py-0.5 rounded font-data" style={{ backgroundColor: s.sent ? COLORS.buySoft : COLORS.raised, color: s.sent ? COLORS.buy : COLORS.textMuted }}>
                      {s.sent ? 'Sent' : 'Pending'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StrategiesView() {
  const strategies = [
    { name: 'RSI + MACD Combo', active: true, winRate: 71.2, signals: 142, desc: 'Combines momentum oversold conditions with a MACD crossover confirmation.' },
    { name: 'EMA Golden Cross', active: true, winRate: 64.8, signals: 89, desc: 'Flags EMA50 / EMA200 crossovers for medium-term trend entries.' },
    { name: 'Bollinger Squeeze', active: false, winRate: 58.3, signals: 56, desc: 'Watches for volatility compression ahead of a breakout move.' },
    { name: 'ATR Volatility Breakout', active: true, winRate: 66.9, signals: 103, desc: 'Enters on high-volatility breakouts confirmed by rising volume.' },
  ];
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold font-data" style={{ color: COLORS.textPrimary }}>Strategies</h1>
        <button className="px-4 py-2 rounded-lg text-sm font-semibold focus:outline-none focus:ring-2 font-data" style={{ backgroundColor: COLORS.amber, color: COLORS.void, '--tw-ring-color': COLORS.amber }}>+ New Strategy</button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {strategies.map((s, i) => (
          <div key={i} className="rounded-xl p-5" style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold font-data" style={{ color: COLORS.textPrimary }}>{s.name}</h3>
                <p className="text-sm mt-1" style={{ color: COLORS.textMuted }}>{s.desc}</p>
              </div>
              <Toggle active={s.active} />
            </div>
            <div className="flex gap-6 mt-4 pt-4" style={{ borderTop: `1px solid ${COLORS.border}` }}>
              <div>
                <div className="text-xs font-data" style={{ color: COLORS.textMuted }}>Win Rate</div>
                <div className="font-semibold font-data" style={{ color: COLORS.buy }}>{s.winRate}%</div>
              </div>
              <div>
                <div className="text-xs font-data" style={{ color: COLORS.textMuted }}>Signals (30d)</div>
                <div className="font-semibold font-data" style={{ color: COLORS.textPrimary }}>{s.signals}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/*  App shell                                                              */
/* ---------------------------------------------------------------------- */
export default function TradingDashboard() {
  const [activeView, setActiveView] = useState('dashboard');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const symbols = useMemo(() => SYMBOLS_BASE.map(buildSymbolData), []);
  const livePrices = useLiveTicker(symbols);

  const goToChart = (idx) => { setSelectedIdx(idx); setActiveView('chart'); };

  return (
    <div className="flex font-body" style={{ backgroundColor: COLORS.void, color: COLORS.textPrimary, height: '100vh', minHeight: '680px' }}>
      <GlobalStyles />
      <Sidebar activeView={activeView} setActiveView={setActiveView} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar />
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          {activeView === 'dashboard' && <DashboardView symbols={symbols} livePrices={livePrices} onSelectSymbol={goToChart} />}
          {activeView === 'chart' && <ChartView symbol={symbols[selectedIdx]} livePrice={livePrices[symbols[selectedIdx].ticker]} />}
          {activeView === 'signals' && <SignalsHistoryView symbols={symbols} />}
          {activeView === 'strategies' && <StrategiesView />}
        </main>
      </div>
    </div>
  );
}
