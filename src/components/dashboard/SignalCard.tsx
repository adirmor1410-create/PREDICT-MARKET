import React from 'react';
import { SignalResult } from '../../types/market';
import { Shield, Target, ArrowUpRight, ArrowDownRight, Minus, CheckCircle2, Bell, ChevronLeft, HelpCircle } from 'lucide-react';

interface SignalCardProps {
  signal: SignalResult;
  onOpenChart: (symbolId: string) => void;
  onSetAlert?: (signal: SignalResult) => void;
  onOpenGuide?: (indicatorId?: string) => void;
}

export const SignalCard: React.FC<SignalCardProps> = ({
  signal,
  onOpenChart,
  onSetAlert,
  onOpenGuide
}) => {
  const isBuy = signal.signalType === 'BUY';
  const isSell = signal.signalType === 'SELL';

  const stopLossDistancePct = signal.priceAtSignal > 0
    ? Math.abs(((signal.suggestedStopLoss - signal.priceAtSignal) / signal.priceAtSignal) * 100).toFixed(2)
    : '1.5';

  const takeProfitDistancePct = signal.priceAtSignal > 0
    ? Math.abs(((signal.suggestedTakeProfit1 - signal.priceAtSignal) / signal.priceAtSignal) * 100).toFixed(2)
    : '2.5';

  return (
    <div
      className={`p-6 rounded-2xl border transition-all duration-200 ${
        isBuy
          ? 'bg-gradient-to-b from-[#101F22] to-[#12192B] border-emerald-500/40 hover:border-emerald-400 shadow-xl shadow-emerald-950/20'
          : isSell
          ? 'bg-gradient-to-b from-[#221217] to-[#12192B] border-rose-500/40 hover:border-rose-400 shadow-xl shadow-rose-950/20'
          : 'bg-[#12192B] border-[#1F2C45] hover:border-slate-600 shadow-lg'
      }`}
    >
      {/* Top Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="font-mono text-lg sm:text-xl font-extrabold text-white">{signal.ticker}</div>
          <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">
            {signal.timeframe}
          </span>
        </div>

        {/* Signal Badge - Large */}
        <div className="flex items-center gap-2">
          <span
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold font-mono tracking-wider shadow-md ${
              isBuy
                ? 'bg-emerald-500 text-slate-950 shadow-emerald-500/30'
                : isSell
                ? 'bg-rose-500 text-white shadow-rose-500/30'
                : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
            }`}
          >
            {isBuy ? <ArrowUpRight className="w-4 h-4" /> : isSell ? <ArrowDownRight className="w-4 h-4" /> : <Minus className="w-4 h-4" />}
            {signal.signalType}
          </span>
        </div>
      </div>

      {/* Confidence Score Bar */}
      <div className="mb-4 bg-[#0A0E18] p-3.5 rounded-xl border border-[#1A2338]">
        <div className="flex justify-between items-center text-xs sm:text-sm mb-2">
          <span className="text-slate-300 font-semibold">ציון ביטחון המנוע:</span>
          <span className="font-mono font-extrabold text-white text-base">{signal.confidenceScore}%</span>
        </div>
        <div className="w-full h-3 rounded-full bg-[#1A253D] overflow-hidden">
          <div
            className={`h-full transition-all duration-500 ${
              isBuy
                ? 'bg-gradient-to-r from-emerald-600 to-emerald-400'
                : isSell
                ? 'bg-gradient-to-r from-rose-600 to-rose-400'
                : 'bg-amber-400'
            }`}
            style={{ width: `${signal.confidenceScore}%` }}
          />
        </div>
      </div>

      {/* Strategy Name */}
      <div className="text-xs sm:text-sm text-slate-300 font-medium mb-3 flex items-center justify-between border-b border-slate-800 pb-2.5">
        <span className="text-slate-400">אסטרטגיה:</span>
        <span className="text-emerald-400 font-bold">{signal.strategyName}</span>
      </div>

      {/* Transparent Technical Reasons */}
      <div className="mb-4 bg-[#0A0E18] p-3.5 rounded-xl border border-[#1A2338]">
        <div className="text-xs font-bold text-slate-300 mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>נימוקי כניסה טכניים:</span>
          </div>
          {onOpenGuide && (
            <button
              onClick={() => onOpenGuide()}
              className="text-xs text-emerald-400/90 hover:text-emerald-300 font-semibold flex items-center gap-1 transition-colors"
              title="לחץ להסבר על אינדיקטורים"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>מה זה אומר?</span>
            </button>
          )}
        </div>
        <ul className="space-y-1.5">
          {signal.reasons.slice(0, 3).map((reason, idx) => (
            <li key={idx} className="text-xs text-slate-300 flex items-start gap-2 leading-relaxed">
              <span className="text-emerald-400 mt-0.5 font-bold">•</span>
              <span>{reason}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Risk Management / Suggested SL & TP */}
      <div className="grid grid-cols-3 gap-2.5 mb-4 bg-[#0A0E18] p-3 rounded-xl border border-[#1A2338] text-center font-mono">
        <div>
          <div className="text-[11px] text-slate-400 mb-0.5">כניסה</div>
          <div className="text-xs sm:text-sm font-bold text-white">${signal.priceAtSignal.toLocaleString()}</div>
        </div>
        <div className="bg-rose-500/10 p-1.5 rounded-lg border border-rose-500/20">
          <div className="text-[11px] text-rose-400 font-bold flex items-center justify-center gap-1 mb-0.5">
            <Shield className="w-3 h-3" />
            Stop Loss
          </div>
          <div className="text-xs sm:text-sm font-bold text-rose-400">${signal.suggestedStopLoss.toLocaleString()}</div>
          <div className="text-[10px] text-rose-300/70 font-semibold">(-{stopLossDistancePct}%)</div>
        </div>
        <div className="bg-emerald-500/10 p-1.5 rounded-lg border border-emerald-500/20">
          <div className="text-[11px] text-emerald-400 font-bold flex items-center justify-center gap-1 mb-0.5">
            <Target className="w-3 h-3" />
            Take Profit
          </div>
          <div className="text-xs sm:text-sm font-bold text-emerald-400">${signal.suggestedTakeProfit1.toLocaleString()}</div>
          <div className="text-[10px] text-emerald-300/70 font-semibold">(+{takeProfitDistancePct}%)</div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-2.5">
        <button
          onClick={() => onOpenChart(signal.symbolId)}
          className="flex-1 py-2.5 px-4 rounded-xl bg-[#1C2842] hover:bg-emerald-500 hover:text-slate-950 text-slate-200 text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 border border-slate-700 hover:border-emerald-400 shadow-sm"
        >
          <span>פתח גרף וניתוח</span>
          <ChevronLeft className="w-4 h-4" />
        </button>

        {onSetAlert && (
          <button
            onClick={() => onSetAlert(signal)}
            className="p-2.5 rounded-xl bg-[#1C2842] hover:bg-[#253659] text-slate-300 hover:text-white border border-slate-700 transition-colors shadow-sm"
            title="הגדר התראה על סימול זה"
          >
            <Bell className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
