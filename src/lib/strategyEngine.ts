import { Candle, SignalResult, Strategy, Timeframe } from '../types/market';
import { computeAllIndicators } from './indicators';

export const DEFAULT_STRATEGIES: Strategy[] = [
  {
    id: 'strat-rsi-macd',
    name: 'RSI + MACD Momentum & Reversal',
    nameHe: 'שילוב מומנטום והיפוך RSI + MACD',
    description: 'Combines oversold/overbought RSI conditions with MACD signal line crossover confirmation for high-probability entries.',
    descriptionHe: 'משלב זיהוי מכירת/קניית יתר ב-RSI יחד עם אישור חציית קו הסיגנל ב-MACD לכניסות מדויקות.',
    category: 'momentum',
    isActive: true,
    minConfidence: 65,
    parameters: {
      rsiPeriod: 14,
      rsiOversold: 32,
      rsiOverbought: 68,
      macdFast: 12,
      macdSlow: 26,
      macdSignal: 9,
      atrMultiplier: 1.5,
      requireMultiTimeframe: false
    }
  },
  {
    id: 'strat-ema-cross',
    name: 'EMA 50/200 Trend & Golden Cross',
    nameHe: 'מגמה וחציית ממוצעים EMA 50/200',
    description: 'Identifies major trend shifts and momentum using fast vs slow Exponential Moving Averages with price action confirmation.',
    descriptionHe: 'מזהה שינויי מגמה חזקים בעזרת חציית ממוצעים נעים מהירים מול איטיים יחד עם התנהגות המחיר.',
    category: 'trend',
    isActive: true,
    minConfidence: 70,
    parameters: {
      emaFast: 20,
      emaSlow: 50,
      emaTrend: 200,
      atrMultiplier: 2.0,
      requireMultiTimeframe: true
    }
  },
  {
    id: 'strat-bb-squeeze',
    name: 'Bollinger Bands Squeeze & Breakout',
    nameHe: 'פריצת דחיסת רצועות בולינג\'ר',
    description: 'Detects periods of low volatility (squeeze) followed by explosive directional breakout beyond the outer bands.',
    descriptionHe: 'מזהה תקופות של תנודתיות נמוכה (Squeeze) ולאחריהן פריצה עוצמתית מעבר לרצועות העליונה/תחתונה.',
    category: 'volatility',
    isActive: true,
    minConfidence: 60,
    parameters: {
      bbPeriod: 20,
      bbStdDev: 2.0,
      atrMultiplier: 1.8,
    }
  },
  {
    id: 'strat-atr-breakout',
    name: 'ATR Volatility Trend Expansion',
    nameHe: 'פריצת מגמה והתרחבות תנודתיות ATR',
    description: 'Rides sustained momentum when volume and volatility expand significantly above the rolling baseline.',
    descriptionHe: 'תופס מהלכי מומנטום כאשר נפח המסחר והתנודתיות מתרחבים באופן חד מעבר לממוצע התקופתי.',
    category: 'volatility',
    isActive: true,
    minConfidence: 75,
    parameters: {
      atrPeriod: 14,
      atrMultiplier: 2.2,
    }
  },
  {
    id: 'strat-composite',
    name: 'Master AI Multi-Indicator Consensus',
    nameHe: 'שקלול רב-אינדיקטורי משולב (Master Consensus)',
    description: 'A comprehensive weighted consensus engine evaluating Trend, Momentum, Volatility, and Volume indicators simultaneously.',
    descriptionHe: 'מנוע שקלול מתקדם הבודק במקביל מגמה, מומנטום, תנודתיות ונפח מסחר ומחשב ציון ביטחון משוקלל.',
    category: 'composite',
    isActive: true,
    minConfidence: 70,
    parameters: {
      rsiOversold: 35,
      rsiOverbought: 65,
      atrMultiplier: 1.6,
      requireMultiTimeframe: true
    }
  }
];

