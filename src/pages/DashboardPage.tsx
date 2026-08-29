import React, { useState } from 'react';
import { SignalResult, SymbolInfo } from '../types/market';
import { MarketOverviewCards } from '../components/dashboard/MarketOverviewCards';
import { WatchlistTable } from '../components/dashboard/WatchlistTable';
import { SignalCard } from '../components/dashboard/SignalCard';
import { Sparkles, ArrowRight, ShieldCheck, BookOpen, Layers, CheckCircle2, ChevronLeft } from 'lucide-react';

interface DashboardPageProps {
  symbols: SymbolInfo[];
  signals: SignalResult[];
  onSelectSymbol: (symbolId: string) => void;
  onSetAlert?: (signal: SignalResult) => void;
  onOpenGuide?: (indicatorId?: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  symbols,
  signals,
  onSelectSymbol,
  onSetAlert,
  onOpenGuide
}) => {
  const [dashboardView, setDashboardView] = useState<'both' | 'signals' | 'watchlist'>('both');
  const sortedSignals = [...signals].sort((a, b) => b.confidenceScore - a.confidenceScore);

  return (
    <div className="space-y-8">
      {/* Friendly Welcome & Quick Guide Hero Banner */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-[#121B2F] via-[#10182A] to-[#0E1524] border border-[#22324D] shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-0 w-96 h-96 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2 max-w-3xl">
            <div className="flex items-center gap-2">
              <span className="text-xs px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 font-extrabold border border-emerald-500/30 flex items-center gap-1.5 shadow-sm">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                מערכת תמיכת החלטות מתקדמת
              </span>
              <span className="text-xs text-slate-400 font-mono">Decision Support Engine</span>
            </div>
            
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              פלטפורמת ניתוח שוק וסיגנלים למסחר
            </h1>
            
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed font-medium">
              ניתוח טכני אובייקטיבי בזמן אמת על קריפטו, מניות ומט"ח. המערכת מחשבת מגוון אינדיקטורים, מפיקה סיגנלי BUY/SELL ברורים ומציעה יעדי Stop Loss ו-Take Profit להגנת ההון.
            </p>
          </div>

          <div className="flex items-center gap-3 w-full lg:w-auto">
            {onOpenGuide && (
              <button
                onClick={() => onOpenGuide()}
                className="w-full lg:w-auto px-5 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 text-sm font-extrabold shadow-xl shadow-emerald-500/20 transition-all flex items-center justify-center gap-2.5 hover:scale-105 active:scale-95"
              >
                <BookOpen className="w-5 h-5 text-slate-950" />
                <span>מדריך אינדיקטורים והסברים</span>
              </button>
            )}
          </div>
        </div>

        {/* 3 Friendly Quick Steps */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mt-6 pt-6 border-t border-[#1E293F]/80">
          <div className="flex items-center gap-3 bg-[#0A0E18]/80 p-3.5 rounded-2xl border border-slate-800/80">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-sm font-extrabold flex-shrink-0">
              1
            </div>
            <span className="text-xs sm:text-sm text-slate-200">
              עקוב אחר <strong>סיגנלי BUY/SELL</strong> עם ציון ביטחון ונימוקים
            </span>
          </div>

          <div className="flex items-center gap-3 bg-[#0A0E18]/80 p-3.5 rounded-2xl border border-slate-800/80">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-sm font-extrabold flex-shrink-0">
              2
            </div>
            <span className="text-xs sm:text-sm text-slate-200">
              נתח <strong>בגרף נרות יפניים</strong> עם שכבות EMA, בולינג'ר ו-RSI
            </span>
          </div>

          <div className="flex items-center gap-3 bg-[#0A0E18]/80 p-3.5 rounded-2xl border border-slate-800/80">
            <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center text-sm font-extrabold flex-shrink-0">
              3
            </div>
            <span className="text-xs sm:text-sm text-slate-200">
              הגדר <strong>Stop Loss דינמי</strong> ויעדי רווח לפי יחס סיכוי/סיכון
            </span>
          </div>
        </div>
      </div>

      {/* Top KPI Metrics Cards */}
      <MarketOverviewCards symbols={symbols} signals={signals} />

      {/* Main Content Grid: Watchlist & Signals Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Watchlist Section (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-3 h-3 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500"></span>
              <h2 className="text-lg font-bold text-white">רשימת מעקב ומחירי שוק (Watchlist)</h2>
            </div>
            <span className="text-xs text-slate-400 font-mono">{symbols.length} נכסים במעקב</span>
          </div>

          <WatchlistTable
            symbols={symbols}
            signals={signals}
            onSelectSymbol={onSelectSymbol}
          />
        </div>

        {/* Live Signals Feed (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-5 h-5 text-emerald-400" />
              <h2 className="text-lg font-bold text-white">סיגנלים מובילים (AI Signals)</h2>
            </div>
            <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-xl border border-emerald-500/20">
              {signals.filter(s => s.confidenceScore >= 70).length} בעלי ביטחון גבוה
            </span>
          </div>

          <div className="space-y-4 max-h-[820px] overflow-y-auto pr-1">
            {sortedSignals.map((sig) => (
              <SignalCard
                key={sig.id}
                signal={sig}
                onOpenChart={onSelectSymbol}
                onSetAlert={onSetAlert}
                onOpenGuide={onOpenGuide}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
