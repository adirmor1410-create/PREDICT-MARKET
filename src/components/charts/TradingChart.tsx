import React, { useEffect, useRef, useState } from 'react';
import { createChart, IChartApi, ISeriesApi, ColorType, CrosshairMode } from 'lightweight-charts';
import { Candle, Timeframe } from '../../types/market';
import { computeAllIndicators } from '../../lib/indicators';
import { Layers, Maximize2, HelpCircle, BookOpen } from 'lucide-react';
import { COLORS } from '../../lib/vantageTokens';

interface TradingChartProps {
  candles: Candle[];
  ticker: string;
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  currentPrice: number;
  onOpenGuide?: (indicatorId?: string) => void;
}

export const TradingChart: React.FC<TradingChartProps> = ({
  candles,
  ticker,
  timeframe,
  onTimeframeChange,
  currentPrice,
  onOpenGuide
}) => {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const rsiContainerRef = useRef<HTMLDivElement>(null);

  const chartRef = useRef<IChartApi | null>(null);
  const rsiChartRef = useRef<IChartApi | null>(null);

  // Indicator Toggles
  const [showEMA20, setShowEMA20] = useState(true);
  const [showEMA50, setShowEMA50] = useState(true);
  const [showVolume, setShowVolume] = useState(true);
  const [showRSI, setShowRSI] = useState(true);

  const timeframes: { id: Timeframe; label: string }[] = [
    { id: '1m', label: '1m' },
    { id: '5m', label: '5m' },
    { id: '15m', label: '15m' },
    { id: '1h', label: '1h' },
    { id: '4h', label: '4h' },
    { id: '1d', label: '1d' },
  ];

  const isForex = currentPrice < 10;
  const precision = isForex ? 5 : currentPrice < 500 ? 2 : 2;
  const minMove = isForex ? 0.00001 : 0.01;

  // Initialize and update Main Candlestick Chart
  useEffect(() => {
    if (!chartContainerRef.current || candles.length === 0) return;

    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
    }

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: COLORS.surface },
        textColor: COLORS.textMuted,
        fontSize: 11,
        fontFamily: 'JetBrains Mono, monospace'
      },
      grid: {
        vertLines: { color: 'rgba(35, 40, 48, 0.6)' },
        horzLines: { color: 'rgba(35, 40, 48, 0.6)' }
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: COLORS.textMuted, width: 1, style: 2 },
        horzLine: { color: COLORS.textMuted, width: 1, style: 2 }
      },
      rightPriceScale: {
        borderColor: COLORS.border,
        scaleMargins: { top: 0.08, bottom: 0.2 },
        alignLabels: true,
      },
      timeScale: {
        borderColor: COLORS.border,
        timeVisible: true,
        secondsVisible: false
      },
      handleScroll: true,
      handleScale: true
    });

    chartRef.current = chart;

    // Candlestick series with exact TradingView colors
    const candleSeries = chart.addCandlestickSeries({
      upColor: COLORS.buy,
      downColor: COLORS.sell,
      borderUpColor: COLORS.buy,
      borderDownColor: COLORS.sell,
      wickUpColor: COLORS.buy,
      wickDownColor: COLORS.sell,
      priceFormat: {
        type: 'price',
        precision,
        minMove
      }
    });

    // Format candles for lightweight-charts
    const formattedCandles = candles.map(c => ({
      time: (typeof c.time === 'number' ? c.time : Math.floor(new Date(c.time).getTime() / 1000)) as any,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close
    })).sort((a, b) => (a.time as number) - (b.time as number));

    candleSeries.setData(formattedCandles);

    // Compute indicators
    const indicators = computeAllIndicators(candles);

    // Volume Series
    if (showVolume) {
      const volumeSeries = chart.addHistogramSeries({
        priceFormat: { type: 'volume' },
        priceScaleId: '',
      });
      volumeSeries.priceScale().applyOptions({
        scaleMargins: { top: 0.82, bottom: 0 }
      });
      const volData = candles.map(c => ({
        time: (typeof c.time === 'number' ? c.time : Math.floor(new Date(c.time).getTime() / 1000)) as any,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(46, 204, 143, 0.35)' : 'rgba(255, 84, 112, 0.35)'
      })).sort((a, b) => (a.time as number) - (b.time as number));
      volumeSeries.setData(volData);
    }

    // EMA 20 (Amber)
    if (showEMA20) {
      const ema20Series = chart.addLineSeries({
        color: COLORS.amber,
        lineWidth: 2,
        title: 'EMA 20',
        priceFormat: { type: 'price', precision, minMove }
      });
      const ema20Data = indicators
        .filter(ind => ind.ema20 !== undefined)
        .map(ind => ({ time: (typeof ind.time === 'number' ? ind.time : Math.floor(new Date(ind.time).getTime() / 1000)) as any, value: ind.ema20! }))
        .sort((a, b) => (a.time as number) - (b.time as number));
      ema20Series.setData(ema20Data);
    }

    // EMA 50 (Cyan)
    if (showEMA50) {
      const ema50Series = chart.addLineSeries({
        color: COLORS.cyan,
        lineWidth: 2,
        title: 'EMA 50',
        priceFormat: { type: 'price', precision, minMove }
      });
      const ema50Data = indicators
        .filter(ind => ind.ema50 !== undefined)
        .map(ind => ({ time: (typeof ind.time === 'number' ? ind.time : Math.floor(new Date(ind.time).getTime() / 1000)) as any, value: ind.ema50! }))
        .sort((a, b) => (a.time as number) - (b.time as number));
      ema50Series.setData(ema50Data);
    }

    chart.timeScale().fitContent();

    const handleResize = () => {
      if (chartContainerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: chartContainerRef.current.clientWidth,
          height: chartContainerRef.current.clientHeight
        });
      }
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(chartContainerRef.current);

    return () => {
      resizeObserver.disconnect();
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
      }
    };
  }, [candles, showEMA20, showEMA50, showVolume, precision, minMove]);

  // Sub-pane: RSI Chart
  useEffect(() => {
    if (!showRSI || !rsiContainerRef.current || candles.length === 0) return;

    if (rsiChartRef.current) {
      rsiChartRef.current.remove();
      rsiChartRef.current = null;
    }

    const rsiChart = createChart(rsiContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: COLORS.surface },
        textColor: COLORS.textMuted,
        fontSize: 10,
        fontFamily: 'JetBrains Mono, monospace'
      },
      grid: {
        vertLines: { color: 'rgba(35, 40, 48, 0.4)' },
        horzLines: { color: 'rgba(35, 40, 48, 0.4)' }
      },
      rightPriceScale: {
        borderColor: COLORS.border,
        scaleMargins: { top: 0.1, bottom: 0.1 }
      },
      timeScale: { visible: false },
      crosshair: { mode: CrosshairMode.Normal }
    });

    rsiChartRef.current = rsiChart;

    const rsiSeries = rsiChart.addLineSeries({
      color: COLORS.cyan,
      lineWidth: 2,
      title: 'RSI(14)'
    });

    const indicators = computeAllIndicators(candles);
    const rsiData = indicators
      .filter(ind => ind.rsi !== undefined)
      .map(ind => ({ time: (typeof ind.time === 'number' ? ind.time : Math.floor(new Date(ind.time).getTime() / 1000)) as any, value: ind.rsi! }))
      .sort((a, b) => (a.time as number) - (b.time as number));

    rsiSeries.setData(rsiData);

    // Overbought / Oversold threshold lines
    const overboughtLine = rsiChart.addLineSeries({
      color: 'rgba(255, 84, 112, 0.5)',
      lineWidth: 1,
      lineStyle: 2
    });
    const oversoldLine = rsiChart.addLineSeries({
      color: 'rgba(46, 204, 143, 0.5)',
      lineWidth: 1,
      lineStyle: 2
    });

    const times = rsiData.map(d => d.time);
    overboughtLine.setData(times.map(t => ({ time: t, value: 70 })));
    oversoldLine.setData(times.map(t => ({ time: t, value: 30 })));

    rsiChart.timeScale().fitContent();

    const handleResize = () => {
      if (rsiContainerRef.current && rsiChartRef.current) {
        rsiChartRef.current.applyOptions({
          width: rsiContainerRef.current.clientWidth,
          height: rsiContainerRef.current.clientHeight
        });
      }
    };
    const obs = new ResizeObserver(handleResize);
    obs.observe(rsiContainerRef.current);

    return () => {
      obs.disconnect();
      if (rsiChartRef.current) {
        rsiChartRef.current.remove();
        rsiChartRef.current = null;
      }
    };
  }, [candles, showRSI]);

  const fitCharts = () => {
    chartRef.current?.timeScale().fitContent();
    rsiChartRef.current?.timeScale().fitContent();
  };

  return (
    <div className="flex flex-col h-full rounded-2xl overflow-hidden font-data shadow-xl" style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}>
      {/* Chart Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5" style={{ backgroundColor: COLORS.void, borderBottom: `1px solid ${COLORS.border}` }}>
        {/* Timeframe Buttons */}
        <div className="flex items-center gap-1 p-1 rounded-lg" style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}>
          {timeframes.map((tf) => (
            <button
              key={tf.id}
              onClick={() => onTimeframeChange(tf.id)}
              className="px-2.5 py-1 text-xs font-semibold rounded-md transition-all font-data"
              style={{
                backgroundColor: timeframe === tf.id ? COLORS.amber : 'transparent',
                color: timeframe === tf.id ? COLORS.void : COLORS.textMuted
              }}
            >
              {tf.label}
            </button>
          ))}
        </div>

        {/* Indicator Toggles */}
        <div className="flex items-center flex-wrap gap-2 text-xs font-data">
          <button
            onClick={() => setShowEMA20(!showEMA20)}
            className="px-2.5 py-1 rounded-lg border transition-all flex items-center gap-1.5 font-semibold"
            style={{
              backgroundColor: showEMA20 ? 'rgba(255, 159, 10, 0.15)' : COLORS.surface,
              color: showEMA20 ? COLORS.amber : COLORS.textMuted,
              borderColor: showEMA20 ? COLORS.amber + '60' : COLORS.border
            }}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: COLORS.amber }}></span>
            EMA 20
          </button>

          <button
            onClick={() => setShowEMA50(!showEMA50)}
            className="px-2.5 py-1 rounded-lg border transition-all flex items-center gap-1.5 font-semibold"
            style={{
              backgroundColor: showEMA50 ? 'rgba(69, 217, 224, 0.15)' : COLORS.surface,
              color: showEMA50 ? COLORS.cyan : COLORS.textMuted,
              borderColor: showEMA50 ? COLORS.cyan + '60' : COLORS.border
            }}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: COLORS.cyan }}></span>
            EMA 50
          </button>

          <button
            onClick={() => setShowVolume(!showVolume)}
            className="px-2.5 py-1 rounded-lg border transition-all flex items-center gap-1.5 font-semibold"
            style={{
              backgroundColor: showVolume ? COLORS.raised : COLORS.surface,
              color: showVolume ? COLORS.textPrimary : COLORS.textMuted,
              borderColor: COLORS.border
            }}
          >
            Volume
          </button>

          <button
            onClick={() => setShowRSI(!showRSI)}
            className="px-2.5 py-1 rounded-lg border transition-all flex items-center gap-1.5 font-semibold"
            style={{
              backgroundColor: showRSI ? 'rgba(69, 217, 224, 0.15)' : COLORS.surface,
              color: showRSI ? COLORS.cyan : COLORS.textMuted,
              borderColor: showRSI ? COLORS.cyan + '60' : COLORS.border
            }}
          >
            RSI (14)
          </button>

          {onOpenGuide && (
            <button
              onClick={() => onOpenGuide()}
              className="px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 font-semibold"
              style={{
                backgroundColor: 'rgba(255, 159, 10, 0.15)',
                color: COLORS.amber,
                border: `1px solid ${COLORS.amber}50`
              }}
              title="מה אומרים האינדיקטורים? לחץ להסבר מלא"
            >
              <BookOpen size={13} />
              <span className="font-heebo">הסבר</span>
            </button>
          )}

          <button
            onClick={fitCharts}
            className="p-1.5 rounded-lg text-slate-400 transition-colors"
            style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}
            title="איפוס גודל גרף (Fit View)"
          >
            <Maximize2 size={13} />
          </button>
        </div>
      </div>

      {/* Main Candlestick Chart Area */}
      <div className="relative flex-1 min-h-[360px] w-full" ref={chartContainerRef} />

      {/* RSI Sub-pane */}
      {showRSI && (
        <div style={{ borderTop: `1px solid ${COLORS.border}`, backgroundColor: COLORS.void }}>
          <div className="flex items-center justify-between px-4 pt-1.5 text-[10px] font-data font-semibold" style={{ color: COLORS.cyan }}>
            <span>RSI (14) • 70/30 Thresholds</span>
          </div>
          <div className="h-20 w-full" ref={rsiContainerRef} />
        </div>
      )}
    </div>
  );
};
