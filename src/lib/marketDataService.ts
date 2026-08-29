import { Candle, SignalResult, SymbolInfo, Timeframe } from '../types/market';
import { INITIAL_SYMBOLS, generateCandles } from './initialData';
import { DEFAULT_STRATEGIES, evaluateStrategy } from './strategyEngine';

type PriceUpdateListener = (symbols: SymbolInfo[]) => void;
type CandleUpdateListener = (symbolId: string, timeframe: Timeframe, candles: Candle[]) => void;
type SignalListener = (signal: SignalResult) => void;

class MarketDataService {
  private symbols: SymbolInfo[] = [...INITIAL_SYMBOLS];
  private candleCache: Map<string, Candle[]> = new Map(); // key: symbolId-timeframe
  private priceListeners: Set<PriceUpdateListener> = new Set();
  private candleListeners: Set<CandleUpdateListener> = new Set();
  private signalListeners: Set<SignalListener> = new Set();
  private ws: WebSocket | null = null;
  private simulationInterval: any = null;
  private isWsEnabled: boolean = true;

  constructor() {
    this.initCandles();
    this.fetchRealBinanceData();
    this.startLiveFeed();
  }

  private initCandles() {
    for (const sym of this.symbols) {
      const timeframes: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1d'];
      for (const tf of timeframes) {
        const minutes = tf === '1m' ? 1 : tf === '5m' ? 5 : tf === '15m' ? 15 : tf === '1h' ? 60 : tf === '4h' ? 240 : 1440;
        this.candleCache.set(`${sym.id}-${tf}`, generateCandles(sym.price, 80, minutes));
      }
    }
  }

  private mapSymbolToBinance(symbolId: string): string | null {
    const map: Record<string, string> = {
      'sym-btcusdt': 'BTCUSDT',
      'sym-ethusdt': 'ETHUSDT',
      'sym-solusdt': 'SOLUSDT',
      'sym-bnbusdt': 'BNBUSDT',
      'sym-xrpusdt': 'XRPUSDT',
      'sym-eurusd': 'EURUSDT',
      'sym-xauusd': 'PAXGUSDT'
    };
    return map[symbolId] || null;
  }

  // Fetch real-world crypto prices & candles immediately from Binance public REST API
  public async fetchRealBinanceData() {
    if (typeof window === 'undefined') return;

    try {
      // 1. Fetch 24hr ticker quotes
      const res = await fetch('https://api.binance.com/api/v3/ticker/24hr');
      if (res.ok) {
        const data = await res.json();
        const cryptoMap = new Map<string, any>();
        if (Array.isArray(data)) {
          data.forEach(item => cryptoMap.set(item.symbol.toUpperCase(), item));
        }

        this.symbols = this.symbols.map(sym => {
          const binanceSym = this.mapSymbolToBinance(sym.id);
          const live = binanceSym ? cryptoMap.get(binanceSym) : null;
          if (live) {
            const price = parseFloat(live.lastPrice);
            const change24h = parseFloat(live.priceChangePercent);
            const high24h = parseFloat(live.highPrice);
            const low24h = parseFloat(live.lowPrice);
            const volume24h = parseFloat(live.quoteVolume);
            const spark = sym.sparkline ? [...sym.sparkline.slice(1), price] : [price];

            return {
              ...sym,
              price,
              change24h,
              high24h,
              low24h,
              volume24h,
              lastUpdated: new Date().toLocaleTimeString('he-IL'),
              sparkline: spark
            };
          }
          return sym;
        });

        this.notifyPrices();
      }

      // 2. Fetch real klines/candles for active symbols
      for (const sym of this.symbols) {
        const binanceSym = this.mapSymbolToBinance(sym.id);
        if (binanceSym) {
          this.fetchRealKlines(sym.id, binanceSym, '1h');
        }
      }
    } catch (e) {
      console.warn('Binance REST fetch fallback:', e);
    }
  }

