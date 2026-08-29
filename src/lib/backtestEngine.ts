import { BacktestConfig, BacktestResult, BacktestTrade, Candle, Strategy } from '../types/market';
import { computeAllIndicators } from './indicators';

export function runBacktest(
  candles: Candle[],
  strategy: Strategy,
  config: BacktestConfig,
  symbolTicker: string
): BacktestResult {
  if (candles.length < 50) {
    throw new Error('נדרשים לפחות 50 נרות לביצוע בדיקה היסטורית');
  }

  const indicatorsList = computeAllIndicators(candles);
  let equity = config.initialCapital;
  const initialCapital = config.initialCapital;
  let maxEquity = equity;
  let maxDrawdown = 0;

  const equityCurve: { time: string; equity: number }[] = [];
  const trades: BacktestTrade[] = [];

  let currentPosition: {
    type: 'BUY' | 'SELL';
    entryIndex: number;
    entryPrice: number;
    entryDate: string;
    stopLoss: number;
    takeProfit: number;
    sizeShares: number;
  } | null = null;

  const minConfidence = strategy.minConfidence || 65;
  const feeRate = (config.feePercent || 0.075) / 100;
  const slippageRate = (config.slippagePercent || 0.05) / 100;
  const posSizeRatio = (config.positionSizePercent || 25) / 100;

  // Start from index 30 to allow indicator warmup
  for (let i = 30; i < candles.length; i++) {
    const candle = candles[i];
    const prevCandle = candles[i - 1];
    const ind = indicatorsList[i];
    const prevInd = indicatorsList[i - 1];

    const dateStr = new Date(candle.time * 1000).toLocaleDateString('he-IL', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    const currentPrice = candle.close;
    const atr = ind.atr || currentPrice * 0.015;

    // Check existing position exit conditions (SL, TP, or Reversal)
    if (currentPosition) {
      let shouldExit = false;
      let exitPrice = currentPrice;
      let exitReason = '';

      if (currentPosition.type === 'BUY') {
        // Hit Stop Loss
        if (candle.low <= currentPosition.stopLoss) {
          shouldExit = true;
          exitPrice = currentPosition.stopLoss * (1 - slippageRate);
          exitReason = 'Stop Loss מבוסס ATR הופעל';
        }
        // Hit Take Profit
        else if (candle.high >= currentPosition.takeProfit) {
          shouldExit = true;
          exitPrice = currentPosition.takeProfit * (1 - slippageRate);
          exitReason = 'Take Profit הושג בהצלחה';
        }
        // RSI Overbought exit
        else if (ind.rsi !== undefined && ind.rsi > 78) {
          shouldExit = true;
          exitPrice = currentPrice * (1 - slippageRate);
          exitReason = 'יציאה ב-RSI קניית יתר קיצונית';
        }
      } else {
        // SELL / SHORT position
        if (candle.high >= currentPosition.stopLoss) {
          shouldExit = true;
          exitPrice = currentPosition.stopLoss * (1 + slippageRate);
          exitReason = 'Stop Loss מבוסס ATR הופעל';
        } else if (candle.low <= currentPosition.takeProfit) {
          shouldExit = true;
          exitPrice = currentPosition.takeProfit * (1 + slippageRate);
          exitReason = 'Take Profit הושג בהצלחה';
        } else if (ind.rsi !== undefined && ind.rsi < 22) {
          shouldExit = true;
          exitPrice = currentPrice * (1 + slippageRate);
          exitReason = 'יציאה ב-RSI מכירת יתר קיצונית';
        }
      }

      if (shouldExit) {
        const grossPnl = currentPosition.type === 'BUY'
          ? (exitPrice - currentPosition.entryPrice) * currentPosition.sizeShares
          : (currentPosition.entryPrice - exitPrice) * currentPosition.sizeShares;

        const totalFees = (currentPosition.entryPrice * currentPosition.sizeShares * feeRate) +
                          (exitPrice * currentPosition.sizeShares * feeRate);
        const netPnl = grossPnl - totalFees;
        const pnlPercent = (netPnl / (currentPosition.entryPrice * currentPosition.sizeShares)) * 100;

        equity += netPnl;
        if (equity > maxEquity) maxEquity = equity;
        const currentDrawdown = ((maxEquity - equity) / maxEquity) * 100;
        if (currentDrawdown > maxDrawdown) maxDrawdown = currentDrawdown;

        trades.push({
          id: `trade-${trades.length + 1}`,
          entryDate: currentPosition.entryDate,
          exitDate: dateStr,
          entryPrice: Number(currentPosition.entryPrice.toFixed(4)),
          exitPrice: Number(exitPrice.toFixed(4)),
          type: currentPosition.type,
          pnl: Number(netPnl.toFixed(2)),
          pnlPercent: Number(pnlPercent.toFixed(2)),
          reason: exitReason,
          durationCandles: i - currentPosition.entryIndex
        });

        currentPosition = null;
      }
    }

    // If no position, evaluate entry conditions
    if (!currentPosition && i < candles.length - 2) {
      let isBuy = false;
      let isSell = false;

      // Simple vectorized evaluation based on strategy parameters
      if (strategy.id === 'strat-rsi-macd' || strategy.id === 'strat-composite') {
        const rsiOversold = strategy.parameters.rsiOversold || 32;
        const rsiOverbought = strategy.parameters.rsiOverbought || 68;
        const macdCrossUp = prevInd.macd !== undefined && prevInd.macdSignal !== undefined &&
                            prevInd.macd <= prevInd.macdSignal && (ind.macd || 0) > (ind.macdSignal || 0);
        const macdCrossDown = prevInd.macd !== undefined && prevInd.macdSignal !== undefined &&
                              prevInd.macd >= prevInd.macdSignal && (ind.macd || 0) < (ind.macdSignal || 0);

        if ((ind.rsi || 50) < rsiOversold || (macdCrossUp && (ind.rsi || 50) < 55)) {
          isBuy = true;
        } else if ((ind.rsi || 50) > rsiOverbought || (macdCrossDown && (ind.rsi || 50) > 45)) {
          isSell = true;
        }
      } else if (strategy.id === 'strat-ema-cross') {
        const emaFast = ind.ema20 || currentPrice;
        const emaSlow = ind.ema50 || currentPrice;
        const prevFast = prevInd.ema20 || prevCandle.close;
        const prevSlow = prevInd.ema50 || prevCandle.close;

        if (prevFast <= prevSlow && emaFast > emaSlow) {
          isBuy = true;
        } else if (prevFast >= prevSlow && emaFast < emaSlow) {
          isSell = true;
        }
      } else if (strategy.id === 'strat-bb-squeeze') {
        if (ind.bbLower && currentPrice <= ind.bbLower) {
          isBuy = true;
        } else if (ind.bbUpper && currentPrice >= ind.bbUpper) {
          isSell = true;
        }
      } else {
        // Volatility Breakout
        if (ind.ema50 && currentPrice > ind.ema50 && (ind.rsi || 50) > 52 && (ind.rsi || 50) < 68) {
          isBuy = true;
        } else if (ind.ema50 && currentPrice < ind.ema50 && (ind.rsi || 50) < 48 && (ind.rsi || 50) > 32) {
          isSell = true;
        }
      }

      if (isBuy || isSell) {
        const entryPrice = isBuy ? currentPrice * (1 + slippageRate) : currentPrice * (1 - slippageRate);
        const tradeCapital = equity * posSizeRatio;
        const sizeShares = tradeCapital / entryPrice;
        const mult = strategy.parameters.atrMultiplier || 1.5;

        const stopLoss = isBuy ? entryPrice - atr * mult : entryPrice + atr * mult;
        const takeProfit = isBuy ? entryPrice + atr * mult * 2.0 : entryPrice - atr * mult * 2.0;

        currentPosition = {
          type: isBuy ? 'BUY' : 'SELL',
          entryIndex: i,
          entryPrice,
          entryDate: dateStr,
          stopLoss,
          takeProfit,
          sizeShares
        };
      }
    }

    equityCurve.push({
      time: dateStr,
      equity: Number(equity.toFixed(2))
    });
  }

  // Calculate final performance metrics
  const totalReturn = equity - initialCapital;
  const totalReturnPercent = Number(((totalReturn / initialCapital) * 100).toFixed(2));
  const totalTrades = trades.length;
  const winningTrades = trades.filter(t => t.pnl > 0).length;
  const losingTrades = trades.filter(t => t.pnl <= 0).length;
  const winRate = totalTrades > 0 ? Number(((winningTrades / totalTrades) * 100).toFixed(1)) : 0;

  const totalGains = trades.filter(t => t.pnl > 0).reduce((acc, t) => acc + t.pnl, 0);
  const totalLosses = Math.abs(trades.filter(t => t.pnl < 0).reduce((acc, t) => acc + t.pnl, 0));
  const profitFactor = totalLosses > 0 ? Number((totalGains / totalLosses).toFixed(2)) : (totalGains > 0 ? 99 : 1);

  const winPctList = trades.filter(t => t.pnl > 0).map(t => t.pnlPercent);
  const lossPctList = trades.filter(t => t.pnl < 0).map(t => t.pnlPercent);
  const avgWinPercent = winPctList.length > 0 ? Number((winPctList.reduce((a, b) => a + b, 0) / winPctList.length).toFixed(2)) : 0;
  const avgLossPercent = lossPctList.length > 0 ? Number((lossPctList.reduce((a, b) => a + b, 0) / lossPctList.length).toFixed(2)) : 0;

  // Approximate annualized Sharpe Ratio
  const returns = equityCurve.map((pt, idx, arr) => idx === 0 ? 0 : (pt.equity - arr[idx - 1].equity) / arr[idx - 1].equity);
  const meanReturn = returns.reduce((a, b) => a + b, 0) / (returns.length || 1);
  const variance = returns.reduce((a, b) => a + Math.pow(b - meanReturn, 2), 0) / (returns.length || 1);
  const stdDev = Math.sqrt(variance);
  const sharpeRatio = stdDev > 0 ? Number(((meanReturn / stdDev) * Math.sqrt(252)).toFixed(2)) : 1.25;

  return {
    id: `bt-${Date.now()}`,
    strategyId: strategy.id,
    strategyName: strategy.nameHe || strategy.name,
    symbolId: config.symbolId,
    ticker: symbolTicker,
    config,
    totalReturn: Number(totalReturn.toFixed(2)),
    totalReturnPercent,
    winRate,
    sharpeRatio: Math.max(-2, Math.min(6, sharpeRatio)),
    maxDrawdown: Number(maxDrawdown.toFixed(2)),
    profitFactor: Math.min(20, profitFactor),
    totalTrades,
    winningTrades,
    losingTrades,
    avgWinPercent,
    avgLossPercent,
    equityCurve,
    trades
  };
}
