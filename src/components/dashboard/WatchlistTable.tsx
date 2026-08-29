import React, { useState } from 'react';
import { AssetType, SignalResult, SymbolInfo } from '../../types/market';
import { Search, TrendingUp, TrendingDown, Eye, ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react';

interface WatchlistTableProps {
  symbols: SymbolInfo[];
  signals: SignalResult[];
  onSelectSymbol: (symbolId: string) => void;
}

export const WatchlistTable: React.FC<WatchlistTableProps> = ({
  symbols,
  signals,
  onSelectSymbol
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const signalsBySymbol = new Map<string, SignalResult>();
  signals.forEach(s => signalsBySymbol.set(s.symbolId, s));

  const filteredSymbols = symbols.filter(sym => {
    const matchesCategory = selectedCategory === 'all' || sym.assetType === selectedCategory;
    const matchesSearch = sym.ticker.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          sym.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (sym.nameHe && sym.nameHe.includes(searchQuery));
    return matchesCategory && matchesSearch;
  });

  const renderSparkline = (points?: number[], isUp: boolean = true) => {
    if (!points || points.length < 2) return null;
    const min = Math.min(...points);
    const max = Math.max(...points);
    const range = max - min || 1;
    const width = 90;
    const height = 28;

    const pathD = points.map((p, idx) => {
      const x = (idx / (points.length - 1)) * width;
      const y = height - ((p - min) / range) * (height - 4) - 2;
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');

    const strokeColor = isUp ? '#10B981' : '#F43F5E';

    return (
      <svg width={width} height={height} className="overflow-visible">
        <path
          d={pathD}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  };

  return (
    <div className="rounded-2xl bg-[#12192B] border border-[#1F2C45] shadow-xl overflow-hidden">
      {/* Top Toolbar */}
      <div className="p-5 border-b border-[#1E293F] flex flex-wrap items-center justify-between gap-4 bg-[#0E1526]">
        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 bg-[#12192B] p-1.5 rounded-xl border border-[#202C44]">
          {[
            { id: 'all', label: 'כל הנכסים' },
            { id: 'crypto', label: 'קריפטו' },
            { id: 'stock', label: 'מניות' },
            { id: 'forex', label: 'מט"ח וזהב' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedCategory(tab.id)}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                selectedCategory === tab.id
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20 scale-[1.02]'
                  : 'text-slate-300 hover:text-white hover:bg-[#1A253D]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search Bar */}
        <div className="relative min-w-[240px] flex-1 sm:flex-initial">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="חיפוש נכס או סימול..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#12192B] border border-[#202C44] rounded-xl pr-10 pl-4 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors shadow-inner"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-right border-collapse">
          <thead>
            <tr className="border-b border-[#1E293F] bg-[#0E1424] text-xs font-bold text-slate-400 uppercase tracking-wider">
              <th className="py-4 px-5">נכס / סימול</th>
              <th className="py-4 px-5">מחיר נוכחי</th>
              <th className="py-4 px-5">שינוי 24ש</th>
              <th className="py-4 px-5 hidden md:table-cell">גבוה / נמוך 24ש</th>
              <th className="py-4 px-5 hidden sm:table-cell">גרף יומי</th>
              <th className="py-4 px-5">סיגנל טכני</th>
              <th className="py-4 px-5 text-left">פעולה</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1A2338] text-sm">
            {filteredSymbols.map((sym) => {
              const isUp = sym.change24h >= 0;
              const sig = signalsBySymbol.get(sym.id);

              return (
                <tr
                  key={sym.id}
                  className="hover:bg-[#162035] transition-colors group cursor-pointer"
                  onClick={() => onSelectSymbol(sym.id)}
                >
                  {/* Asset Info */}
                  <td className="py-4 px-5">
                    <div className="flex items-center gap-3">
                      <div>
                        <div className="font-mono font-extrabold text-white text-base flex items-center gap-2">
                          {sym.ticker}
                          <span className="text-[11px] font-sans px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 font-normal">
                            {sym.exchange}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          {sym.nameHe || sym.name}
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Price */}
                  <td className="py-4 px-5 font-mono font-bold text-slate-100 text-base">
                    ${sym.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                  </td>

                  {/* 24h Change */}
                  <td className="py-4 px-5">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl font-mono font-bold text-xs sm:text-sm ${
                      isUp
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                    }`}>
                      {isUp ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                      {isUp ? '+' : ''}{sym.change24h}%
                    </span>
                  </td>

                  {/* High / Low */}
                  <td className="py-4 px-5 font-mono text-slate-400 hidden md:table-cell text-xs">
                    <div>גבוה: <span className="text-slate-200 font-bold">${sym.high24h.toLocaleString()}</span></div>
                    <div>נמוך: <span className="text-slate-200 font-bold">${sym.low24h.toLocaleString()}</span></div>
                  </td>

                  {/* Sparkline */}
                  <td className="py-4 px-5 hidden sm:table-cell">
                    {renderSparkline(sym.sparkline, isUp)}
                  </td>

                  {/* Signal Badge */}
                  <td className="py-4 px-5">
                    {sig ? (
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-mono font-extrabold shadow-sm ${
                        sig.signalType === 'BUY'
                          ? 'bg-emerald-500 text-slate-950 shadow-emerald-500/20'
                          : sig.signalType === 'SELL'
                          ? 'bg-rose-500 text-white shadow-rose-500/20'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      }`}>
                        {sig.signalType} ({sig.confidenceScore}%)
                      </span>
                    ) : (
                      <span className="text-slate-500">-</span>
                    )}
                  </td>

                  {/* Action Button */}
                  <td className="py-4 px-5 text-left">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectSymbol(sym.id);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-[#1C2842] hover:bg-emerald-500 hover:text-slate-950 text-slate-200 text-xs font-bold transition-all border border-slate-700 hover:border-emerald-400 inline-flex items-center gap-1.5 shadow-sm"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>ניתוח גרף</span>
                    </button>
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
