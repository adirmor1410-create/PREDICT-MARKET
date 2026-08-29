import React, { useState } from 'react';
import { SignalResult, SymbolInfo } from '../../types/market';
import { Calculator, ShieldAlert, Target, DollarSign, ArrowRight } from 'lucide-react';

interface RiskRewardCardProps {
  symbol: SymbolInfo;
  signal: SignalResult;
}

export const RiskRewardCard: React.FC<RiskRewardCardProps> = ({ symbol, signal }) => {
  const [accountBalance, setAccountBalance] = useState<number>(10000);
  const [riskPercent, setRiskPercent] = useState<number>(2.0);

  const price = symbol.price;
  const isBuy = signal.signalType === 'BUY';
  const isSell = signal.signalType === 'SELL';

  const stopLoss = signal.suggestedStopLoss || (isBuy ? price * 0.98 : price * 1.02);
  const takeProfit1 = signal.suggestedTakeProfit1 || (isBuy ? price * 1.03 : price * 0.97);
  const takeProfit2 = signal.suggestedTakeProfit2 || (isBuy ? price * 1.05 : price * 0.95);

  const slDistancePerShare = Math.abs(price - stopLoss);
  const tp1DistancePerShare = Math.abs(takeProfit1 - price);

  // Position Sizing calculation
  const maxDollarRisk = (accountBalance * riskPercent) / 100;
  const positionSizeShares = slDistancePerShare > 0
    ? Number((maxDollarRisk / slDistancePerShare).toFixed(4))
    : 0;
  const totalPositionValue = Number((positionSizeShares * price).toFixed(2));

  const potentialProfitTP1 = Number((positionSizeShares * tp1DistancePerShare).toFixed(2));
  const potentialProfitTP2 = Number((positionSizeShares * Math.abs(takeProfit2 - price)).toFixed(2));

  return (
    <div className="rounded-2xl bg-[#12192B] border border-[#1F2C45] p-6 shadow-xl space-y-4">
      <div className="flex items-center justify-between border-b border-[#1E293F] pb-3.5">
        <div className="flex items-center gap-2.5">
          <Calculator className="w-5 h-5 text-purple-400" />
          <h3 className="font-extrabold text-white text-base">מחשבון גודל פוזיציה וסיכון</h3>
        </div>
        <span className="text-xs font-mono font-extrabold text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-xl border border-emerald-500/20">
          יחס R:R: 1:{signal.riskRewardRatio.toFixed(1)}
        </span>
      </div>

      {/* Input controls */}
      <div className="grid grid-cols-2 gap-3.5">
        <div>
          <label className="block text-xs text-slate-400 font-bold mb-1.5">יתרת חשבון ($)</label>
          <div className="relative">
            <DollarSign className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="number"
              value={accountBalance}
              onChange={(e) => setAccountBalance(Math.max(100, Number(e.target.value)))}
              className="w-full bg-[#0A0E18] border border-[#202C44] rounded-xl pr-9 pl-3 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-purple-500 shadow-inner"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 font-bold mb-1.5">סיכון לעסקה (%)</label>
          <input
            type="number"
            step="0.5"
            min="0.5"
            max="10"
            value={riskPercent}
            onChange={(e) => setRiskPercent(Math.max(0.1, Math.min(10, Number(e.target.value))))}
            className="w-full bg-[#0A0E18] border border-[#202C44] rounded-xl px-3.5 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-purple-500 shadow-inner"
          />
        </div>
      </div>

      {/* Results Box */}
      <div className="space-y-2.5 bg-[#0A0E18] p-4 rounded-xl border border-[#1A2338] text-xs sm:text-sm font-mono">
        <div className="flex justify-between items-center text-slate-300">
          <span className="text-slate-400 font-sans">סיכון דולרי מקסימלי:</span>
          <span className="font-extrabold text-rose-400 text-sm">${maxDollarRisk.toLocaleString()}</span>
        </div>
        <div className="flex justify-between items-center text-slate-300">
          <span className="text-slate-400 font-sans">גודל פוזיציה מומלץ:</span>
          <span className="font-extrabold text-white text-sm">{positionSizeShares} יח' (${totalPositionValue.toLocaleString()})</span>
        </div>
        <div className="flex justify-between items-center text-slate-300 border-t border-slate-800 pt-2">
          <span className="text-slate-400 font-sans">רווח ביעד 1 (TP1):</span>
          <span className="font-extrabold text-emerald-400 text-sm">+${potentialProfitTP1.toLocaleString()}</span>
        </div>
        <div className="flex justify-between items-center text-slate-300">
          <span className="text-slate-400 font-sans">רווח ביעד 2 (TP2):</span>
          <span className="font-extrabold text-emerald-400 text-sm">+${potentialProfitTP2.toLocaleString()}</span>
        </div>
      </div>

      {/* Recommended Levels Pill */}
      <div className="grid grid-cols-3 gap-2.5 text-center text-xs font-mono">
        <div className="p-2.5 rounded-xl bg-[#0A0E18] border border-slate-800">
          <div className="text-[11px] text-slate-400 mb-0.5">כניסה</div>
          <div className="font-bold text-white text-xs sm:text-sm">${price.toLocaleString()}</div>
        </div>
        <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30">
          <div className="text-[11px] text-rose-400 font-bold mb-0.5">Stop Loss</div>
          <div className="font-bold text-rose-400 text-xs sm:text-sm">${stopLoss.toLocaleString()}</div>
        </div>
        <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
          <div className="text-[11px] text-emerald-400 font-bold mb-0.5">Take Profit</div>
          <div className="font-bold text-emerald-400 text-xs sm:text-sm">${takeProfit1.toLocaleString()}</div>
        </div>
      </div>
    </div>
  );
};
