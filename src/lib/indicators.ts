import { Candle, IndicatorValues } from '../types/market';

/**
 * Exponential Moving Average (EMA)
 */
export function calculateEMA(values: number[], period: number): (number | undefined)[] {
  const result: (number | undefined)[] = new Array(values.length).fill(undefined);
  if (values.length < period) return result;

  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += values[i];
  }
  let prevEMA = sum / period;
  result[period - 1] = prevEMA;

  for (let i = period; i < values.length; i++) {
    const currentEMA = values[i] * k + prevEMA * (1 - k);
    result[i] = currentEMA;
    prevEMA = currentEMA;
  }
  return result;
}

/**
 * Simple Moving Average (SMA)
 */
export function calculateSMA(values: number[], period: number): (number | undefined)[] {
  const result: (number | undefined)[] = new Array(values.length).fill(undefined);
  if (values.length < period) return result;

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += values[i];
  }
  result[period - 1] = sum / period;

  for (let i = period; i < values.length; i++) {
    sum += values[i] - values[i - period];
    result[i] = sum / period;
  }
  return result;
}

/**
 * Relative Strength Index (RSI) - Wilder's Smoothing
 */
export function calculateRSI(closes: number[], period: number = 14): (number | undefined)[] {
  const result: (number | undefined)[] = new Array(closes.length).fill(undefined);
  if (closes.length <= period) return result;

  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const change = closes[i] - closes[i - 1];
    if (change >= 0) gains += change;
    else losses -= change;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  if (avgLoss === 0) {
    result[period] = 100;
  } else {
    const rs = avgGain / avgLoss;
    result[period] = 100 - (100 / (1 + rs));
  }

  for (let i = period + 1; i < closes.length; i++) {
    const change = closes[i] - closes[i - 1];
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? -change : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    if (avgLoss === 0) {
      result[i] = 100;
    } else {
      const rs = avgGain / avgLoss;
      result[i] = Math.max(0, Math.min(100, 100 - (100 / (1 + rs))));
    }
  }

  return result;
}

/**
 * Moving Average Convergence Divergence (MACD)
 */
export function calculateMACD(
  closes: number[],
  fastPeriod: number = 12,
  slowPeriod: number = 26,
  signalPeriod: number = 9
): {
  macd: (number | undefined)[];
  signal: (number | undefined)[];
  histogram: (number | undefined)[];
} {
  const fastEMA = calculateEMA(closes, fastPeriod);
  const slowEMA = calculateEMA(closes, slowPeriod);

  const macdLine: (number | undefined)[] = new Array(closes.length).fill(undefined);
  const macdValidValues: number[] = [];
  const macdIndices: number[] = [];

  for (let i = 0; i < closes.length; i++) {
    if (fastEMA[i] !== undefined && slowEMA[i] !== undefined) {
      const val = fastEMA[i]! - slowEMA[i]!;
      macdLine[i] = val;
      macdValidValues.push(val);
      macdIndices.push(i);
    }
  }

  const signalLine: (number | undefined)[] = new Array(closes.length).fill(undefined);
  const histogram: (number | undefined)[] = new Array(closes.length).fill(undefined);

  if (macdValidValues.length >= signalPeriod) {
    const signalEMA = calculateEMA(macdValidValues, signalPeriod);
    for (let k = 0; k < signalEMA.length; k++) {
      const originalIdx = macdIndices[k];
      const sigVal = signalEMA[k];
      signalLine[originalIdx] = sigVal;
      if (sigVal !== undefined && macdLine[originalIdx] !== undefined) {
        histogram[originalIdx] = macdLine[originalIdx]! - sigVal;
      }
    }
  }

  return { macd: macdLine, signal: signalLine, histogram };
}

/**
 * Bollinger Bands
 */
export function calculateBollingerBands(
  closes: number[],
  period: number = 20,
  stdDevMultiplier: number = 2
): {
  upper: (number | undefined)[];
  middle: (number | undefined)[];
  lower: (number | undefined)[];
} {
  const sma = calculateSMA(closes, period);
  const upper: (number | undefined)[] = new Array(closes.length).fill(undefined);
  const lower: (number | undefined)[] = new Array(closes.length).fill(undefined);

  for (let i = period - 1; i < closes.length; i++) {
    const mean = sma[i];
    if (mean === undefined) continue;

    let varianceSum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      varianceSum += Math.pow(closes[j] - mean, 2);
    }
    const stdDev = Math.sqrt(varianceSum / period);
    upper[i] = mean + stdDevMultiplier * stdDev;
    lower[i] = mean - stdDevMultiplier * stdDev;
  }

  return { upper, middle: sma, lower };
}

/**
 * Average True Range (ATR)
 */
export function calculateATR(candles: Candle[], period: number = 14): (number | undefined)[] {
  const result: (number | undefined)[] = new Array(candles.length).fill(undefined);
  if (candles.length < 2) return result;

  const tr: number[] = [candles[0].high - candles[0].low];
  for (let i = 1; i < candles.length; i++) {
    const current = candles[i];
    const prevClose = candles[i - 1].close;
    const trueRange = Math.max(
      current.high - current.low,
      Math.abs(current.high - prevClose),
      Math.abs(current.low - prevClose)
    );
    tr.push(trueRange);
  }

  if (tr.length < period) return result;

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += tr[i];
  }
  let prevATR = sum / period;
  result[period - 1] = prevATR;

  for (let i = period; i < tr.length; i++) {
    const currentATR = (prevATR * (period - 1) + tr[i]) / period;
    result[i] = currentATR;
    prevATR = currentATR;
  }

  return result;
}

/**
 * Compute full indicator snapshot list for a candle series
 */
export function computeAllIndicators(candles: Candle[]): IndicatorValues[] {
  if (!candles || candles.length === 0) return [];

  const closes = candles.map(c => c.close);
  const volumes = candles.map(c => c.volume);

  const rsi = calculateRSI(closes, 14);
  const macdData = calculateMACD(closes, 12, 26, 9);
  const ema20 = calculateEMA(closes, 20);
  const ema50 = calculateEMA(closes, 50);
  const ema200 = calculateEMA(closes, 200);
  const bb = calculateBollingerBands(closes, 20, 2);
  const atr = calculateATR(candles, 14);
  const volumeSma = calculateSMA(volumes, 20);

  return candles.map((c, i) => ({
    time: c.time,
    rsi: rsi[i],
    macd: macdData.macd[i],
    macdSignal: macdData.signal[i],
    macdHist: macdData.histogram[i],
    ema20: ema20[i],
    ema50: ema50[i],
    ema200: ema200[i],
    sma20: bb.middle[i],
    bbUpper: bb.upper[i],
    bbMiddle: bb.middle[i],
    bbLower: bb.lower[i],
    atr: atr[i],
    volumeSma: volumeSma[i]
  }));
}
