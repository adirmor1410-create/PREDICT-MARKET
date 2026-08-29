import React, { useState } from 'react';
import { Candle, SignalResult, SymbolInfo, Timeframe } from '../types/market';
import { TradingChart } from '../components/charts/TradingChart';
import { TechnicalSummary } from '../components/symbol/TechnicalSummary';
import { RiskRewardCard } from '../components/symbol/RiskRewardCard';
import { computeAllIndicators } from '../lib/indicators';
import { PlayCircle, Bell, ArrowRight, TrendingUp, TrendingDown, Layers, BookOpen } from 'lucide-react';

interface SymbolDetailPageProps {
  symbol: SymbolInfo;
  symbols: SymbolInfo[];
  candles: Candle[];
  signal: SignalResult;
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  onSelectSymbol: (symbolId: string) => void;
  onNavigateToBacktest: (symbolId: string) => void;
  onSetAlert?: (signal: SignalResult) => void;
  onOpenGuide?: (indicatorId?: string) => void;
}

export const SymbolDetailPage: React.FC<SymbolDetailPageProps> = ({
  symbol,
  symbols,
  candles,
  signal,
  timeframe,
  onTimeframeChange,
  onSelectSymbol,
  onNavigateToBacktest,
  onSetAlert,
  onOpenGuide
}) => {
  const indicatorsList = computeAllIndicators(candles);
  const currentIndicators = indicatorsList[indicatorsList.length - 1] || { time: Date.now() / 1000 };

  const isUp = symbol.change24h >= 0;

  return (
    <div className="space-y-8">
      {/* Symbol Detail Header Bar - Large & Spacious */}
      <div className="flex flex-wrap items-center justify-between gap-5 p-6 rounded-3xl bg-[#12192B] border border-[#1F2C45] shadow-xl">
        {/* Symbol Selector Dropdown & Info */}
        <div className="flex flex-wrap items-center gap-4">
          <select
            value={symbol.id}
            onChange={(e) => onSelectSymbol(e.target.value)}
            className="bg-[#0E1526] border border-[#222F47] rounded-2xl px-4 py-3 text-base font-mono font-bold text-white focus:outline-none focus:border-emerald-500 cursor-pointer shadow-inner"
          >
            {symbols.map(s => (
              <option key={s.id} value={s.id}>
                {s.ticker} ({s.nameHe || s.name})
              </option>
            ))}
          </select>

          <div className="flex items-baseline gap-3">
            <span className="font-mono text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
              ${symbol.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
            </span>
            <span className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-mono font-extrabold text-sm ${
              isUp ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
            }`}>
              {isUp ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
              {isUp ? '+' : ''}{symbol.change24h}%
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3">
          {onOpenGuide && (
            <button
              onClick={() => onOpenGuide()}
              className="px-4 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-sm font-bold transition-all border border-emerald-500/40 flex items-center gap-2 shadow-sm"
              title="מה אומר כל אינדיקטור? לחץ כאן"
            >
              <BookOpen className="w-4 h-4 text-emerald-400" />
              <span>הסבר על אינדיקטורים</span>
            </button>
          )}

          <button
            onClick={() => onNavigateToBacktest(symbol.id)}
            className="px-4 py-2.5 rounded-xl bg-[#1C2842] hover:bg-emerald-500 hover:text-slate-950 text-slate-200 text-sm font-bold transition-all border border-slate-700 hover:border-emerald-400 flex items-center gap-2 shadow-sm"
          >
            <PlayCircle className="w-4 h-4" />
            <span>הרץ Backtest</span>
          </button>

          {onSetAlert && (
            <button
              onClick={() => onSetAlert(signal)}
              className="px-4 py-2.5 rounded-xl bg-[#1C2842] hover:bg-[#253659] text-slate-200 hover:text-white text-sm font-bold transition-all border border-slate-700 flex items-center gap-2 shadow-sm"
            >
              <Bell className="w-4 h-4" />
              <span>הגדר התראה</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Chart + Side Analysis Panes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Trading Chart (8 cols) */}
        <div className="lg:col-span-8 h-[660px]">
          <TradingChart
            candles={candles}
            ticker={symbol.ticker}
            timeframe={timeframe}
            onTimeframeChange={onTimeframeChange}
            currentPrice={symbol.price}
            onOpenGuide={onOpenGuide}
          />
        </div>

        {/* Side Analysis & Risk Calculator (4 cols) */}
        <div className="lg:col-span-4 space-y-6">
          <TechnicalSummary
            symbol={symbol}
            signal={signal}
            indicators={currentIndicators}
            onOpenGuide={onOpenGuide}
          />

          <RiskRewardCard
            symbol={symbol}
            signal={signal}
          />
        </div>
      </div>
    </div>
  );
};