  public async fetchCandlesAsync(symbolId: string, timeframe: Timeframe = '1h'): Promise<Candle[]> {
    const binanceSym = this.mapSymbolToBinance(symbolId);
    if (binanceSym) {
      const realCandles = await this.fetchRealKlines(symbolId, binanceSym, timeframe);
      if (realCandles && realCandles.length > 0) {
        return realCandles;
      }
    }

    return this.getCandles(symbolId, timeframe);
  }

  private async fetchRealKlines(symbolId: string, binanceSymbol: string, timeframe: Timeframe): Promise<Candle[] | null> {
    try {
      const interval = timeframe;
      const res = await fetch(`https://api.binance.com/api/v3/klines?symbol=${binanceSymbol}&interval=${interval}&limit=100`);
      if (res.ok) {
        const rawKlines = await res.json();
        if (Array.isArray(rawKlines) && rawKlines.length > 0) {
          const realCandles: Candle[] = rawKlines.map(k => ({
            time: Math.floor(k[0] / 1000),
            open: parseFloat(k[1]),
            high: parseFloat(k[2]),
            low: parseFloat(k[3]),
            close: parseFloat(k[4]),
            volume: parseFloat(k[5])
          }));

          const key = `${symbolId}-${timeframe}`;
          this.candleCache.set(key, realCandles);
          
          const last = realCandles[realCandles.length - 1];
          if (last) {
            this.updateSymbolPrice(binanceSymbol, last.close, 0, last.high, last.low, last.volume);
          }

          // Notify candle listeners
          this.candleListeners.forEach(fn => fn(symbolId, timeframe, realCandles));
          return realCandles;
        }
      }
    } catch (e) {
      // ignore
    }
    return null;
  }

  public getSymbols(): SymbolInfo[] {
    return [...this.symbols];
  }

  public getSymbol(id: string): SymbolInfo | undefined {
    return this.symbols.find(s => s.id === id);
  }

  public getCandles(symbolId: string, timeframe: Timeframe = '1h'): Candle[] {
    const key = `${symbolId}-${timeframe}`;
    if (!this.candleCache.has(key)) {
      const sym = this.getSymbol(symbolId);
      const base = sym ? sym.price : 100;
      const minutes = timeframe === '1m' ? 1 : timeframe === '5m' ? 5 : timeframe === '15m' ? 15 : timeframe === '1h' ? 60 : timeframe === '4h' ? 240 : 1440;
      this.candleCache.set(key, generateCandles(base, 80, minutes));
    }
    return [...(this.candleCache.get(key) || [])];
  }

  public subscribePrices(listener: PriceUpdateListener): () => void {
    this.priceListeners.add(listener);
    listener(this.symbols);
    return () => this.priceListeners.delete(listener);
  }

  public subscribeCandles(listener: CandleUpdateListener): () => void {
    this.candleListeners.add(listener);
    return () => this.candleListeners.delete(listener);
  }

  public subscribeSignals(listener: SignalListener): () => void {
    this.signalListeners.add(listener);
    return () => this.signalListeners.delete(listener);
  }

  public setWebSocketEnabled(enabled: boolean) {
    this.isWsEnabled = enabled;
    if (!enabled && this.ws) {
      this.ws.close();
      this.ws = null;
    } else if (enabled && !this.ws) {
      this.connectBinanceWs();
    }
  }

  private startLiveFeed() {
    this.connectBinanceWs();
    this.startSimulationPulse();
    // Continuously poll Binance 24hr ticker quotes every 3 seconds
    setInterval(() => {
      this.fetchRealBinanceData();
    }, 3000);
  }

