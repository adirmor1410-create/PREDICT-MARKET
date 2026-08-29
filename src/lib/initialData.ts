import { AlertLog, AlertRule, Candle, SymbolInfo, UserSettings } from '../types/market';

export const INITIAL_SYMBOLS: SymbolInfo[] = [
  // Crypto
  {
    id: 'sym-btcusdt',
    ticker: 'BTCUSDT',
    name: 'Bitcoin / TetherUS',
    nameHe: 'ביטקוין / דולר',
    assetType: 'crypto',
    exchange: 'Binance',
    price: 88450.00,
    change24h: 2.85,
    high24h: 89600.00,
    low24h: 86900.00,
    volume24h: 3845020000,
    lastUpdated: new Date().toLocaleTimeString('he-IL'),
    sparkline: [86900, 87200, 87800, 87500, 88100, 88900, 88450]
  },
  {
    id: 'sym-ethusdt',
    ticker: 'ETHUSDT',
    name: 'Ethereum / TetherUS',
    nameHe: 'איטריום / דולר',
    assetType: 'crypto',
    exchange: 'Binance',
    price: 2280.50,
    change24h: 1.95,
    high24h: 2340.00,
    low24h: 2220.00,
    volume24h: 1424500000,
    lastUpdated: new Date().toLocaleTimeString('he-IL'),
    sparkline: [2220, 2240, 2260, 2250, 2290, 2310, 2280.5]
  },
  {
    id: 'sym-solusdt',
    ticker: 'SOLUSDT',
    name: 'Solana / TetherUS',
    nameHe: 'סולאנה / דולר',
    assetType: 'crypto',
    exchange: 'Binance',
    price: 142.80,
    change24h: 4.15,
    high24h: 146.20,
    low24h: 138.50,
    volume24h: 650120000,
    lastUpdated: new Date().toLocaleTimeString('he-IL'),
    sparkline: [138, 140, 143, 141, 144, 145, 142.8]
  },
  {
    id: 'sym-bnbusdt',
    ticker: 'BNBUSDT',
    name: 'BNB / TetherUS',
    nameHe: 'בי-אן-בי / דולר',
    assetType: 'crypto',
    exchange: 'Binance',
    price: 610.40,
    change24h: 0.85,
    high24h: 618.00,
    low24h: 602.20,
    volume24h: 310400000,
    lastUpdated: new Date().toLocaleTimeString('he-IL'),
    sparkline: [602, 606, 609, 607, 612, 615, 610.4]
  },
  {
    id: 'sym-xrpusdt',
    ticker: 'XRPUSDT',
    name: 'XRP / TetherUS',
    nameHe: 'ריפל / דולר',
    assetType: 'crypto',
    exchange: 'Binance',
    price: 2.18,
    change24h: 5.40,
    high24h: 2.29,
    low24h: 2.05,
    volume24h: 890000000,
    lastUpdated: new Date().toLocaleTimeString('he-IL'),
    sparkline: [2.05, 2.09, 2.14, 2.12, 2.21, 2.25, 2.18]
  },
  // Stocks
  {
    id: 'sym-nvda',
    ticker: 'NVDA',
    name: 'NVIDIA Corporation',
    nameHe: 'אנבידיה',
    assetType: 'stock',
    exchange: 'NASDAQ',
    price: 128.45,
    change24h: 4.62,
    high24h: 130.20,
    low24h: 122.80,
    volume24h: 58200000,
    lastUpdated: new Date().toLocaleTimeString('he-IL'),
    sparkline: [123, 124, 126, 125, 127, 129, 128.45]
  },
  {
    id: 'sym-aapl',
    ticker: 'AAPL',
    name: 'Apple Inc.',
    nameHe: 'אפל',
    assetType: 'stock',
    exchange: 'NASDAQ',
    price: 224.80,
    change24h: 1.15,
    high24h: 226.50,
    low24h: 222.10,
    volume24h: 34100000,
    lastUpdated: new Date().toLocaleTimeString('he-IL'),
    sparkline: [222, 223, 224, 223.5, 225, 226, 224.8]
  },
  {
    id: 'sym-tsla',
    ticker: 'TSLA',
    name: 'Tesla, Inc.',
    nameHe: 'טסלה',
    assetType: 'stock',
    exchange: 'NASDAQ',
    price: 215.30,
    change24h: -2.40,
    high24h: 223.40,
    low24h: 212.50,
    volume24h: 49800000,
    lastUpdated: new Date().toLocaleTimeString('he-IL'),
    sparkline: [222, 220, 218, 221, 216, 214, 215.3]
  },
  {
    id: 'sym-msft',
    ticker: 'MSFT',
    name: 'Microsoft Corporation',
    nameHe: 'מיקרוסופט',
    assetType: 'stock',
    exchange: 'NASDAQ',
    price: 418.60,
    change24h: 0.78,
    high24h: 421.00,
    low24h: 416.20,
    volume24h: 19500000,
    lastUpdated: new Date().toLocaleTimeString('he-IL'),
    sparkline: [416, 417, 419, 418, 420, 419, 418.6]
  },
  // Forex & Commodities
  {
    id: 'sym-eurusd',
    ticker: 'EUR/USD',
    name: 'Euro / US Dollar',
    nameHe: 'אירו / דולר',
    assetType: 'forex',
    exchange: 'FXCM',
    price: 1.0874,
    change24h: 0.22,
    high24h: 1.0910,
    low24h: 1.0845,
    volume24h: 120000000,
    lastUpdated: new Date().toLocaleTimeString('he-IL'),
    sparkline: [1.085, 1.086, 1.088, 1.087, 1.089, 1.088, 1.0874]
  },
  {
    id: 'sym-xauusd',
    ticker: 'XAU/USD',
    name: 'Gold / US Dollar',
    nameHe: 'זהב / דולר',
    assetType: 'forex',
    exchange: 'Spot Gold',
    price: 2514.80,
    change24h: 1.45,
    high24h: 2528.00,
    low24h: 2488.50,
    volume24h: 88000000,
    lastUpdated: new Date().toLocaleTimeString('he-IL'),
    sparkline: [2490, 2495, 2505, 2500, 2518, 2522, 2514.8]
  }
];

