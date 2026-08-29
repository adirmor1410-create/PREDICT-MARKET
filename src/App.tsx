import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  TrendingUp, TrendingDown, Minus, Bell, Search, Settings,
  LayoutDashboard, LineChart, History, SlidersHorizontal,
  Zap, Radio, Target, Activity, Check, BookOpen, PlayCircle, Shield,
  ArrowRight, X, AlertCircle, Play, Pause, RotateCcw, FastForward,
  Clock, Wallet, CheckCircle2, ChevronLeft, ChevronRight, Code, FileCode, Sparkles
} from 'lucide-react';
import { COLORS } from './lib/vantageTokens';
import { IndicatorsGuideModal } from './components/guide/IndicatorsGuideModal';
import { BacktestGuideModal } from './components/guide/BacktestGuideModal';
import { TradingChart } from './components/charts/TradingChart';
import { CustomScriptEditor } from './components/editor/CustomScriptEditor';

/* ---------------------------------------------------------------------- */
/*  Helper Functions & Calculation Engine                                 */
/* ---------------------------------------------------------------------- */
function generateCandles(count: number, endPrice: number, volatility: number, trendBias: number) {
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

function calculateEMA(values: number[], period: number) {
  const k = 2 / (period + 1);
  let ema = values[0];
  return values.map((v, i) => {
    ema = i === 0 ? v : v * k + ema * (1 - k);
    return ema;
  });
}

function calculateRSI(closes: number[], period: number = 14) {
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

function formatPrice(p: number) {
  if (p < 10) return p.toFixed(4);
  if (p < 1000) return p.toFixed(2);
  return p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

import { marketDataService } from './lib/marketDataService';
import { Candle, SymbolInfo } from './types/market';

function buildSymbolDataFromLive(sym: SymbolInfo, candles: Candle[]) {
  const closes = candles.map((c) => c.close);
  const ema20 = calculateEMA(closes, 20);
  const ema50 = calculateEMA(closes, 50);
  const rsiArr = calculateRSI(closes, 14);
  const lastRSI = rsiArr[rsiArr.length - 1] || 50;
  const lastClose = sym.price || (closes.length ? closes[closes.length - 1] : 100);
  const lastEma20 = ema20[ema20.length - 1];
  const lastEma50 = ema50[ema50.length - 1];

  let score = 0;
  const reasons: string[] = [];
  if (lastRSI < 35) { score += 1; reasons.push('RSI is approaching oversold territory'); }
  else if (lastRSI > 65) { score -= 1; reasons.push('RSI is approaching overbought territory'); }
  if (lastClose > lastEma20 && lastEma20 > lastEma50) { score += 1; reasons.push('Price holding above EMA20, confirming the uptrend'); }
  else if (lastClose < lastEma20 && lastEma20 < lastEma50) { score -= 1; reasons.push('Price under EMA20, confirming the downtrend'); }
  const recentVol = candles.slice(-5).reduce((a, c) => a + c.volume, 0) / 5;
  const priorVol = candles.slice(-20, -5).reduce((a, c) => a + c.volume, 0) / 15;
  if (recentVol > priorVol * 1.05) { score += score >= 0 ? 0.5 : -0.5; reasons.push('Volume running above its recent average'); }

  const confidence = Math.min(94, Math.max(28, Math.round(50 + score * 16)));
  const signal: 'BUY' | 'SELL' | 'HOLD' = score >= 1.25 ? 'BUY' : score <= -1.25 ? 'SELL' : 'HOLD';

  return {
    id: sym.id,
    ticker: sym.ticker.includes('/') ? sym.ticker : (sym.assetType === 'crypto' ? `${sym.ticker.replace('USDT', '')}/USDT` : sym.ticker),
    name: sym.nameHe || sym.name,
    assetType: sym.assetType.toUpperCase(),
    price: sym.price,
    change: sym.change24h,
    candles,
    closes,
    ema20,
    ema50,
    rsiArr,
    rsi: lastRSI,
    signal,
    confidence,
    reasons: reasons.length ? reasons.slice(0, 3) : ['Price consolidating within neutral bounds'],
    sparkline: sym.sparkline && sym.sparkline.length ? sym.sparkline : closes.slice(-20),
    stopLoss: (lastClose * (signal === 'SELL' ? 1.02 : 0.98)),
    takeProfit: (lastClose * (signal === 'SELL' ? 0.95 : 1.05)),
  };
}

type SymbolData = ReturnType<typeof buildSymbolDataFromLive>;

/* ---------------------------------------------------------------------- */
/*  Reusable Pieces & Badges                                              */
/* ---------------------------------------------------------------------- */
function SignalBadge({ type, confidence, large }: { type: 'BUY' | 'SELL' | 'HOLD'; confidence?: number; large?: boolean }) {
  const cfg = {
    BUY: { color: COLORS.buy, bg: COLORS.buySoft, Icon: TrendingUp },
    SELL: { color: COLORS.sell, bg: COLORS.sellSoft, Icon: TrendingDown },
    HOLD: { color: COLORS.hold, bg: COLORS.holdSoft, Icon: Minus },
  }[type];
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg font-bold font-data ${large ? 'px-3.5 py-1.5 text-base' : 'px-2 py-1 text-xs'}`}
      style={{ backgroundColor: cfg.bg, color: cfg.color, border: `1px solid ${cfg.color}40` }}
    >
      <Icon size={large ? 18 : 12} />
      {type}{!large && confidence ? ` ${confidence}%` : ''}
    </span>
  );
}

function Sparkline({ data, color, width = 88, height = 28 }: { data: number[]; color: string; width?: number; height?: number }) {
  const max = Math.max(...data), min = Math.min(...data), range = max - min || 1;
  const points = data.map((v, i) => `${(i / (data.length - 1)) * width},${height - ((v - min) / range) * height}`).join(' ');
  return (
    <svg width={width} height={height}>
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function Toggle({ active, onToggle }: { active: boolean; onToggle?: () => void }) {
  return (
    <button
      type="button"
      dir="ltr"
      onClick={onToggle}
      className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none"
      style={{ backgroundColor: active ? COLORS.amber : COLORS.raised }}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
          active ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

function StatCard({ label, value, sub, positive, icon: Icon }: { label: string; value: any; sub: string; positive?: boolean; icon: any }) {
  return (
    <div className="rounded-xl p-5" style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}>
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs uppercase tracking-wider font-medium font-data" style={{ color: COLORS.textMuted }}>{label}</span>
        <Icon size={18} style={{ color: COLORS.amber }} />
      </div>
      <div className="text-2xl sm:text-3xl font-bold font-data" style={{ color: COLORS.textPrimary }}>{value}</div>
      <div className="text-xs mt-1.5 font-medium font-data" style={{ color: positive ? COLORS.buy : COLORS.textMuted }}>{sub}</div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/*  Candlestick, Volume & RSI SVG Charts                                  */
/* ---------------------------------------------------------------------- */
function CandlestickChart({
  candles,
  ema20,
  ema50,
  livePrice,
  width = 740,
  height = 280
}: {
  candles: any[];
  ema20?: number[];
  ema50?: number[];
  livePrice?: number;
  width?: number;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const padding = { top: 10, right: 60, bottom: 8 };
  const chartWidth = width - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  const allValues = [...candles.flatMap((c) => [c.high, c.low]), livePrice].filter(Boolean) as number[];
  const maxPrice = Math.max(...allValues), minPrice = Math.min(...allValues);
  const range = (maxPrice - minPrice) || 1;
  const step = chartWidth / candles.length;
  const bodyWidth = Math.max(step * 0.6, 2);

  const yScale = (p: number) => padding.top + chartHeight - ((p - minPrice) / range) * chartHeight;
  const xScale = (i: number) => i * step + step / 2;
  const hovered = candles[hoverIdx ?? candles.length - 1];

  return (
    <div className="relative">
      <div className="flex gap-4 text-xs font-data mb-2.5" style={{ color: COLORS.textMuted }}>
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
      <div className="flex items-center gap-4 mt-2 text-xs font-data" style={{ color: COLORS.textMuted }}>
        <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 inline-block" style={{ backgroundColor: COLORS.amber }} /> EMA 20</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 inline-block" style={{ backgroundColor: COLORS.cyan }} /> EMA 50</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 inline-block border-t border-dashed" style={{ borderColor: COLORS.textMuted }} /> Live price</span>
      </div>
    </div>
  );
}

function VolumeChart({ candles, width = 740, height = 46 }: { candles: any[]; width?: number; height?: number }) {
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

function RSIPanel({ data, width = 740, height = 64 }: { data: number[]; width?: number; height?: number }) {
  const step = width / (data.length - 1);
  const y = (v: number) => height - (v / 100) * height;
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
/*  Sidebar & TopBar                                                      */
/* ---------------------------------------------------------------------- */
function Sidebar({ activeView, setActiveView }: { activeView: string; setActiveView: (v: string) => void }) {
  const items = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'chart', label: 'Charts', icon: LineChart },
    { id: 'signals', label: 'Signals History', icon: History },
    { id: 'strategies', label: 'Strategies', icon: SlidersHorizontal },
    { id: 'backtest', label: 'Backtest Studio', icon: PlayCircle },
    { id: 'editor', label: 'Code Studio (Pine)', icon: Code },
    { id: 'alerts', label: 'Alerts Hub', icon: Bell },
  ];
  return (
    <aside className="w-16 md:w-60 shrink-0 flex flex-col" style={{ backgroundColor: COLORS.surface, borderRight: `1px solid ${COLORS.border}` }}>
      <div className="h-16 flex items-center gap-3 px-4 md:px-5" style={{ borderBottom: `1px solid ${COLORS.border}` }}>
        <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 font-extrabold" style={{ backgroundColor: COLORS.amber, color: COLORS.void }}>
          <Zap size={18} />
        </div>
        <span className="hidden md:inline font-extrabold tracking-widest text-sm font-data" style={{ color: COLORS.textPrimary }}>VANTAGE</span>
      </div>
      <nav className="flex-1 py-4 px-2 md:px-3 space-y-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveView(item.id)}
              className="w-full flex items-center justify-center md:justify-start gap-3 px-0 md:px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors focus:outline-none"
              style={{
                backgroundColor: active ? 'rgba(255,159,10,0.12)' : 'transparent',
                color: active ? COLORS.amber : COLORS.textMuted,
                border: active ? `1px solid ${COLORS.amber}40` : '1px solid transparent'
              }}
            >
              <Icon size={18} />
              <span className="hidden md:inline">{item.label}</span>
            </button>
          );
        })}
      </nav>
      <div className="p-4" style={{ borderTop: `1px solid ${COLORS.border}` }}>
        <div className="flex items-center justify-center md:justify-start gap-2 text-xs font-data" style={{ color: COLORS.textMuted }}>
          <span className="w-2.5 h-2.5 rounded-full live-dot" style={{ backgroundColor: COLORS.buy }} />
          <span className="hidden md:inline font-medium">Live · Connected</span>
        </div>
      </div>
    </aside>
  );
}

interface NotificationItem {
  id: string;
  symbol: string;
  signalType: 'BUY' | 'SELL';
  confidence: number;
  message: string;
  time: string;
  read: boolean;
}

function TopBar({
  onOpenGuide,
  onNavigateToAlerts,
  onSelectSymbolByTicker,
}: {
  onOpenGuide: () => void;
  onNavigateToAlerts: () => void;
  onSelectSymbolByTicker: (ticker: string) => void;
}) {
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: '1',
      symbol: 'BTC/USDT',
      signalType: 'BUY',
      confidence: 92,
      message: 'סיגנל קנייה חזק: RSI ביציאה ממכירת יתר ומחיר מעל EMA20',
      time: 'לפני 3 דקות',
      read: false,
    },
    {
      id: '2',
      symbol: 'NVDA',
      signalType: 'BUY',
      confidence: 88,
      message: 'פריצת מומנטום: מחזור מסחר גבוה ב-40% מעל הממוצע',
      time: 'לפני 15 דקות',
      read: false,
    },
    {
      id: '3',
      symbol: 'ETH/USDT',
      signalType: 'SELL',
      confidence: 76,
      message: 'חציית מומנטום מטה: שבירת קו EMA 20',
      time: 'לפני 32 דקות',
      read: false,
    },
    {
      id: '4',
      symbol: 'SOL/USDT',
      signalType: 'BUY',
      confidence: 84,
      message: 'פריצה מעל רמת התנגדות 155$',
      time: 'לפני שעה',
      read: true,
    }
  ]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const markAllRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const handleNotificationClick = (notif: NotificationItem) => {
    setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, read: true } : n));
    setIsNotifOpen(false);
    onSelectSymbolByTicker(notif.symbol);
  };

  return (
    <header className="h-16 flex items-center justify-between px-4 md:px-6 shrink-0 relative" style={{ borderBottom: `1px solid ${COLORS.border}`, backgroundColor: COLORS.void }}>
      <div className="relative w-44 sm:w-64 md:w-80">
        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: COLORS.textMuted }} />
        <input
          placeholder="Search symbol…"
          className="w-full rounded-xl pl-10 pr-3.5 py-2 text-xs sm:text-sm focus:outline-none font-data"
          style={{ backgroundColor: COLORS.raised, border: `1px solid ${COLORS.border}`, color: COLORS.textPrimary }}
        />
      </div>

      <div className="flex items-center gap-3 relative">
        <button
          onClick={onOpenGuide}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all font-heebo"
          style={{
            backgroundColor: 'rgba(255,159,10,0.15)',
            color: COLORS.amber,
            border: `1px solid ${COLORS.amber}50`
          }}
        >
          <BookOpen size={16} />
          <span className="hidden sm:inline">מדריך אינדיקטורים</span>
        </button>

        {/* Bell Icon & Dropdown Container */}
        <div className="relative">
          <button
            onClick={() => setIsNotifOpen(!isNotifOpen)}
            className="relative p-2 rounded-xl transition-colors hover:brightness-125 focus:outline-none"
            style={{
              backgroundColor: isNotifOpen ? 'rgba(255,159,10,0.15)' : COLORS.raised,
              color: isNotifOpen ? COLORS.amber : COLORS.textMuted,
              border: `1px solid ${isNotifOpen ? COLORS.amber + '60' : COLORS.border}`
            }}
            title="התראות מערכת וסיגנלים חיים"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span
                className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-[10px] flex items-center justify-center font-bold font-data animate-pulse"
                style={{ backgroundColor: COLORS.sell, color: COLORS.void }}
              >
                {unreadCount}
              </span>
            )}
          </button>

          {/* Notifications Dropdown Modal / Popover */}
          {isNotifOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setIsNotifOpen(false)}
              />
              <div
                dir="rtl"
                className="absolute top-12 left-0 w-80 sm:w-96 max-w-[calc(100vw-32px)] rounded-2xl shadow-2xl z-50 overflow-hidden font-heebo animate-in fade-in zoom-in-95 duration-150"
                style={{
                  backgroundColor: COLORS.surface,
                  border: `1px solid ${COLORS.border}`,
                  left: 0,
                  right: 'auto'
                }}
              >
                {/* Dropdown Header */}
                <div
                  className="p-4 flex items-center justify-between"
                  style={{ backgroundColor: COLORS.void, borderBottom: `1px solid ${COLORS.border}` }}
                >
                  <div className="flex items-center gap-2">
                    <Bell size={16} style={{ color: COLORS.amber }} />
                    <span className="font-bold text-sm font-heebo" style={{ color: COLORS.textPrimary }}>התראות וסיגנלים חיים</span>
                    {unreadCount > 0 && (
                      <span
                        className="px-2 py-0.5 rounded-full text-xs font-bold font-data"
                        style={{ backgroundColor: COLORS.sellSoft, color: COLORS.sell, border: `1px solid ${COLORS.sell}40` }}
                      >
                        {unreadCount} חדשות
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      onClick={markAllRead}
                      className="text-xs font-heebo hover:underline"
                      style={{ color: COLORS.amber }}
                    >
                      סמן הכל כנקרא
                    </button>
                  )}
                </div>

                {/* Notifications List */}
                <div className="max-h-[340px] overflow-y-auto divide-y divide-[#1F2533]">
                  {notifications.map((notif) => (
                    <div
                      key={notif.id}
                      onClick={() => handleNotificationClick(notif)}
                      className="p-3.5 hover:bg-[#181D28] cursor-pointer transition-colors flex items-start gap-3"
                      style={{ backgroundColor: notif.read ? 'transparent' : 'rgba(255,159,10,0.04)' }}
                    >
                      <div className="mt-1">
                        <SignalBadge type={notif.signalType} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1 mb-0.5">
                          <span className="font-bold text-xs font-data" style={{ color: COLORS.textPrimary }}>
                            {notif.symbol} ({notif.confidence}%)
                          </span>
                          <span className="text-[10px] font-heebo" style={{ color: COLORS.textMuted }}>
                            {notif.time}
                          </span>
                        </div>
                        <p className="text-xs font-heebo leading-relaxed" style={{ color: COLORS.textMuted }}>
                          {notif.message}
                        </p>
                      </div>
                      {!notif.read && (
                        <div className="w-2 h-2 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: COLORS.amber }} />
                      )}
                    </div>
                  ))}
                </div>

                {/* Dropdown Footer */}
                <div
                  className="p-3 text-center"
                  style={{ backgroundColor: COLORS.void, borderTop: `1px solid ${COLORS.border}` }}
                >
                  <button
                    onClick={() => {
                      setIsNotifOpen(false);
                      onNavigateToAlerts();
                    }}
                    className="w-full py-2 rounded-xl text-xs font-bold font-heebo transition-all flex items-center justify-center gap-1.5"
                    style={{ backgroundColor: COLORS.raised, color: COLORS.amber, border: `1px solid ${COLORS.border}` }}
                  >
                    <span>פתח מרכז התראות מלא (Alerts Hub)</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs font-data" style={{ background: `linear-gradient(135deg, ${COLORS.amber}, #C2670A)`, color: COLORS.void }}>
          AD
        </div>
      </div>
    </header>
  );
}

/* ---------------------------------------------------------------------- */
/*  Watchlist & Signal Cards                                              */
/* ---------------------------------------------------------------------- */
function WatchlistTable({ symbols, onSelect }: { symbols: SymbolData[]; onSelect: (idx: number) => void }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm min-w-[580px]">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wider font-data" style={{ color: COLORS.textMuted, borderBottom: `1px solid ${COLORS.border}` }}>
            <th className="pb-3 font-medium">Symbol</th>
            <th className="pb-3 font-medium">Price</th>
            <th className="pb-3 font-medium">24h</th>
            <th className="pb-3 font-medium">Trend</th>
            <th className="pb-3 font-medium">RSI</th>
            <th className="pb-3 font-medium">Signal</th>
          </tr>
        </thead>
        <tbody>
          {symbols.map((s, i) => (
            <tr
              key={s.ticker}
              onClick={() => onSelect(i)}
              className="cursor-pointer transition-colors hover:bg-[#181D26]"
              style={{ borderBottom: `1px solid ${COLORS.border}` }}
            >
              <td className="py-3.5">
                <div className="font-bold font-data" style={{ color: COLORS.textPrimary }}>{s.ticker}</div>
                <div className="text-xs" style={{ color: COLORS.textMuted }}>{s.name}</div>
              </td>
              <td className="py-3.5 font-data font-bold" style={{ color: COLORS.textPrimary }}>${formatPrice(s.price)}</td>
              <td className="py-3.5 font-data font-bold" style={{ color: s.change >= 0 ? COLORS.buy : COLORS.sell }}>
                {s.change >= 0 ? '+' : ''}{s.change.toFixed(2)}%
              </td>
              <td className="py-3.5"><Sparkline data={s.sparkline} color={s.change >= 0 ? COLORS.buy : COLORS.sell} /></td>
              <td className="py-3.5 font-data font-semibold" style={{ color: COLORS.textMuted }}>{s.rsi.toFixed(1)}</td>
              <td className="py-3.5"><SignalBadge type={s.signal} confidence={s.confidence} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SignalFeedCard({ signal }: { signal: { symbol: string; type: 'BUY' | 'SELL' | 'HOLD'; time: string; reason: string } }) {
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

function HeroSignal({ symbol, onOpen }: { symbol: SymbolData; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="w-full text-left rounded-2xl p-6 md:p-8 focus:outline-none transition-all hover:border-[#374151]"
      style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest mb-3 font-data" style={{ color: COLORS.textMuted }}>
            <span className="w-2 h-2 rounded-full live-dot" style={{ backgroundColor: COLORS.amber }} />
            Highest-confidence signal right now
          </div>
          <div className="flex flex-wrap items-baseline gap-3 md:gap-4">
            <span className="text-3xl md:text-5xl font-extrabold font-data" style={{ color: COLORS.textPrimary }}>{symbol.ticker}</span>
            <SignalBadge type={symbol.signal} confidence={symbol.confidence} large />
          </div>
          <p className="mt-3 text-sm md:text-base max-w-lg" style={{ color: COLORS.textMuted }}>{symbol.reasons[0]}</p>
        </div>
        <div className="text-left md:text-right">
          <div className="text-xs uppercase tracking-widest mb-1 font-data" style={{ color: COLORS.textMuted }}>Confidence Score</div>
          <div className="text-5xl md:text-6xl font-extrabold font-data phosphor-glow" style={{ color: COLORS.amber }}>
            {symbol.confidence}<span className="text-xl md:text-2xl">%</span>
          </div>
        </div>
      </div>
    </button>
  );
}

/* ---------------------------------------------------------------------- */
/*  Views (Dashboard, Chart, Signals History, Strategies, Backtesting)    */
/* ---------------------------------------------------------------------- */
function DashboardView({ symbols, onSelectSymbol }: { symbols: SymbolData[]; onSelectSymbol: (idx: number) => void }) {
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
        <p className="text-sm mt-1" style={{ color: COLORS.textMuted }}>Real-time technical market overview &amp; signal summary</p>
      </div>

      <HeroSignal symbol={heroSymbol} onOpen={() => onSelectSymbol(symbols.indexOf(heroSymbol))} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Active Signals" value={activeSignals} sub="of 8 tracked" positive icon={Radio} />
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
          <WatchlistTable symbols={symbols} onSelect={onSelectSymbol} />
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

function SignalDetailPanel({ symbol }: { symbol: SymbolData }) {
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
          <div
            className="h-full rounded-full"
            style={{
              width: `${symbol.confidence}%`,
              backgroundColor: symbol.signal === 'BUY' ? COLORS.buy : symbol.signal === 'SELL' ? COLORS.sell : COLORS.hold
            }}
          />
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
        onClick={() => setAlertSet(!alertSet)}
        className="w-full py-2.5 rounded-lg font-semibold text-sm transition-colors font-data"
        style={{
          backgroundColor: alertSet ? COLORS.raised : COLORS.amber,
          color: alertSet ? COLORS.buy : COLORS.void,
          border: alertSet ? `1px solid ${COLORS.buy}40` : 'none'
        }}
      >
        {alertSet ? '✓ Alert Active' : 'Set Alert for This Symbol'}
      </button>
    </div>
  );
}

function ChartView({ symbol, onOpenGuide }: { symbol: SymbolData; onOpenGuide?: (id?: string) => void }) {
  const [timeframe, setTimeframe] = useState<any>('1h');
  const [candles, setCandles] = useState<Candle[]>(() => marketDataService.getCandles(symbol.id, timeframe));

  useEffect(() => {
    let isMounted = true;
    setCandles(marketDataService.getCandles(symbol.id, timeframe));

    marketDataService.fetchCandlesAsync(symbol.id, timeframe).then((live) => {
      if (isMounted && live && live.length > 0) {
        setCandles([...live]);
      }
    });

    const unsub = marketDataService.subscribeCandles((symId, tf, updatedCandles) => {
      if (isMounted && symId === symbol.id && tf === timeframe) {
        setCandles([...updatedCandles]);
      }
    });

    return () => {
      isMounted = false;
      unsub();
    };
  }, [symbol.id, timeframe]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold flex flex-wrap items-center gap-2 font-data" style={{ color: COLORS.textPrimary }}>
            {symbol.ticker}
            <span className="text-sm font-normal" style={{ color: COLORS.textMuted }}>{symbol.name}</span>
          </h1>
          <div className="flex items-baseline gap-3 mt-1">
            <span className="text-2xl md:text-3xl font-bold font-data phosphor-glow" style={{ color: COLORS.textPrimary }}>${formatPrice(symbol.price)}</span>
            <span className="font-data text-sm font-bold" style={{ color: symbol.change >= 0 ? COLORS.buy : COLORS.sell }}>
              {symbol.change >= 0 ? '+' : ''}{symbol.change}%
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 h-[580px]">
          <TradingChart
            candles={candles}
            ticker={symbol.ticker}
            timeframe={timeframe}
            onTimeframeChange={setTimeframe}
            currentPrice={symbol.price}
            onOpenGuide={onOpenGuide}
          />
        </div>
        <SignalDetailPanel symbol={symbol} />
      </div>
    </div>
  );
}

function SignalsHistoryView({ symbols }: { symbols: SymbolData[] }) {
  const strategyNames = ['RSI + MACD Combo', 'EMA Golden Cross', 'ATR Volatility Breakout', 'Bollinger Squeeze'];
  const history = useMemo(() => Array.from({ length: 14 }).map((_, i) => {
    const s = symbols[i % symbols.length];
    const type = (['BUY', 'SELL', 'HOLD'] as const)[Math.floor(Math.random() * 3)];
    const d = new Date(Date.now() - i * 3600000 * (Math.random() * 4 + 1));
    return {
      time: d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
      symbol: s.ticker, type, confidence: Math.round(45 + Math.random() * 48),
      price: formatPrice(s.price), strategy: strategyNames[i % strategyNames.length],
      sent: Math.random() > 0.15,
    };
  }), [symbols]);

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
                  <td className="px-5 py-3 font-data font-bold" style={{ color: COLORS.textPrimary }}>${s.price}</td>
                  <td className="px-5 py-3 text-sm" style={{ color: COLORS.textMuted }}>{s.strategy}</td>
                  <td className="px-5 py-3">
                    <span className="text-xs px-2 py-0.5 rounded font-data font-semibold" style={{ backgroundColor: s.sent ? COLORS.buySoft : COLORS.raised, color: s.sent ? COLORS.buy : COLORS.textMuted }}>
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
  const [strategies, setStrategies] = useState([
    { id: 1, name: 'RSI + MACD Combo', active: true, winRate: 71.2, signals: 142, desc: 'Combines momentum oversold conditions with a MACD crossover confirmation.' },
    { id: 2, name: 'EMA Golden Cross', active: true, winRate: 64.8, signals: 89, desc: 'Flags EMA50 / EMA200 crossovers for medium-term trend entries.' },
    { id: 3, name: 'Bollinger Squeeze', active: false, winRate: 58.3, signals: 56, desc: 'Watches for volatility compression ahead of a breakout move.' },
    { id: 4, name: 'ATR Volatility Breakout', active: true, winRate: 66.9, signals: 103, desc: 'Enters on high-volatility breakouts confirmed by rising volume.' },
  ]);

  const toggleStrategy = (id: number) => {
    setStrategies(prev => prev.map(s => s.id === id ? { ...s, active: !s.active } : s));
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold font-data" style={{ color: COLORS.textPrimary }}>Strategies</h1>
          <p className="text-sm mt-1" style={{ color: COLORS.textMuted }}>Strategy Engine &amp; Multi-Condition Scoring</p>
        </div>
        <button
          className="px-4 py-2 rounded-lg text-sm font-semibold font-data"
          style={{ backgroundColor: COLORS.amber, color: COLORS.void }}
        >
          + New Strategy
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {strategies.map((s) => (
          <div key={s.id} className="rounded-xl p-5" style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold font-data" style={{ color: COLORS.textPrimary }}>{s.name}</h3>
                <p className="text-sm mt-1" style={{ color: COLORS.textMuted }}>{s.desc}</p>
              </div>
              <Toggle active={s.active} onToggle={() => toggleStrategy(s.id)} />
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

function BacktestView({ symbols }: { symbols: SymbolData[] }) {
  const [selectedTicker, setSelectedTicker] = useState(symbols[0].ticker);
  const [selectedStrategy, setSelectedStrategy] = useState('RSI + MACD Combo');
  const [initialCapital, setInitialCapital] = useState(10000);
  const [isGuideModalOpen, setIsGuideModalOpen] = useState(false);

  // Playback & Replay States
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1); // 1x, 2x, 4x

  const selectedSymbol = symbols.find(s => s.ticker === selectedTicker) || symbols[0];

  // Generate realistic chronological timeline using real symbol candles
  const timeline = useMemo(() => {
    const candles = marketDataService.getCandles(selectedSymbol.id, '1h');
    const posSize = initialCapital * 0.25; // 25% of portfolio per trade
    let runningCapital = initialCapital;
    let peakCapital = initialCapital;
    let maxDrawdown = 0;
    let inPosition = false;
    let entryPrice = 0;
    let entryDate = '';
    let entryIdx = 0;
    let tradeIndex = 1;
    const closedTrades: any[] = [];
    const steps = [];

    const closes = candles.map(c => c.close);
    const rsiArr = calculateRSI(closes, 14);
    const ema20 = calculateEMA(closes, 20);
    const ema50 = calculateEMA(closes, 50);

    const startIndex = Math.max(0, candles.length - 30);
    const selectedCandles = candles.slice(startIndex);

    for (let i = 0; i < selectedCandles.length; i++) {
      const globalIdx = startIndex + i;
      const candle = selectedCandles[i];
      const d = new Date(candle.time * 1000);
      const dateStr = d.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const stepPrice = candle.close;
      const rsi = rsiArr[globalIdx] || 50;
      const e20 = ema20[globalIdx] || stepPrice;
      const e50 = ema50[globalIdx] || stepPrice;

      let action: 'BUY' | 'SELL' | 'HOLD' | 'TAKE_PROFIT' | 'STOP_LOSS' = 'HOLD';
      let actionType: 'BUY' | 'SELL' | 'HOLD' = 'HOLD';
      let reason = 'עוקב אחר התנהגות השוק (אין איתות פעיל)';
      let tradeRecord = null;

      // Strategy Buy Condition
      const isBuy = (selectedStrategy.includes('RSI') && rsi < 36 && stepPrice > e20) ||
                    (selectedStrategy.includes('EMA') && e20 > e50 && stepPrice > e20) ||
                    (selectedStrategy.includes('Bollinger') && rsi < 38) ||
                    (rsi < 32);

      if (!inPosition && isBuy) {
        inPosition = true;
        entryPrice = stepPrice;
        entryDate = dateStr;
        entryIdx = i;
        action = 'BUY';
        actionType = 'BUY';
        reason = `⚡️ זוהה איתות קנייה (BUY): RSI נמוך (${rsi.toFixed(1)}) ברמת מכירת-יתר ומחיר מעל EMA 20. נפתחה פוזיציה ב-$${formatPrice(stepPrice)} בהיקף $${Math.round(posSize).toLocaleString()}`;
      } else if (inPosition) {
        const pnlPct = +(((stepPrice - entryPrice) / entryPrice) * 100).toFixed(2);
        const hitTP = pnlPct >= 3.6 || (rsi > 68);
        const hitSL = pnlPct <= -1.9;
        const timeExit = (i - entryIdx) >= 7;

        if (hitTP || hitSL || timeExit) {
          const isWin = pnlPct > 0;
          const pnlDollar = Math.round(posSize * (pnlPct / 100));
          runningCapital = Math.max(100, runningCapital + pnlDollar);

          action = isWin ? 'TAKE_PROFIT' : 'STOP_LOSS';
          actionType = 'SELL';
          reason = isWin
            ? `🎯 מימוש רווח (Take Profit): היעד הושג! פוזיציה נסגרה ב-$${formatPrice(stepPrice)} עם רווח נקי של +${pnlPct}% (+$${Math.abs(pnlDollar).toLocaleString()})`
            : `🛑 עצירת הפסד (Stop Loss): הגנה על הקרן! פוזיציה נסגרה ב-$${formatPrice(stepPrice)} עם הפסד מבוקר של ${pnlPct}% (-$${Math.abs(pnlDollar).toLocaleString()})`;

          tradeRecord = {
            id: `trade-${tradeIndex++}`,
            openDate: entryDate,
            closeDate: dateStr,
            type: 'BUY',
            entryPrice: formatPrice(entryPrice),
            exitPrice: formatPrice(stepPrice),
            pnlPct,
            pnlDollar,
            isWin
          };
          closedTrades.push(tradeRecord);
          inPosition = false;
        } else {
          action = 'HOLD';
          reason = `🔄 פוזיציה פתוחה ברווח צף של ${pnlPct >= 0 ? '+' : ''}${pnlPct}% ($${Math.round(posSize * (pnlPct / 100)).toLocaleString()}). ממתין להגעה ליעד רווח`;
        }
      }

      // Track Peak & Drawdown
      if (runningCapital > peakCapital) peakCapital = runningCapital;
      const dd = +(((peakCapital - runningCapital) / peakCapital) * 100).toFixed(1);
      if (dd > maxDrawdown) maxDrawdown = dd;

      const totalWins = closedTrades.filter(t => t.isWin).length;
      const winRate = closedTrades.length > 0 ? +((totalWins / closedTrades.length) * 100).toFixed(1) : 0;
      const totalReturnPct = +(((runningCapital - initialCapital) / initialCapital) * 100).toFixed(1);
      const totalReturnDollar = runningCapital - initialCapital;

      steps.push({
        stepIndex: i,
        date: dateStr,
        price: stepPrice,
        rsi: Math.round(rsi),
        action,
        actionType,
        reason,
        equity: runningCapital,
        totalReturnPct,
        totalReturnDollar,
        winRate,
        totalTrades: closedTrades.length,
        winningTrades: totalWins,
        maxDrawdown: maxDrawdown,
        trade: tradeRecord,
        closedTradesSoFar: [...closedTrades]
      });
    }

    return steps.length > 0 ? steps : [{
      stepIndex: 0,
      date: new Date().toLocaleDateString('he-IL'),
      price: selectedSymbol.price,
      rsi: 50,
      action: 'HOLD' as const,
      actionType: 'HOLD' as const,
      reason: 'עוקב אחר התנהגות השוק',
      equity: initialCapital,
      totalReturnPct: 0,
      totalReturnDollar: 0,
      winRate: 0,
      totalTrades: 0,
      winningTrades: 0,
      maxDrawdown: 0,
      trade: null,
      closedTradesSoFar: []
    }];
  }, [selectedSymbol, selectedStrategy, initialCapital]);

  // Handle Playback Interval Timer
  useEffect(() => {
    let timer: any = null;
    if (isPlaying) {
      const intervalMs = Math.max(150, 900 / playbackSpeed);
      timer = setInterval(() => {
        setCurrentStep(prev => {
          if (prev >= timeline.length - 1) {
            setIsPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, intervalMs);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isPlaying, playbackSpeed, timeline.length]);

  // Reset current step when changing symbol or capital
  useEffect(() => {
    setCurrentStep(0);
    setIsPlaying(false);
  }, [selectedTicker, selectedStrategy, initialCapital]);

  const activeStepData = timeline[currentStep] || timeline[0];

  const handleTogglePlay = () => {
    if (currentStep >= timeline.length - 1) {
      setCurrentStep(0);
    }
    setIsPlaying(!isPlaying);
  };

  const handleReset = () => {
    setIsPlaying(false);
    setCurrentStep(0);
  };

  const handleStepForward = () => {
    setIsPlaying(false);
    setCurrentStep(prev => Math.min(timeline.length - 1, prev + 1));
  };

  const handleStepBackward = () => {
    setIsPlaying(false);
    setCurrentStep(prev => Math.max(0, prev - 1));
  };

  return (
    <div className="space-y-6 font-heebo">
      {/* Top Header & Explanation Banner */}
      <div
        className="p-5 sm:p-6 rounded-2xl space-y-3 relative overflow-hidden"
        style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span
                className="text-xs px-2.5 py-0.5 rounded-full font-heebo font-bold"
                style={{ backgroundColor: 'rgba(255,159,10,0.15)', color: COLORS.amber, border: `1px solid ${COLORS.amber}40` }}
              >
                LIVE STEP-BY-STEP REPLAY
              </span>
              <span className="text-xs font-data" style={{ color: COLORS.textMuted }}>Vectorized Simulation Studio</span>
            </div>
            <h1 className="text-2xl font-bold font-heebo" style={{ color: COLORS.textPrimary }}>
              סימולציית Backtest מונפשת בזמן אמת
            </h1>
            <p className="text-xs sm:text-sm mt-1 font-heebo max-w-2xl leading-relaxed" style={{ color: COLORS.textMuted }}>
              המערכת מריצה את האסטרטגיה שלב אחר שלב מתחילת התקופה ועד סופה. תוכל לראות בדיוק מה האלגוריתם עשה בכל תאריך, באילו שערים נפתחו ונסגרו עסקאות, וכיצד יתרת החשבון השתנתה לאורך זמן!
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsGuideModalOpen(true)}
              className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 font-heebo"
              style={{
                backgroundColor: 'rgba(255,159,10,0.15)',
                color: COLORS.amber,
                border: `1px solid ${COLORS.amber}50`
              }}
            >
              <BookOpen size={16} />
              <span>מה זה Backtest? (מדריך מקיף ומושגים)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Playback & Controls Dashboard */}
      <div
        className="p-5 rounded-2xl space-y-4 font-heebo shadow-xl"
        style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}
      >
        {/* Row 1: Selectors & Settings */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4" style={{ borderBottom: `1px solid ${COLORS.border}` }}>
          <div className="flex flex-wrap items-center gap-3.5">
            {/* Asset selector */}
            <div>
              <label className="block text-[11px] font-heebo mb-1 font-bold" style={{ color: COLORS.textMuted }}>נכס לבדיקה</label>
              <select
                value={selectedTicker}
                onChange={(e) => setSelectedTicker(e.target.value)}
                className="rounded-lg px-3 py-1.5 text-xs font-bold font-data focus:outline-none cursor-pointer"
                style={{ backgroundColor: COLORS.raised, border: `1px solid ${COLORS.border}`, color: COLORS.textPrimary }}
              >
                {symbols.map(s => (
                  <option key={s.ticker} value={s.ticker}>{s.ticker} ({s.name})</option>
                ))}
              </select>
            </div>

            {/* Strategy selector */}
            <div>
              <label className="block text-[11px] font-heebo mb-1 font-bold" style={{ color: COLORS.textMuted }}>אסטרטגיה</label>
              <select
                value={selectedStrategy}
                onChange={(e) => setSelectedStrategy(e.target.value)}
                className="rounded-lg px-3 py-1.5 text-xs font-bold font-heebo focus:outline-none cursor-pointer"
                style={{ backgroundColor: COLORS.raised, border: `1px solid ${COLORS.border}`, color: COLORS.textPrimary }}
              >
                <option value="RSI + MACD Combo">RSI + MACD Combo (מומנטום והיפוך)</option>
                <option value="EMA Golden Cross">EMA Golden Cross (חציית ממוצעים)</option>
                <option value="Bollinger Squeeze">Bollinger Squeeze (דחיסת תנודתיות)</option>
                <option value="ATR Volatility Breakout">ATR Volatility Breakout (פריצת תנודתיות)</option>
              </select>
            </div>

            {/* Initial Capital */}
            <div>
              <label className="block text-[11px] font-heebo mb-1 font-bold" style={{ color: COLORS.textMuted }}>סכום התחלתי ($)</label>
              <input
                type="number"
                value={initialCapital}
                onChange={(e) => setInitialCapital(Math.max(100, Number(e.target.value)))}
                className="w-28 rounded-lg px-3 py-1.5 text-xs font-bold font-data focus:outline-none"
                style={{ backgroundColor: COLORS.raised, border: `1px solid ${COLORS.border}`, color: COLORS.textPrimary }}
              />
            </div>
          </div>

          {/* Speed Selection */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-heebo ml-1 font-semibold" style={{ color: COLORS.textMuted }}>מהירות הרצה:</span>
            {[1, 2, 4].map(s => (
              <button
                key={s}
                onClick={() => setPlaybackSpeed(s)}
                className="px-2.5 py-1 text-xs font-data font-bold rounded-lg transition-all"
                style={{
                  backgroundColor: playbackSpeed === s ? COLORS.amber : COLORS.raised,
                  color: playbackSpeed === s ? COLORS.void : COLORS.textMuted,
                  border: `1px solid ${playbackSpeed === s ? COLORS.amber : COLORS.border}`
                }}
              >
                {s}x
              </button>
            ))}
          </div>
        </div>

        {/* Row 2: Playback Transport Controls & Progress Slider */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Play/Pause & Step Buttons */}
            <div className="flex items-center gap-2">
              <button
                onClick={handleTogglePlay}
                className="px-5 py-2.5 rounded-xl text-sm font-bold font-heebo flex items-center gap-2 transition-all hover:scale-105 shadow-lg"
                style={{ backgroundColor: COLORS.amber, color: COLORS.void }}
              >
                {isPlaying ? <Pause size={18} /> : <Play size={18} />}
                <span>{isPlaying ? 'השהה (Pause)' : currentStep >= timeline.length - 1 ? 'הרץ מחדש ▶' : 'נגן סימולציה מונפשת ▶'}</span>
              </button>

              <button
                onClick={handleReset}
                className="p-2.5 rounded-xl transition-colors hover:brightness-125"
                style={{ backgroundColor: COLORS.raised, color: COLORS.textMuted, border: `1px solid ${COLORS.border}` }}
                title="חזור ליום הראשון (Step 1)"
              >
                <RotateCcw size={16} />
              </button>

              <button
                onClick={handleStepBackward}
                disabled={currentStep <= 0}
                className="p-2.5 rounded-xl transition-colors disabled:opacity-40 hover:brightness-125"
                style={{ backgroundColor: COLORS.raised, color: COLORS.textMuted, border: `1px solid ${COLORS.border}` }}
                title="צעד אחד אחורה"
              >
                <ChevronRight size={16} />
              </button>

              <button
                onClick={handleStepForward}
                disabled={currentStep >= timeline.length - 1}
                className="p-2.5 rounded-xl transition-colors disabled:opacity-40 hover:brightness-125"
                style={{ backgroundColor: COLORS.raised, color: COLORS.textMuted, border: `1px solid ${COLORS.border}` }}
                title="צעד אחד קדימה"
              >
                <ChevronLeft size={16} />
              </button>
            </div>

            {/* Current Step Tracker Badge */}
            <div className="flex items-center gap-3 text-xs font-data">
              <span className="px-3 py-1.5 rounded-xl font-bold font-heebo" style={{ backgroundColor: COLORS.void, color: COLORS.textPrimary, border: `1px solid ${COLORS.border}` }}>
                שלב <strong>{currentStep + 1}</strong> מתוך <strong>{timeline.length}</strong> ({Math.round(((currentStep + 1) / timeline.length) * 100)}%)
              </span>
              <span className="font-semibold text-xs" style={{ color: COLORS.cyan }}>
                תאריך נבדק: {activeStepData.date}
              </span>
            </div>
          </div>

          {/* Timeline Scrubber Slider */}
          <div className="relative pt-1">
            <input
              type="range"
              min={0}
              max={timeline.length - 1}
              value={currentStep}
              onChange={(e) => {
                setIsPlaying(false);
                setCurrentStep(Number(e.target.value));
              }}
              className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-[#FF9F0A]"
              style={{ backgroundColor: COLORS.void }}
            />
            <div className="flex justify-between text-[10px] font-data pt-1" style={{ color: COLORS.textMuted }}>
              <span>{timeline[0].date} (התחלה)</span>
              <span>{timeline[timeline.length - 1].date} (סיום התקופה)</span>
            </div>
          </div>
        </div>
      </div>

      {/* HERO LIVE ACTION CARD - Showing What the Algo is Doing Right Now */}
      <div
        className="p-5 sm:p-6 rounded-2xl space-y-3 shadow-xl transition-all"
        style={{
          backgroundColor: activeStepData.actionType === 'BUY'
            ? 'rgba(46, 204, 143, 0.08)'
            : activeStepData.actionType === 'SELL'
            ? 'rgba(255, 84, 112, 0.08)'
            : COLORS.surface,
          border: `1px solid ${activeStepData.actionType === 'BUY' ? COLORS.buy + '60' : activeStepData.actionType === 'SELL' ? COLORS.sell + '60' : COLORS.border}`
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="relative flex h-3.5 w-3.5">
              <span
                className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
                style={{ backgroundColor: activeStepData.actionType === 'BUY' ? COLORS.buy : activeStepData.actionType === 'SELL' ? COLORS.sell : COLORS.amber }}
              ></span>
              <span
                className="relative inline-flex rounded-full h-3.5 w-3.5"
                style={{ backgroundColor: activeStepData.actionType === 'BUY' ? COLORS.buy : activeStepData.actionType === 'SELL' ? COLORS.sell : COLORS.amber }}
              ></span>
            </span>

            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase font-data tracking-wider" style={{ color: COLORS.textMuted }}>
                  פעולת האלגוריתם ברגע זה:
                </span>
                <span
                  className="px-2.5 py-0.5 rounded font-data font-extrabold text-xs"
                  style={{
                    backgroundColor: activeStepData.actionType === 'BUY' ? COLORS.buySoft : activeStepData.actionType === 'SELL' ? COLORS.sellSoft : COLORS.raised,
                    color: activeStepData.actionType === 'BUY' ? COLORS.buy : activeStepData.actionType === 'SELL' ? COLORS.sell : COLORS.textMuted
                  }}
                >
                  {activeStepData.action}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-bold font-heebo mt-1" style={{ color: COLORS.textPrimary }}>
                {activeStepData.reason}
              </h3>
            </div>
          </div>

          {/* Live Snapshot Balances */}
          <div className="flex items-center gap-3 self-end sm:self-center font-heebo">
            <div className="text-left">
              <div className="text-[11px] font-heebo" style={{ color: COLORS.textMuted }}>שער הנכס ברגע זה</div>
              <div className="text-lg font-bold font-data" style={{ color: COLORS.textPrimary }}>${formatPrice(activeStepData.price)}</div>
            </div>
            <div className="w-[1px] h-8" style={{ backgroundColor: COLORS.border }} />
            <div className="text-left">
              <div className="text-[11px] font-heebo" style={{ color: COLORS.textMuted }}>יתרת הון נוכחית</div>
              <div
                className="text-lg font-bold font-data"
                style={{ color: activeStepData.equity >= initialCapital ? COLORS.buy : COLORS.sell }}
              >
                ${activeStepData.equity.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Performance Cards - Updating in Real-time at Every Step */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 font-heebo">
        <StatCard
          label="תשואה נוכחית (Total Return)"
          value={`${activeStepData.totalReturnPct >= 0 ? '+' : ''}${activeStepData.totalReturnPct}%`}
          sub={`${activeStepData.totalReturnDollar >= 0 ? '+$' : '-$'}${Math.abs(activeStepData.totalReturnDollar).toLocaleString()} רווח נקי`}
          positive={activeStepData.totalReturnPct >= 0}
          icon={TrendingUp}
        />
        <StatCard
          label="אחוז הצלחה (Win Rate)"
          value={activeStepData.totalTrades > 0 ? `${activeStepData.winRate}%` : 'טרם נסגרו'}
          sub={`${activeStepData.winningTrades} מתוך ${activeStepData.totalTrades} עסקאות מנצחות`}
          positive={activeStepData.winRate >= 50}
          icon={Target}
        />
        <StatCard
          label="נסיגה מקסימלית (Drawdown)"
          value={`-${activeStepData.maxDrawdown}%`}
          sub="הפסד שיא עד שלב זה"
          icon={Shield}
        />
        <StatCard
          label="עסקאות שבוצעו (Trades)"
          value={`${activeStepData.totalTrades}`}
          sub={`יתרה: $${activeStepData.equity.toLocaleString()}`}
          positive
          icon={Wallet}
        />
      </div>

      {/* Equity Curve Chart - Filling Up Live */}
      <div className="rounded-xl p-5 font-heebo shadow-lg" style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-bold text-base font-heebo" style={{ color: COLORS.textPrimary }}>עקומת צמיחת ההון (Equity Curve)</h2>
            <p className="text-xs font-heebo mt-0.5" style={{ color: COLORS.textMuted }}>העמודות מתמלאות בזמן אמת ככל שהסימולציה מתקדמת לאורך הימים</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-data font-bold" style={{ color: COLORS.amber }}>
              יתרה בשלב {currentStep + 1}: ${activeStepData.equity.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="h-48 w-full flex items-end gap-1.5 pt-4">
          {timeline.map((pt, i) => {
            const min = Math.min(...timeline.map(e => e.equity));
            const max = Math.max(...timeline.map(e => e.equity));
            const h = Math.max(16, ((pt.equity - min) / (max - min || 1)) * 150);
            const isReached = i <= currentStep;
            const isCurrent = i === currentStep;

            return (
              <div
                key={i}
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentStep(i);
                }}
                className="flex-1 flex flex-col items-center gap-1 group relative cursor-pointer"
                title={`שלב ${i + 1}: ${pt.date} | יתרה: $${pt.equity.toLocaleString()}`}
              >
                <div
                  className={`w-full rounded-t transition-all ${
                    isCurrent
                      ? 'ring-2 ring-white scale-105 z-10'
                      : isReached
                      ? 'group-hover:brightness-125'
                      : 'opacity-20'
                  }`}
                  style={{
                    height: `${h}px`,
                    backgroundColor: isCurrent
                      ? '#FFFFFF'
                      : pt.equity >= initialCapital
                      ? COLORS.amber
                      : COLORS.sell
                  }}
                />
              </div>
            );
          })}
        </div>
        <div className="flex justify-between text-[11px] font-data pt-2" style={{ color: COLORS.textMuted, borderTop: `1px solid ${COLORS.border}` }}>
          <span>{timeline[0].date} (התחלה: ${initialCapital.toLocaleString()})</span>
          <span style={{ color: COLORS.amber }}>שלב פעיל: {activeStepData.date}</span>
          <span>{timeline[timeline.length - 1].date} (סיום)</span>
        </div>
      </div>

      {/* Live Trades Log Table - Revealing Trades as Replay Advances */}
      <div className="rounded-xl p-5 font-heebo shadow-lg" style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-bold text-base font-heebo" style={{ color: COLORS.textPrimary }}>יומן עסקאות שבוצעו בפועל (Trade Execution Log)</h2>
            <p className="text-xs font-heebo mt-0.5" style={{ color: COLORS.textMuted }}>
              מציג את העסקאות שהאלגוריתם ביצע עד שלב {currentStep + 1} (סה"כ {activeStepData.closedTradesSoFar.length} עסקאות שנסגרו)
            </p>
          </div>
        </div>

        {activeStepData.closedTradesSoFar.length === 0 ? (
          <div className="p-8 text-center rounded-xl font-heebo" style={{ backgroundColor: COLORS.void, color: COLORS.textMuted }}>
            <Clock size={24} className="mx-auto mb-2 opacity-50" />
            <p className="text-xs">עדיין לא נסגרו עסקאות בשלב זה. לחץ על ▶️ כדי לצפות באלגוריתם פותח וסוגר עסקאות לאורך הזמן!</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs font-heebo">
              <thead>
                <tr style={{ color: COLORS.textMuted, borderBottom: `1px solid ${COLORS.border}` }}>
                  <th className="pb-2.5 font-semibold">מספר</th>
                  <th className="pb-2.5 font-semibold">זמן כניסה</th>
                  <th className="pb-2.5 font-semibold">זמן יציאה</th>
                  <th className="pb-2.5 font-semibold">סוג</th>
                  <th className="pb-2.5 font-semibold">שער כניסה</th>
                  <th className="pb-2.5 font-semibold">שער יציאה</th>
                  <th className="pb-2.5 font-semibold">רווח / הפסד (%)</th>
                  <th className="pb-2.5 font-semibold">רווח נקי ($)</th>
                  <th className="pb-2.5 font-semibold">תוצאה</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2533]">
                {activeStepData.closedTradesSoFar.map((t, idx) => (
                  <tr
                    key={t.id}
                    className={`transition-colors ${idx === activeStepData.closedTradesSoFar.length - 1 ? 'bg-amber-500/10' : 'hover:bg-[#181D28]'}`}
                  >
                    <td className="py-3 font-data font-bold" style={{ color: COLORS.amber }}>#{idx + 1}</td>
                    <td className="py-3 font-data" style={{ color: COLORS.textMuted }}>{t.openDate}</td>
                    <td className="py-3 font-data" style={{ color: COLORS.textPrimary }}>{t.closeDate}</td>
                    <td className="py-3">
                      <span
                        className="px-2 py-0.5 rounded font-data font-bold text-[11px]"
                        style={{ backgroundColor: COLORS.buySoft, color: COLORS.buy }}
                      >
                        {t.type}
                      </span>
                    </td>
                    <td className="py-3 font-data" style={{ color: COLORS.textPrimary }}>${t.entryPrice}</td>
                    <td className="py-3 font-data" style={{ color: COLORS.textPrimary }}>${t.exitPrice}</td>
                    <td className="py-3 font-data font-bold" style={{ color: t.isWin ? COLORS.buy : COLORS.sell }}>
                      {t.pnlPct >= 0 ? '+' : ''}{t.pnlPct}%
                    </td>
                    <td className="py-3 font-data font-bold" style={{ color: t.isWin ? COLORS.buy : COLORS.sell }}>
                      {t.pnlDollar >= 0 ? '+$' : '-$'}{Math.abs(t.pnlDollar).toLocaleString()}
                    </td>
                    <td className="py-3">
                      <span
                        className="px-2.5 py-0.5 rounded-full font-heebo font-bold text-[11px]"
                        style={{
                          backgroundColor: t.isWin ? COLORS.buySoft : COLORS.sellSoft,
                          color: t.isWin ? COLORS.buy : COLORS.sell,
                          border: `1px solid ${t.isWin ? COLORS.buy : COLORS.sell}40`
                        }}
                      >
                        {t.isWin ? 'WIN ✓' : 'LOSS ✗'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Backtest Explanation Guide Modal */}
      <BacktestGuideModal
        isOpen={isGuideModalOpen}
        onClose={() => setIsGuideModalOpen(false)}
      />
    </div>
  );
}

function AlertsView({ symbols }: { symbols: SymbolData[] }) {
  const [alerts, setAlerts] = useState([
    { id: 1, symbol: 'BTC/USDT', strategy: 'RSI + MACD Combo', minConf: 75, channels: ['In-App', 'Telegram'], active: true },
    { id: 2, symbol: 'ETH/USDT', strategy: 'EMA Golden Cross', minConf: 70, channels: ['In-App'], active: true },
    { id: 3, symbol: 'NVDA', strategy: 'ATR Volatility Breakout', minConf: 80, channels: ['In-App', 'Telegram', 'Email'], active: false },
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold font-data" style={{ color: COLORS.textPrimary }}>Alerts Hub</h1>
          <p className="text-sm mt-1" style={{ color: COLORS.textMuted }}>Custom Alert Rules &amp; Real-Time Dispatch</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {alerts.map((a) => (
          <div key={a.id} className="rounded-xl p-5 space-y-3" style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}>
            <div className="flex items-center justify-between">
              <span className="font-bold font-data text-base" style={{ color: COLORS.textPrimary }}>{a.symbol}</span>
              <Toggle active={a.active} onToggle={() => setAlerts(prev => prev.map(item => item.id === a.id ? { ...item, active: !item.active } : item))} />
            </div>
            <div className="text-xs" style={{ color: COLORS.textMuted }}>{a.strategy}</div>
            <div className="text-xs font-data" style={{ color: COLORS.amber }}>Min Confidence: {a.minConf}%+</div>
            <div className="flex gap-1.5 pt-2" style={{ borderTop: `1px solid ${COLORS.border}` }}>
              {a.channels.map(ch => (
                <span key={ch} className="px-2 py-0.5 rounded text-[11px] font-data" style={{ backgroundColor: COLORS.raised, color: COLORS.textMuted }}>
                  {ch}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/*  App Root Shell                                                        */
/* ---------------------------------------------------------------------- */
export default function App() {
  const [activeView, setActiveView] = useState('dashboard');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [initialIndicatorId, setInitialIndicatorId] = useState<string | undefined>('ema');
  const [liveSymbols, setLiveSymbols] = useState<SymbolInfo[]>(() => marketDataService.getSymbols());

  useEffect(() => {
    const unsub = marketDataService.subscribePrices((updated) => {
      setLiveSymbols([...updated]);
    });
    return () => unsub();
  }, []);

  const symbols = useMemo(() => {
    return liveSymbols.map(sym => {
      const candles = marketDataService.getCandles(sym.id, '1h');
      return buildSymbolDataFromLive(sym, candles);
    });
  }, [liveSymbols]);

  const goToChart = (idx: number) => {
    setSelectedIdx(idx);
    setActiveView('chart');
  };

  const handleOpenGuide = (indicatorId?: string) => {
    if (indicatorId) setInitialIndicatorId(indicatorId);
    setIsGuideOpen(true);
  };

  return (
    <div
      className="flex font-body"
      style={{ backgroundColor: COLORS.void, color: COLORS.textPrimary, height: '100vh', minHeight: '680px' }}
    >
      <Sidebar activeView={activeView} setActiveView={setActiveView} />
      
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          onOpenGuide={() => handleOpenGuide('ema')}
          onNavigateToAlerts={() => setActiveView('alerts')}
          onSelectSymbolByTicker={(ticker) => {
            const idx = symbols.findIndex(s => s.ticker === ticker);
            if (idx !== -1) goToChart(idx);
          }}
        />
        
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          {activeView === 'dashboard' && <DashboardView symbols={symbols} onSelectSymbol={goToChart} />}
          {activeView === 'chart' && <ChartView symbol={symbols[selectedIdx]} onOpenGuide={handleOpenGuide} />}
          {activeView === 'signals' && <SignalsHistoryView symbols={symbols} />}
          {activeView === 'strategies' && <StrategiesView />}
          {activeView === 'backtest' && <BacktestView symbols={symbols} />}
          {activeView === 'editor' && (
            <CustomScriptEditor
              candles={marketDataService.getCandles(symbols[selectedIdx]?.id || 'sym-btcusdt', '1h')}
              ticker={symbols[selectedIdx]?.ticker || 'BTC/USDT'}
              onApplyCustomStrategy={(name) => {
                alert(`האסטרטגיה "${name}" קומפלה בהצלחה וזמינה כעת למסחר ול-Backtest!`);
                setActiveView('backtest');
              }}
            />
          )}
          {activeView === 'alerts' && <AlertsView symbols={symbols} />}
        </main>
      </div>

      <IndicatorsGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        initialIndicatorId={initialIndicatorId}
      />
    </div>
  );
}
export { App };