  private connectBinanceWs() {
    if (!this.isWsEnabled || typeof window === 'undefined') return;

    try {
      const streams = 'btcusdt@ticker/ethusdt@ticker/solusdt@ticker/bnbusdt@ticker/xrpusdt@ticker/eurusdt@ticker/paxgusdt@ticker';
      const wsUrl = `wss://stream.binance.com:9443/ws/${streams}`;
      
      this.ws = new WebSocket(wsUrl);

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data && data.s) {
            const ticker = data.s.toUpperCase();
            const lastPrice = parseFloat(data.c);
            const priceChangePct = parseFloat(data.P);
            const highPrice = parseFloat(data.h);
            const lowPrice = parseFloat(data.l);
            const volume = parseFloat(data.q);

            this.updateSymbolPrice(ticker, lastPrice, priceChangePct, highPrice, lowPrice, volume);
          }
        } catch (e) {
          // ignore
        }
      };

      this.ws.onerror = () => {};

      this.ws.onclose = () => {
        if (this.isWsEnabled) {
          setTimeout(() => this.connectBinanceWs(), 4000);
        }
      };
    } catch (err) {
      // Fallback
    }
  }

  private startSimulationPulse() {
    // Tick non-crypto symbols (and crypto if offline) every 2.5 seconds
    this.simulationInterval = setInterval(() => {
      const updatedSymbols = [...this.symbols];
      let changed = false;

      for (let i = 0; i < updatedSymbols.length; i++) {
        const sym = updatedSymbols[i];
        if (sym.assetType !== 'crypto' || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
          const deltaPct = (Math.random() - 0.495) * (sym.assetType === 'crypto' ? 0.001 : 0.0004);
          const newPrice = Number((sym.price * (1 + deltaPct)).toFixed(sym.price > 500 ? 2 : 4));
          const newChange = Number((sym.change24h + deltaPct * 10).toFixed(2));
          const newHigh = Math.max(sym.high24h, newPrice);
          const newLow = Math.min(sym.low24h, newPrice);

          const spark = sym.sparkline ? [...sym.sparkline.slice(1), newPrice] : [newPrice];

          updatedSymbols[i] = {
            ...sym,
            price: newPrice,
            change24h: newChange,
            high24h: newHigh,
            low24h: newLow,
            lastUpdated: new Date().toLocaleTimeString('he-IL'),
            sparkline: spark
          };

          this.updateActiveCandle(sym.id, newPrice);
          changed = true;
        }
      }

      if (changed) {
        this.symbols = updatedSymbols;
        this.notifyPrices();
      }
    }, 2500);
  }

  private updateSymbolPrice(
    ticker: string,
    price: number,
    change24h: number,
    high: number,
    low: number,
    volume: number
  ) {
    let changed = false;
    this.symbols = this.symbols.map(sym => {
      const binanceSym = this.mapSymbolToBinance(sym.id);
      const symTickerClean = sym.ticker.replace('/', '').toUpperCase();
      if ((binanceSym && binanceSym.toUpperCase() === ticker.toUpperCase()) || symTickerClean === ticker.toUpperCase()) {
        changed = true;
        const spark = sym.sparkline ? [...sym.sparkline.slice(1), price] : [price];
        this.updateActiveCandle(sym.id, price);
        return {
          ...sym,
          price,
          change24h: change24h || sym.change24h,
          high24h: Math.max(high || sym.high24h, price),
          low24h: Math.min(low || sym.low24h, price),
          volume24h: volume || sym.volume24h,
          lastUpdated: new Date().toLocaleTimeString('he-IL'),
          sparkline: spark
        };
      }
      return sym;
    });

    if (changed) {
      this.notifyPrices();
    }
  }

  private updateActiveCandle(symbolId: string, currentPrice: number) {
    const timeframes: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1d'];
    for (const tf of timeframes) {
      const key = `${symbolId}-${tf}`;
      const candles = this.candleCache.get(key);
      if (candles && candles.length > 0) {
        const last = candles[candles.length - 1];
        last.close = currentPrice;
        last.high = Math.max(last.high, currentPrice);
        last.low = Math.min(last.low, currentPrice);
      }
    }
  }

  private notifyPrices() {
    this.priceListeners.forEach(listener => listener(this.symbols));
  }
}

export const marketDataService = new MarketDataService();