export const INITIAL_ALERT_RULES: AlertRule[] = [
  {
    id: 'rule-1',
    symbolId: 'sym-btcusdt',
    symbolTicker: 'BTCUSDT',
    strategyId: 'strat-rsi-macd',
    minConfidence: 75,
    channels: ['in_app', 'telegram'],
    isActive: true,
    cooldownMinutes: 15
  },
  {
    id: 'rule-2',
    symbolId: 'sym-ethusdt',
    symbolTicker: 'ETHUSDT',
    strategyId: 'strat-ema-cross',
    minConfidence: 70,
    channels: ['in_app'],
    isActive: true,
    cooldownMinutes: 30
  },
  {
    id: 'rule-3',
    symbolId: 'sym-nvda',
    symbolTicker: 'NVDA',
    strategyId: 'strat-composite',
    minConfidence: 80,
    channels: ['in_app', 'telegram', 'email'],
    isActive: true,
    cooldownMinutes: 60
  }
];

export const INITIAL_ALERT_LOGS: AlertLog[] = [
  {
    id: 'log-1',
    symbolTicker: 'BTCUSDT',
    strategyName: 'שילוב מומנטום והיפוך RSI + MACD',
    signalType: 'BUY',
    confidenceScore: 88,
    price: 64280.50,
    channel: 'telegram',
    status: 'delivered',
    message: 'סיגנל קנייה חזק על ביטקוין: RSI Oversold + Bullish MACD Crossover',
    timestamp: '19:42:15'
  },
  {
    id: 'log-2',
    symbolTicker: 'SOLUSDT',
    strategyName: 'פריצת מגמה והתרחבות תנודתיות ATR',
    signalType: 'BUY',
    confidenceScore: 82,
    price: 154.20,
    channel: 'in_app',
    status: 'sent',
    message: 'סיגנל פריצה על סולאנה: גידול בנפח המסחר + שבירת התנגדות',
    timestamp: '19:35:00'
  },
  {
    id: 'log-3',
    symbolTicker: 'TSLA',
    strategyName: 'מגמה וחציית ממוצעים EMA 50/200',
    signalType: 'SELL',
    confidenceScore: 78,
    price: 215.30,
    channel: 'email',
    status: 'sent',
    message: 'סיגנל מכירה על טסלה: שבירת ממוצע נע 50 מטה עם ירידה במומנטום',
    timestamp: '18:50:22'
  }
];

export const DEFAULT_USER_SETTINGS: UserSettings = {
  defaultRiskPercent: 2.0,
  defaultTakeProfitRR: 1.5,
  telegramBotToken: '7192847192:AAFxEXAMPLE_KEY_DEMO',
  telegramChatId: '89127491',
  email: 'trader@marketanalysis.com',
  soundEnabled: true,
  language: 'he',
  theme: 'dark',
  liveWebSocketEnabled: true
};

/**
 * Generate synthetic or augmented OHLCV historical candles with realistic physics
 */
export function generateCandles(
  basePrice: number,
  count: number = 80,
  timeframeMinutes: number = 60,
  volatilityPct?: number
): Candle[] {
  // Determine realistic volatility based on price level
  const defaultVol = basePrice < 5 ? 0.0004 : basePrice > 1000 ? 0.003 : 0.002;
  const vol = volatilityPct !== undefined ? volatilityPct : defaultVol;

  const now = Math.floor(Date.now() / 1000);
  const stepSeconds = timeframeMinutes * 60;

  // Build price series backwards starting from basePrice
  const prices: number[] = [basePrice];
  let curr = basePrice;

  for (let i = 1; i < count; i++) {
    const wave = Math.sin(i / 8) * (vol * 0.4);
    const noise = (Math.random() - 0.5) * vol * 1.5;
    const delta = wave + noise;
    curr = curr / (1 + delta);
    prices.unshift(curr);
  }

  const candles: Candle[] = [];
  for (let i = 0; i < count; i++) {
    const time = now - (count - 1 - i) * stepSeconds;
    const open = i === 0 ? prices[0] : prices[i - 1];
    const close = prices[i];
    const wick = Math.abs(close - open) * 0.6 + open * vol * 0.3;
    const high = Math.max(open, close) + Math.random() * wick;
    const low = Math.min(open, close) - Math.random() * wick;
    const volume = Math.floor(Math.random() * 5000 + 1000);

    const precision = basePrice < 5 ? 5 : basePrice > 1000 ? 2 : 2;

    candles.push({
      time,
      open: Number(open.toFixed(precision)),
      high: Number(high.toFixed(precision)),
      low: Number(low.toFixed(precision)),
      close: Number(close.toFixed(precision)),
      volume
    });
  }

  return candles;
}
