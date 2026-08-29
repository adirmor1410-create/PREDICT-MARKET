import React from 'react';
import { BacktestConfig, Strategy, SymbolInfo, Timeframe } from '../../types/market';
import { PlayCircle, DollarSign, Percent, RefreshCw } from 'lucide-react';

interface BacktestFormProps {
  symbols: SymbolInfo[];
  strategies: Strategy[];
  config: BacktestConfig;
  onChangeConfig: (newConfig: BacktestConfig) => void;
  onRunBacktest: () => void;
  isLoading: boolean;
}

export const BacktestForm: React.FC<BacktestFormProps> = ({
  symbols,
  strategies,
  config,
  onChangeConfig,
  onRunBacktest,
  isLoading
}) => {
  const handleChange = (field: keyof BacktestConfig, val: any) => {
    onChangeConfig({
      ...config,
      [field]: val
    });
  };

  return (
    <div className="p-5 rounded-xl bg-[#111728] border border-[#1E293F] shadow-xl">
      <div className="flex items-center justify-between mb-4 border-b border-[#1E293F] pb-3">
        <h3 className="font-bold text-white text-sm">הגדרות סימולציה ובדיקה היסטורית (Vectorized Backtest)</h3>
        <span className="text-xs text-slate-400 font-mono">מנוע Vectorized מהיר</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        {/* Symbol Select */}
        <div>
          <label className="block text-xs text-slate-400 font-semibold mb-1">נכס לבדיקה</label>
          <select
            value={config.symbolId}
            onChange={(e) => handleChange('symbolId', e.target.value)}
            className="w-full bg-[#0A0E18] border border-[#1F293D] rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
          >
            {symbols.map(s => (
              <option key={s.id} value={s.id}>
                {s.ticker} - {s.nameHe || s.name}
              </option>
            ))}
          </select>
        </div>

        {/* Strategy Select */}
        <div>
          <label className="block text-xs text-slate-400 font-semibold mb-1">אסטרטגיה</label>
          <select
            value={config.strategyId}
            onChange={(e) => handleChange('strategyId', e.target.value)}
            className="w-full bg-[#0A0E18] border border-[#1F293D] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
          >
            {strategies.map(st => (
              <option key={st.id} value={st.id}>
                {st.nameHe || st.name}
              </option>
            ))}
          </select>
        </div>

        {/* Timeframe */}
        <div>
          <label className="block text-xs text-slate-400 font-semibold mb-1">מסגרת זמן (Timeframe)</label>
          <select
            value={config.timeframe}
            onChange={(e) => handleChange('timeframe', e.target.value as Timeframe)}
            className="w-full bg-[#0A0E18] border border-[#1F293D] rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
          >
            <option value="15m">15 דקות (15m)</option>
            <option value="1h">שעה אחת (1h)</option>
            <option value="4h">4 שעות (4h)</option>
            <option value="1d">יום אחד (1d)</option>
          </select>
        </div>

        {/* Initial Capital */}
        <div>
          <label className="block text-xs text-slate-400 font-semibold mb-1">הון התחלתי ($)</label>
          <input
            type="number"
            value={config.initialCapital}
            onChange={(e) => handleChange('initialCapital', Number(e.target.value))}
            className="w-full bg-[#0A0E18] border border-[#1F293D] rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
        {/* Position Size % */}
        <div>
          <label className="block text-xs text-slate-400 font-semibold mb-1">גודל פוזיציה מההון (%)</label>
          <input
            type="number"
            min="5"
            max="100"
            value={config.positionSizePercent}
            onChange={(e) => handleChange('positionSizePercent', Number(e.target.value))}
            className="w-full bg-[#0A0E18] border border-[#1F293D] rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
          />
        </div>

        {/* Trading Fee % */}
        <div>
          <label className="block text-xs text-slate-400 font-semibold mb-1">עמלת מסחר משוערת (%)</label>
          <input
            type="number"
            step="0.01"
            value={config.feePercent}
            onChange={(e) => handleChange('feePercent', Number(e.target.value))}
            className="w-full bg-[#0A0E18] border border-[#1F293D] rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
          />
        </div>

        {/* Slippage % */}
        <div>
          <label className="block text-xs text-slate-400 font-semibold mb-1">החלקה משוערת / Slippage (%)</label>
          <input
            type="number"
            step="0.01"
            value={config.slippagePercent}
            onChange={(e) => handleChange('slippagePercent', Number(e.target.value))}
            className="w-full bg-[#0A0E18] border border-[#1F293D] rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      <div className="flex items-center justify-end">
        <button
          onClick={onRunBacktest}
          disabled={isLoading}
          className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/25 transition-all flex items-center gap-2 disabled:opacity-50"
        >
          {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <PlayCircle className="w-5 h-5" />}
          <span>הרץ בדיקה היסטורית (Run Simulation)</span>
        </button>
      </div>
    </div>
  );
};
