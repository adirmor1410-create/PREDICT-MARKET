export type AssetType = 'crypto' | 'stock' | 'forex';
export type Timeframe = '1m' | '5m' | '15m' | '1h' | '4h' | '1d';
export type SignalType = 'BUY' | 'SELL' | 'HOLD';
export type AlertChannel = 'in_app' | 'telegram' | 'email' | 'push';

export interface SymbolInfo {
  id: string;
  ticker: string;
  name: string;
  nameHe?: string;
  assetType: AssetType;
  exchange: string;
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  lastUpdated: string;
  sparkline?: number[];
}

export interface Candle {
  time: number; // Unix timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface IndicatorValues {
  time: number;
  rsi?: number;
  macd?: number;
  macdSignal?: number;
  macdHist?: number;
  ema20?: number;
  ema50?: number;
  ema200?: number;
  sma20?: number;
  bbUpper?: number;
  bbMiddle?: number;
  bbLower?: number;
  atr?: number;
  adx?: number;
  volumeSma?: number;
}

export interface SignalResult {
  id: string;
  symbolId: string;
  ticker: string;
  strategyId: string;
  strategyName: string;
  timestamp: string;
  timeframe: Timeframe;
  signalType: SignalType;
  confidenceScore: number; // 0 to 100
  priceAtSignal: number;
  suggestedStopLoss: number;
  suggestedTakeProfit1: number;
  suggestedTakeProfit2: number;
  riskRewardRatio: number;
  reasons: string[];
  indicatorsSnapshot: {
    rsi?: number;
    macd?: number;
    macdSignal?: number;
    ema50?: number;
    ema200?: number;
    close?: number;
    atr?: number;
    bbPosition?: string;
  };
}

export interface Strategy {
  id: string;
  name: string;
  nameHe: string;
  description: string;
  descriptionHe: string;
  category: 'momentum' | 'trend' | 'volatility' | 'composite';
  isActive: boolean;
  minConfidence: number;
  parameters: {
    rsiPeriod?: number;
    rsiOversold?: number;
    rsiOverbought?: number;
    emaFast?: number;
    emaSlow?: number;
    emaTrend?: number;
    macdFast?: number;
    macdSlow?: number;
    macdSignal?: number;
    bbPeriod?: number;
    bbStdDev?: number;
    atrPeriod?: number;
    atrMultiplier?: number;
    requireMultiTimeframe?: boolean;
  };
}

export interface BacktestConfig {
  strategyId: string;
  symbolId: string;
  timeframe: Timeframe;
  initialCapital: number;
  positionSizePercent: number;
  feePercent: number;
  slippagePercent: number;
  dateRangeDays: number;
}

export interface BacktestTrade {
  id: string;
  entryDate: string;
  exitDate: string;
  entryPrice: number;
  exitPrice: number;
  type: 'BUY' | 'SELL';
  pnl: number;
  pnlPercent: number;
  reason: string;
  durationCandles: number;
}

export interface BacktestResult {
  id: string;
  strategyId: string;
  strategyName: string;
  symbolId: string;
  ticker: string;
  config: BacktestConfig;
  totalReturn: number;
  totalReturnPercent: number;
  winRate: number; // 0 to 100
  sharpeRatio: number;
  maxDrawdown: number;
  profitFactor: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  avgWinPercent: number;
  avgLossPercent: number;
  equityCurve: { time: string; equity: number }[];
  trades: BacktestTrade[];
}

export interface AlertRule {
  id: string;
  symbolId: string;
  symbolTicker: string;
  strategyId: string;
  minConfidence: number;
  channels: AlertChannel[];
  isActive: boolean;
  cooldownMinutes: number;
  lastTriggered?: string;
}

export interface AlertLog {
  id: string;
  ruleId?: string;
  symbolTicker: string;
  strategyName: string;
  signalType: SignalType;
  confidenceScore: number;
  price: number;
  channel: AlertChannel;
  status: 'sent' | 'failed' | 'delivered';
  message: string;
  timestamp: string;
}

export interface UserSettings {
  defaultRiskPercent: number;
  defaultTakeProfitRR: number;
  telegramBotToken: string;
  telegramChatId: string;
  email: string;
  soundEnabled: boolean;
  language: 'he' | 'en';
  theme: 'dark' | 'navy';
  liveWebSocketEnabled: boolean;
}
