import React, { useState } from 'react';
import { BacktestConfig, BacktestResult, Candle, Strategy, SymbolInfo } from '../types/market';
import { BacktestForm } from '../components/backtest/BacktestForm';
import { BacktestMetrics } from '../components/backtest/BacktestMetrics';
import { EquityCurveChart } from '../components/charts/EquityCurveChart';
import { TradesTable } from '../components/backtest/TradesTable';
import { runBacktest } from '../lib/backtestEngine';
import { marketDataService } from '../lib/marketDataService';
import { PlayCircle, Award, BarChart3, AlertTriangle } from 'lucide-react';

interface BacktestingPageProps {
  symbols: SymbolInfo[];
  strategies: Strategy[];
  preselectedSymbolId?: string;
}

export const BacktestingPage: React.FC<BacktestingPageProps> = ({
  symbols,
  strategies,
  preselectedSymbolId
}) => {
  const [config, setConfig] = useState<BacktestConfig>({
    strategyId: strategies[0]?.id || 'strat-rsi-macd',
    symbolId: preselectedSymbolId || symbols[0]?.id || 'sym-btcusdt',
    timeframe: '1h',
    initialCapital: 10000,
    positionSizePercent: 25,
    feePercent: 0.075,
    slippagePercent: 0.05,
    dateRangeDays: 60
  });

  const [result, setResult] = useState<BacktestResult | null>(() => {
    try {
      const selectedStrat = strategies.find(s => s.id === config.strategyId) || strategies[0];
      const candles = marketDataService.getCandles(config.symbolId, config.timeframe);
      const sym = symbols.find(s => s.id === config.symbolId);
      return runBacktest(candles, selectedStrat, config, sym ? sym.ticker : 'BTCUSDT');
    } catch {
      return null;
    }
  });

  const [isLoading, setIsLoading] = useState(false);

  const handleRunBacktest = () => {
    setIsLoading(true);
    setTimeout(() => {
      try {
        const selectedStrat = strategies.find(s => s.id === config.strategyId) || strategies[0];
        const candles = marketDataService.getCandles(config.symbolId, config.timeframe);
        const sym = symbols.find(s => s.id === config.symbolId);
        const res = runBacktest(candles, selectedStrat, config, sym ? sym.ticker : 'BTCUSDT');
        setResult(res);
      } catch (err: any) {
        alert(err.message || 'שגיאה בהרצת הבדיקה');
      } finally {
        setIsLoading(false);
      }
    }, 300);
  };

  return (
    <div className="space-y-6">
      {/* Backtest Config Form */}
      <BacktestForm
        symbols={symbols}
        strategies={strategies}
        config={config}
        onChangeConfig={setConfig}
        onRunBacktest={handleRunBacktest}
        isLoading={isLoading}
      />

      {/* Results Section */}
      {result && (
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Performance Metrics Cards */}
          <BacktestMetrics result={result} />

          {/* Equity Curve Chart */}
          <EquityCurveChart
            data={result.equityCurve}
            initialCapital={config.initialCapital}
          />

          {/* Trade Log Execution Table */}
          <TradesTable trades={result.trades} />
        </div>
      )}
    </div>
  );
};
