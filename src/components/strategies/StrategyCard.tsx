import React from 'react';
import { Strategy } from '../../types/market';
import { Sliders, ToggleLeft, ToggleRight, CheckCircle2, AlertCircle } from 'lucide-react';

interface StrategyCardProps {
  strategy: Strategy;
  onToggleActive: (id: string) => void;
  onEdit: (strategy: Strategy) => void;
}

export const StrategyCard: React.FC<StrategyCardProps> = ({ strategy, onToggleActive, onEdit }) => {
  return (
    <div className={`p-5 rounded-xl border transition-all ${
      strategy.isActive
        ? 'bg-[#111728] border-emerald-500/30 shadow-lg shadow-emerald-950/20'
        : 'bg-[#0E1320] border-slate-800 opacity-60'
    }`}>
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-bold text-white text-base">{strategy.nameHe || strategy.name}</h3>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
              {strategy.category}
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            {strategy.descriptionHe || strategy.description}
          </p>
        </div>

        {/* Toggle Button */}
        <button
          onClick={() => onToggleActive(strategy.id)}
          className={`p-1 rounded-lg transition-colors ${
            strategy.isActive ? 'text-emerald-400 hover:text-emerald-300' : 'text-slate-500 hover:text-slate-400'
          }`}
          title={strategy.isActive ? 'אסטרטגיה פעילה' : 'אסטרטגיה כבויה'}
        >
          {strategy.isActive ? <ToggleRight className="w-8 h-8" /> : <ToggleLeft className="w-8 h-8" />}
        </button>
      </div>

      {/* Parameters Summary */}
      <div className="bg-[#0A0E18] p-3 rounded-lg border border-[#1A2338] mb-4">
        <div className="text-[11px] font-bold text-slate-400 mb-2 flex items-center gap-1">
          <Sliders className="w-3 h-3 text-emerald-400" />
          <span>פרמטרים מוגדרים:</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono text-slate-300">
          {strategy.parameters.rsiPeriod && (
            <div>RSI תקופות: <span className="text-emerald-400 font-bold">{strategy.parameters.rsiPeriod}</span></div>
          )}
          {strategy.parameters.rsiOversold && (
            <div>סף Oversold: <span className="text-emerald-400 font-bold">{strategy.parameters.rsiOversold}</span></div>
          )}
          {strategy.parameters.rsiOverbought && (
            <div>סף Overbought: <span className="text-rose-400 font-bold">{strategy.parameters.rsiOverbought}</span></div>
          )}
          {strategy.parameters.emaFast && (
            <div>EMA מהיר: <span className="text-amber-400 font-bold">{strategy.parameters.emaFast}</span></div>
          )}
          {strategy.parameters.emaSlow && (
            <div>EMA איטי: <span className="text-cyan-400 font-bold">{strategy.parameters.emaSlow}</span></div>
          )}
          {strategy.parameters.atrMultiplier && (
            <div>מכפיל ATR: <span className="text-purple-400 font-bold">{strategy.parameters.atrMultiplier}x</span></div>
          )}
        </div>
      </div>

      {/* Footer & Actions */}
      <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
        <div className="flex items-center gap-1.5 text-slate-400 font-mono">
          <span>סף ביטחון מינימלי:</span>
          <span className="font-bold text-white bg-slate-800 px-2 py-0.5 rounded">{strategy.minConfidence}%</span>
        </div>

        <button
          onClick={() => onEdit(strategy)}
          className="px-3 py-1.5 rounded-lg bg-[#1A243B] hover:bg-emerald-500 hover:text-slate-950 text-slate-200 font-bold transition-all border border-slate-700 hover:border-emerald-400 flex items-center gap-1"
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>ערוך פרמטרים</span>
        </button>
      </div>
    </div>
  );
};
