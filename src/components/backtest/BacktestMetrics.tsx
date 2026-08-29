import React from 'react';
import { BacktestResult } from '../../types/market';
import { TrendingUp, TrendingDown, Percent, Award, AlertTriangle, BarChart, CheckCircle2, XCircle } from 'lucide-react';

interface BacktestMetricsProps {
  result: BacktestResult;
}

export const BacktestMetrics: React.FC<BacktestMetricsProps> = ({ result }) => {
  const isProfit = result.totalReturn >= 0;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
      {/* Total Return */}
      <div className="p-3.5 rounded-xl bg-[#111728] border border-[#1E293F] shadow-lg">
        <span className="text-[11px] font-semibold text-slate-400 block mb-1">תשואה כוללת (Total Return)</span>
        <div className={`font-mono text-lg font-extrabold flex items-baseline gap-1 ${
          isProfit ? 'text-emerald-400' : 'text-rose-400'
        }`}>
          <span>{isProfit ? '+' : ''}${result.totalReturn.toLocaleString()}</span>
          <span className="text-xs">({isProfit ? '+' : ''}{result.totalReturnPercent}%)</span>
        </div>
      </div>

      {/* Win Rate */}
      <div className="p-3.5 rounded-xl bg-[#111728] border border-[#1E293F] shadow-lg">
        <span className="text-[11px] font-semibold text-slate-400 block mb-1">אחוז עסקאות מנצחות (Win Rate)</span>
        <div className="font-mono text-lg font-extrabold text-white flex items-baseline gap-1">
          <span>{result.winRate}%</span>
          <span className="text-[10px] text-slate-400 font-sans">({result.winningTrades}/{result.totalTrades})</span>
        </div>
      </div>

      {/* Profit Factor */}
      <div className="p-3.5 rounded-xl bg-[#111728] border border-[#1E293F] shadow-lg">
        <span className="text-[11px] font-semibold text-slate-400 block mb-1">מקדם רווח (Profit Factor)</span>
        <div className="font-mono text-lg font-extrabold text-emerald-400">
          {result.profitFactor}
        </div>
      </div>

      {/* Max Drawdown */}
      <div className="p-3.5 rounded-xl bg-[#111728] border border-[#1E293F] shadow-lg">
        <span className="text-[11px] font-semibold text-slate-400 block mb-1">ירידה מקסימלית (Max Drawdown)</span>
        <div className="font-mono text-lg font-extrabold text-rose-400">
          -{result.maxDrawdown}%
        </div>
      </div>

      {/* Sharpe Ratio */}
      <div className="p-3.5 rounded-xl bg-[#111728] border border-[#1E293F] shadow-lg">
        <span className="text-[11px] font-semibold text-slate-400 block mb-1">יחס שארפ (Sharpe Ratio)</span>
        <div className="font-mono text-lg font-extrabold text-purple-400">
          {result.sharpeRatio}
        </div>
      </div>

      {/* Total Trades Count */}
      <div className="p-3.5 rounded-xl bg-[#111728] border border-[#1E293F] shadow-lg">
        <span className="text-[11px] font-semibold text-slate-400 block mb-1">סה״כ עסקאות</span>
        <div className="font-mono text-lg font-extrabold text-white flex items-center gap-2">
          <span>{result.totalTrades}</span>
          <div className="flex items-center gap-1 text-[10px]">
            <span className="text-emerald-400 font-bold">✓{result.winningTrades}</span>
            <span className="text-rose-400 font-bold">✗{result.losingTrades}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
