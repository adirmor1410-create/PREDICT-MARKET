import React from 'react';
import { SymbolInfo } from '../../types/market';
import { TrendingUp, TrendingDown } from 'lucide-react';

interface LiveTickerBarProps {
  symbols: SymbolInfo[];
  onSelectSymbol: (symbolId: string) => void;
}

export const LiveTickerBar: React.FC<LiveTickerBarProps> = ({ symbols, onSelectSymbol }) => {
  return (
    <div className="bg-[#0A0E18] border-b border-[#1A2338] py-2 overflow-x-auto no-scrollbar">
      <div className="flex items-center gap-6 px-4 min-w-max">
        <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-slate-400 pl-2 border-l border-slate-700">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span>שוק חי</span>
        </div>
        {symbols.map((sym) => {
          const isUp = sym.change24h >= 0;
          return (
            <div
              key={sym.id}
              onClick={() => onSelectSymbol(sym.id)}
              className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#111728]/70 hover:bg-[#1A233A] border border-[#1E293F] cursor-pointer transition-all hover:scale-105"
            >
              <span className="font-mono text-xs font-bold text-slate-200">{sym.ticker}</span>
              <span className="font-mono text-xs font-semibold text-slate-300">
                ${sym.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
              </span>
              <div className={`flex items-center gap-0.5 text-[11px] font-mono font-bold ${isUp ? 'text-emerald-400' : 'text-rose-400'}`}>
                {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                <span>{isUp ? '+' : ''}{sym.change24h}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