export function evaluateStrategy(
  candles: Candle[],
  strategy: Strategy,
  symbolTicker: string,
  symbolId: string,
  timeframe: Timeframe = '1h'
): SignalResult {
  const indicatorsList = computeAllIndicators(candles);
  const n = candles.length;
  const lastCandle = candles[n - 1] || { close: 100, high: 100, low: 100, open: 100, volume: 1000, time: Date.now() / 1000 };
  const prevCandle = candles[n - 2] || lastCandle;

  const currentInd = indicatorsList[n - 1] || { time: lastCandle.time };
  const prevInd = indicatorsList[n - 2] || currentInd;

  const currentPrice = lastCandle.close;
  const atr = currentInd.atr || currentPrice * 0.015;

  let buyScore = 0;
  let sellScore = 0;
  let maxPossibleScore = 0;
  const reasons: string[] = [];

  const rsi = currentInd.rsi;
  const prevRsi = prevInd.rsi;
  const macd = currentInd.macd;
  const macdSignal = currentInd.macdSignal;
  const prevMacd = prevInd.macd;
  const prevMacdSignal = prevInd.macdSignal;
  const ema20 = currentInd.ema20;
  const ema50 = currentInd.ema50;
  const ema200 = currentInd.ema200;
  const bbUpper = currentInd.bbUpper;
  const bbLower = currentInd.bbLower;
  const bbMiddle = currentInd.bbMiddle;
  const volume = lastCandle.volume;
  const volumeSma = currentInd.volumeSma;

  // 1. RSI Rules
  if (rsi !== undefined) {
    maxPossibleScore += 2;
    if (rsi < (strategy.parameters.rsiOversold || 32)) {
      buyScore += 2;
      reasons.push(`RSI באזור מכירת יתר (${rsi.toFixed(1)}) - תנאי להיפוך מעלה`);
    } else if (rsi > (strategy.parameters.rsiOverbought || 68)) {
      sellScore += 2;
      reasons.push(`RSI באזור קניית יתר (${rsi.toFixed(1)}) - אזהרת מיצוי קונים`);
    } else if (prevRsi !== undefined && prevRsi < 45 && rsi >= 45 && rsi <= 60) {
      buyScore += 1;
      reasons.push(`RSI התאושש מעלה (${rsi.toFixed(1)}) וחוצה קו אמצע`);
    } else if (prevRsi !== undefined && prevRsi > 55 && rsi <= 55 && rsi >= 40) {
      sellScore += 1;
      reasons.push(`RSI נחלש מתחת לקו האמצע (${rsi.toFixed(1)})`);
    }
  }

  // 2. MACD Rules
  if (macd !== undefined && macdSignal !== undefined) {
    maxPossibleScore += 2;
    const isBullishCross = prevMacd !== undefined && prevMacdSignal !== undefined && prevMacd <= prevMacdSignal && macd > macdSignal;
    const isBearishCross = prevMacd !== undefined && prevMacdSignal !== undefined && prevMacd >= prevMacdSignal && macd < macdSignal;

    if (isBullishCross) {
      buyScore += 2;
      reasons.push(`חצייה שורית של MACD מעל קו הסיגנל (Bullish Crossover)`);
    } else if (isBearishCross) {
      sellScore += 2;
      reasons.push(`חצייה דובית של MACD מתחת לקו הסיגנל (Bearish Crossover)`);
    } else if (macd > macdSignal) {
      buyScore += 1;
      reasons.push(`מומנטום MACD חיובי (מעל קו הסיגנל)`);
    } else if (macd < macdSignal) {
      sellScore += 1;
      reasons.push(`מומנטום MACD שלילי (מתחת לקו הסיגנל)`);
    }
  }

  // 3. Moving Averages Trend (EMA 20, 50, 200)
  if (ema50 !== undefined) {
    maxPossibleScore += 2;
    if (ema200 !== undefined) {
      if (ema50 > ema200 && currentPrice > ema50) {
        buyScore += 2;
        reasons.push(`מגמת עלייה ראשית מאושרת (EMA50 > EMA200 ומחיר מעל הממוצעים)`);
      } else if (ema50 < ema200 && currentPrice < ema50) {
        sellScore += 2;
        reasons.push(`מגמת ירידה ראשית מאושרת (EMA50 < EMA200 ומחיר מתחת לממוצעים)`);
      }
    } else {
      if (currentPrice > ema50) {
        buyScore += 1;
        reasons.push(`מחיר נסחר מעל ממוצע נע EMA50`);
      } else {
        sellScore += 1;
        reasons.push(`מחיר נסחר מתחת לממוצע נע EMA50`);
      }
    }
  }

  // 4. Bollinger Bands Positioning
  let bbPosition = 'inside';
  if (bbUpper !== undefined && bbLower !== undefined) {
    maxPossibleScore += 1;
    if (currentPrice <= bbLower) {
      buyScore += 1;
      bbPosition = 'lower_bounce';
      reasons.push(`מחיר נוגע/חורג מרצועת בולינג'ר תחתונה (${bbLower.toFixed(2)}) - תמיכה דינמית`);
    } else if (currentPrice >= bbUpper) {
      sellScore += 1;
      bbPosition = 'upper_resistance';
      reasons.push(`מחיר נוגע/חורג מרצועת בולינג'ר עליונה (${bbUpper.toFixed(2)}) - התנגדות דינמית`);
    }
  }

  // 5. Volume Confirmation
  if (volumeSma !== undefined && volumeSma > 0) {
    if (volume > volumeSma * 1.3) {
      maxPossibleScore += 1;
      if (buyScore > sellScore) {
        buyScore += 1;
        reasons.push(`נפח מסחר גבוה ב-30% מהממוצע התומך במהלך`);
      } else if (sellScore > buyScore) {
        sellScore += 1;
        reasons.push(`נפח מסחר גבוה מחזק את הלחץ הדובי`);
      }
    }
  }

  if (maxPossibleScore === 0) maxPossibleScore = 1;

  const buyRatio = buyScore / maxPossibleScore;
  const sellRatio = sellScore / maxPossibleScore;

  let signalType: 'BUY' | 'SELL' | 'HOLD' = 'HOLD';
  let confidenceScore = 50;

  const minConfidence = strategy.minConfidence || 65;

  if (buyRatio > sellRatio && buyRatio * 100 >= minConfidence) {
    signalType = 'BUY';
    confidenceScore = Math.min(96, Math.round(buyRatio * 100 + (buyScore > 4 ? 6 : 0)));
  } else if (sellRatio > buyRatio && sellRatio * 100 >= minConfidence) {
    signalType = 'SELL';
    confidenceScore = Math.min(96, Math.round(sellRatio * 100 + (sellScore > 4 ? 6 : 0)));
  } else {
    signalType = 'HOLD';
    confidenceScore = Math.round(Math.max(buyRatio, sellRatio) * 60 + 20);
    if (reasons.length === 0) {
      reasons.push('השוק במצב גידור/דשדוש - האינדיקטורים אינם מספקים יתרון מובהק');
    }
  }

  // Risk Management calculation
  const multiplier = strategy.parameters.atrMultiplier || 1.5;
  let suggestedStopLoss = 0;
  let suggestedTakeProfit1 = 0;
  let suggestedTakeProfit2 = 0;

  if (signalType === 'BUY') {
    suggestedStopLoss = Number((currentPrice - atr * multiplier).toFixed(4));
    suggestedTakeProfit1 = Number((currentPrice + atr * multiplier * 1.5).toFixed(4));
    suggestedTakeProfit2 = Number((currentPrice + atr * multiplier * 2.5).toFixed(4));
  } else if (signalType === 'SELL') {
    suggestedStopLoss = Number((currentPrice + atr * multiplier).toFixed(4));
    suggestedTakeProfit1 = Number((currentPrice - atr * multiplier * 1.5).toFixed(4));
    suggestedTakeProfit2 = Number((currentPrice - atr * multiplier * 2.5).toFixed(4));
  } else {
    suggestedStopLoss = Number((currentPrice - atr * multiplier).toFixed(4));
    suggestedTakeProfit1 = Number((currentPrice + atr * multiplier * 1.5).toFixed(4));
    suggestedTakeProfit2 = Number((currentPrice + atr * multiplier * 2.5).toFixed(4));
  }

  const riskRewardRatio = 1.5;

  return {
    id: `sig-${symbolId}-${strategy.id}-${Date.now()}`,
    symbolId,
    ticker: symbolTicker,
    strategyId: strategy.id,
    strategyName: strategy.nameHe || strategy.name,
    timestamp: new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    timeframe,
    signalType,
    confidenceScore,
    priceAtSignal: currentPrice,
    suggestedStopLoss,
    suggestedTakeProfit1,
    suggestedTakeProfit2,
    riskRewardRatio,
    reasons,
    indicatorsSnapshot: {
      rsi: rsi !== undefined ? Number(rsi.toFixed(1)) : undefined,
      macd: macd !== undefined ? Number(macd.toFixed(4)) : undefined,
      macdSignal: macdSignal !== undefined ? Number(macdSignal.toFixed(4)) : undefined,
      ema50: ema50 !== undefined ? Number(ema50.toFixed(2)) : undefined,
      ema200: ema200 !== undefined ? Number(ema200.toFixed(2)) : undefined,
      close: currentPrice,
      atr: Number(atr.toFixed(4)),
      bbPosition
    }
  };
}
