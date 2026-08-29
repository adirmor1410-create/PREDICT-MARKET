import React from 'react';
import { IndicatorValues, SignalResult, SymbolInfo } from '../../types/market';
import { Activity, Gauge, TrendingUp, TrendingDown, Layers, ShieldCheck, HelpCircle } from 'lucide-react';

interface TechnicalSummaryProps {
  symbol: SymbolInfo;
  signal: SignalResult;
  indicators: IndicatorValues;
  onOpenGuide?: (indicatorId?: string) => void;
}

export const TechnicalSummary: React.FC<TechnicalSummaryProps> = ({
  symbol,
  signal,
  indicators,
  onOpenGuide
}) => {
  const rsi = indicators.rsi !== undefined ? Number(indicators.rsi.toFixed(1)) : 50;
  const isRsiOversold = rsi < 30;
  const isRsiOverbought = rsi > 70;

  const ema50 = indicators.ema50;
  const ema200 = indicators.ema200;
  const isUptrend = ema50 && ema200 ? ema50 > ema200 : true;

  const macd = indicators.macd || 0;
  const macdSignal = indicators.macdSignal || 0;
  const isMacdBullish = macd > macdSignal;

  return (
    <div className="rounded-2xl bg-[#12192B] border border-[#1F2C45] p-6 shadow-xl space-y-4">
      <div className="flex items-center justify-between border-b border-[#1E293F] pb-3.5">
        <div className="flex items-center gap-2.5">
          <Activity className="w-5 h-5 text-emerald-400" />
          <h3 className="font-extrabold text-white text-base">ניתוח אינדיקטורים בזמן אמת</h3>
        </div>
        {onOpenGuide && (
          <button
            onClick={() => onOpenGuide()}
            className="text-xs text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1.5 bg-emerald-500/10 px-3 py-1 rounded-xl border border-emerald-500/20 transition-all hover:scale-105"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>מדריך והסברים</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3.5">
        {/* RSI Meter */}
        <div
          onClick={() => onOpenGuide?.('rsi')}
          className="p-3.5 rounded-xl bg-[#0A0E18] border border-[#1A2338] hover:border-pink-500/40 cursor-pointer transition-all group"
          title="לחץ להסבר מפורט על RSI"
        >
          <div className="flex justify-between items-center text-xs mb-1.5">
            <div className="flex items-center gap-1">
              <span className="text-slate-300 font-bold group-hover:text-pink-400 transition-colors">RSI (14)</span>
              <HelpCircle className="w-3.5 h-3.5 text-slate-500 group-hover:text-pink-400" />
            </div>
            <span className={`font-mono font-extrabold text-sm ${
              isRsiOversold ? 'text-emerald-400' : isRsiOverbought ? 'text-rose-400' : 'text-slate-200'
            }`}>
              {rsi}
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[#1F293D] overflow-hidden flex">
            <div
              className={`h-full transition-all duration-300 ${
                isRsiOversold ? 'bg-emerald-500' : isRsiOverbought ? 'bg-rose-500' : 'bg-blue-500'
              }`}
              style={{ width: `${rsi}%` }}
            />
          </div>
          <div className="text-[11px] text-slate-400 mt-1.5 font-medium">
            {isRsiOversold ? 'מכירת יתר (Oversold)' : isRsiOverbought ? 'קניית יתר (Overbought)' : 'אזור ניטרלי (40-60)'}
          </div>
        </div>

        {/* MACD Trend */}
        <div
          onClick={() => onOpenGuide?.('macd')}
          className="p-3.5 rounded-xl bg-[#0A0E18] border border-[#1A2338] hover:border-indigo-500/40 cursor-pointer transition-all group"
          title="לחץ להסבר מפורט על MACD"
        >
          <div className="flex justify-between items-center text-xs mb-1.5">
            <div className="flex items-center gap-1">
              <span className="text-slate-300 font-bold group-hover:text-indigo-400 transition-colors">מומנטום MACD</span>
              <HelpCircle className="w-3.5 h-3.5 text-slate-500 group-hover:text-indigo-400" />
            </div>
            <span className={`font-mono font-extrabold text-xs sm:text-sm ${isMacdBullish ? 'text-emerald-400' : 'text-rose-400'}`}>
              {isMacdBullish ? 'חיובי / שורי' : 'שלילי / דובי'}
            </span>
          </div>
          <div className="text-xs font-mono text-slate-300 font-semibold">
            קו MACD: {macd.toFixed(3)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            סיגנל: {macdSignal.toFixed(3)}
          </div>
        </div>

        {/* EMA Trend */}
        <div
          onClick={() => onOpenGuide?.('ema')}
          className="p-3.5 rounded-xl bg-[#0A0E18] border border-[#1A2338] hover:border-cyan-500/40 cursor-pointer transition-all group"
          title="לחץ להסבר מפורט על EMA וממוצעים נעים"
        >
          <div className="flex justify-between items-center text-xs mb-1.5">
            <div className="flex items-center gap-1">
              <span className="text-slate-300 font-bold group-hover:text-cyan-400 transition-colors">מגמת EMA</span>
              <HelpCircle className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400" />
            </div>
            <span className={`font-mono font-extrabold text-xs sm:text-sm ${isUptrend ? 'text-emerald-400' : 'text-rose-400'}`}>
              {isUptrend ? 'עלייה (Bullish)' : 'ירידה (Bearish)'}
            </span>
          </div>
          <div className="text-xs font-mono text-slate-300 font-semibold">
            EMA 50: ${ema50 ? ema50.toFixed(2) : '-'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            EMA 200: ${ema200 ? ema200.toFixed(2) : '-'}
          </div>
        </div>

        {/* ATR Volatility */}
        <div
          onClick={() => onOpenGuide?.('atr')}
          className="p-3.5 rounded-xl bg-[#0A0E18] border border-[#1A2338] hover:border-purple-500/40 cursor-pointer transition-all group"
          title="לחץ להסבר מפורט על ATR ותנודתיות"
        >
          <div className="flex justify-between items-center text-xs mb-1.5">
            <div className="flex items-center gap-1">
              <span className="text-slate-300 font-bold group-hover:text-purple-400 transition-colors">תנודתיות ATR</span>
              <HelpCircle className="w-3.5 h-3.5 text-slate-500 group-hover:text-purple-400" />
            </div>
            <span className="font-mono font-extrabold text-purple-400 text-sm">
              ${indicators.atr ? indicators.atr.toFixed(2) : '-'}
            </span>
          </div>
          <div className="text-xs text-slate-300 font-semibold">
            תנועה ממוצעת לנר
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            לבסיס Stop Loss דינמי
          </div>
        </div>
      </div>

      {/* Decision Summary */}
      <div className="bg-[#0A0E18] p-4 rounded-xl border border-[#1E293F]">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-200 mb-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>סיכום מנוע ההחלטות:</span>
        </div>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-medium">
          {signal.reasons.join('. ')}.
        </p>
      </div>
    </div>
  );
};
