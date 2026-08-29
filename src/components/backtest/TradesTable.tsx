import React, { useState } from 'react';
import { BacktestTrade } from '../../types/market';
import { ArrowUpRight, ArrowDownRight, CheckCircle2, XCircle, Clock } from 'lucide-react';

interface TradesTableProps {
  trades: BacktestTrade[];
}

export const TradesTable: React.FC<TradesTableProps> = ({ trades }) => {
  const [filter, setFilter] = useState<'all' | 'win' | 'loss'>('all');

  const filteredTrades = trades.filter(t => {
    if (filter === 'win') return t.pnl > 0;
    if (filter === 'loss') return t.pnl <= 0;
    return true;
  });

  return (
    <div className="rounded-xl bg-[#111728] border border-[#1E293F] shadow-xl overflow-hidden">
      <div className="p-4 border-b border-[#1E293F] flex items-center justify-between">
        <h3 className="font-bold text-white text-sm">יומן עסקאות מפורט (Execution Log - {trades.length} עסקאות)</h3>
        <div className="flex items-center gap-1 bg-[#090D16] p-1 rounded-lg border border-[#1F293D] text-xs">
          <button
            onClick={() => setFilter('all')}
            className={`px-2.5 py-1 rounded font-medium transition-colors ${
              filter === 'all' ? 'bg-slate-700 text-white font-bold' : 'text-slate-400 hover:text-white'
            }`}
          >
            הכל ({trades.length})
          </button>
          <button
            onClick={() => setFilter('win')}
            className={`px-2.5 py-1 rounded font-medium transition-colors ${
              filter === 'win' ? 'bg-emerald-500/20 text-emerald-400 font-bold' : 'text-slate-400 hover:text-white'
            }`}
          >
            מנצחות ({trades.filter(t => t.pnl > 0).length})
          </button>
          <button
            onClick={() => setFilter('loss')}
            className={`px-2.5 py-1 rounded font-medium transition-colors ${
              filter === 'loss' ? 'bg-rose-500/20 text-rose-400 font-bold' : 'text-slate-400 hover:text-white'
            }`}
          >
            מפסידות ({trades.filter(t => t.pnl <= 0).length})
          </button>
        </div>
      </div>

      <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
        <table className="w-full text-right border-collapse">
          <thead className="sticky top-0 bg-[#0C111E] border-b border-[#1E293F] text-[11px] font-bold text-slate-400 uppercase">
            <tr>
              <th className="py-2.5 px-3">#</th>
              <th className="py-2.5 px-3">כיוון</th>
              <th className="py-2.5 px-3">תאריך כניסה</th>
              <th className="py-2.5 px-3">תאריך יציאה</th>
              <th className="py-2.5 px-3">מחיר כניסה</th>
              <th className="py-2.5 px-3">מחיר יציאה</th>
              <th className="py-2.5 px-3">רווח / הפסד ($)</th>
              <th className="py-2.5 px-3">תשואה (%)</th>
              <th className="py-2.5 px-3">סיבת יציאה</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1A2338] text-xs font-mono">
            {filteredTrades.map((trade, idx) => {
              const isWin = trade.pnl > 0;
              return (
                <tr key={trade.id || idx} className="hover:bg-[#151D2F] transition-colors">
                  <td className="py-2.5 px-3 text-slate-500">{idx + 1}</td>
                  <td className="py-2.5 px-3">
                    <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      trade.type === 'BUY'
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-rose-500/20 text-rose-400'
                    }`}>
                      {trade.type === 'BUY' ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                      {trade.type}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-300 font-sans text-[11px]">{trade.entryDate}</td>
                  <td className="py-2.5 px-3 text-slate-300 font-sans text-[11px]">{trade.exitDate}</td>
                  <td className="py-2.5 px-3 text-slate-200">${trade.entryPrice.toLocaleString()}</td>
                  <td className="py-2.5 px-3 text-slate-200">${trade.exitPrice.toLocaleString()}</td>
                  <td className={`py-2.5 px-3 font-bold ${isWin ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {isWin ? '+' : ''}${trade.pnl.toLocaleString()}
                  </td>
                  <td className={`py-2.5 px-3 font-bold ${isWin ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {isWin ? '+' : ''}{trade.pnlPercent}%
                  </td>
                  <td className="py-2.5 px-3 text-slate-400 font-sans text-[11px] truncate max-w-[160px]">
                    {trade.reason}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
