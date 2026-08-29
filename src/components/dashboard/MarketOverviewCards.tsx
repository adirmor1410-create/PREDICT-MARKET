import React from 'react';
import { SignalResult, SymbolInfo } from '../../types/market';
import { TrendingUp, TrendingDown, Sparkles, Activity, Target, ShieldCheck } from 'lucide-react';

interface MarketOverviewCardsProps {
  symbols: SymbolInfo[];
  signals: SignalResult[];
}

export const MarketOverviewCards: React.FC<MarketOverviewCardsProps> = ({ symbols, signals }) => {
  const buySignals = signals.filter(s => s.signalType === 'BUY');
  const sellSignals = signals.filter(s => s.signalType === 'SELL');
  const holdSignals = signals.filter(s => s.signalType === 'HOLD');

  const topGainer = [...symbols].sort((a, b) => b.change24h - a.change24h)[0];
  const highestConfidenceSignal = [...signals].sort((a, b) => b.confidenceScore - a.confidenceScore)[0];

  const bullishSentimentPct = signals.length > 0
    ? Math.round((buySignals.length / signals.length) * 100)
    : 50;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
      {/* 1. Market Sentiment Card */}
      <div className="p-6 rounded-2xl bg-[#12192B] border border-[#1F2C45] shadow-xl relative overflow-hidden flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">סנטימנט שוק טכני</span>
            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
              <Activity className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-baseline gap-3 mb-3">
            <span className="text-3xl font-extrabold font-mono text-white tracking-tight">{bullishSentimentPct}%</span>
            <span className="text-xs font-extrabold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
              שוריות (Bullish)
            </span>
          </div>
        </div>

        <div>
          <div className="w-full h-2.5 rounded-full bg-[#1A253D] flex overflow-hidden">
            <div className="bg-emerald-500 h-full transition-all duration-300" style={{ width: `${bullishSentimentPct}%` }}></div>
            <div className="bg-rose-500 h-full transition-all duration-300" style={{ width: `${100 - bullishSentimentPct}%` }}></div>
          </div>
          <div className="flex justify-between text-xs font-mono font-semibold text-slate-400 mt-2.5">
            <span className="text-emerald-400">{buySignals.length} קנייה</span>
            <span className="text-amber-400">{holdSignals.length} ניטרלי</span>
            <span className="text-rose-400">{sellSignals.length} מכירה</span>
          </div>
        </div>
      </div>

      {/* 2. Top AI Signal Card */}
      <div className="p-6 rounded-2xl bg-[#12192B] border border-[#1F2C45] shadow-xl relative overflow-hidden flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">סיגנל הביטחון הגבוה ביותר</span>
            <div className="p-2 rounded-xl bg-blue-500/15 text-blue-400">
              <Sparkles className="w-5 h-5" />
            </div>
          </div>
          {highestConfidenceSignal ? (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-2xl font-extrabold text-white">{highestConfidenceSignal.ticker}</span>
                <span className={`px-2.5 py-1 rounded-xl text-xs font-extrabold font-mono ${
                  highestConfidenceSignal.signalType === 'BUY'
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                    : highestConfidenceSignal.signalType === 'SELL'
                    ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                }`}>
                  {highestConfidenceSignal.signalType}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
                <span>ציון ביטחון מנוע:</span>
                <span className="font-mono font-extrabold text-emerald-400 text-sm">{highestConfidenceSignal.confidenceScore}%</span>
              </div>
              <p className="text-xs text-slate-400 truncate mt-1">
                {highestConfidenceSignal.reasons[0]}
              </p>
            </div>
          ) : (
            <span className="text-xs text-slate-400">בחישוב...</span>
          )}
        </div>
      </div>

      {/* 3. Top Performer Card */}
      <div className="p-6 rounded-2xl bg-[#12192B] border border-[#1F2C45] shadow-xl flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">מוביל העליות (24h)</span>
            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          {topGainer && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-2xl font-extrabold text-white">{topGainer.ticker}</span>
                <span className="font-mono text-sm font-extrabold text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-xl border border-emerald-500/20">
                  +{topGainer.change24h}%
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>מחיר שוק:</span>
                <span className="font-mono text-slate-100 font-bold text-sm">
                  ${topGainer.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-1">
                {topGainer.nameHe || topGainer.name}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4. Risk Model Card */}
      <div className="p-6 rounded-2xl bg-[#12192B] border border-[#1F2C45] shadow-xl flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">מודל ניהול סיכונים</span>
            <div className="p-2 rounded-xl bg-purple-500/15 text-purple-400">
              <Target className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-bold text-slate-200">יחס סיכוי/סיכון</span>
            <span className="font-mono text-base font-extrabold text-purple-400">1:1.5 - 1:2.5</span>
          </div>
          <div className="text-xs text-slate-300 flex items-center justify-between mt-1">
            <span>Stop Loss דינמי:</span>
            <span className="font-mono text-slate-100 font-bold">1.5x ATR</span>
          </div>
          <div className="text-xs text-emerald-400/90 mt-2 flex items-center gap-1.5 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <span>הגנת הון מובנית בכל סיגנל</span>
          </div>
        </div>
      </div>
    </div>
  );
};
