import React, { useEffect, useRef } from 'react';
import { createChart, IChartApi, ColorType } from 'lightweight-charts';

interface EquityCurveChartProps {
  data: { time: string; equity: number }[];
  initialCapital: number;
}

export const EquityCurveChart: React.FC<EquityCurveChartProps> = ({ data, initialCapital }) => {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    if (!chartContainerRef.current || data.length === 0) return;

    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
    }

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#0B0F19' },
        textColor: '#94A3B8',
        fontSize: 12
      },
      grid: {
        vertLines: { color: 'rgba(30, 41, 59, 0.4)' },
        horzLines: { color: 'rgba(30, 41, 59, 0.4)' }
      },
      rightPriceScale: {
        borderColor: '#1E293B'
      },
      timeScale: {
        borderColor: '#1E293B',
        timeVisible: false
      }
    });

    chartRef.current = chart;

    const areaSeries = chart.addAreaSeries({
      topColor: 'rgba(16, 185, 129, 0.4)',
      bottomColor: 'rgba(16, 185, 129, 0.02)',
      lineColor: '#10B981',
      lineWidth: 2,
      priceFormat: {
        type: 'price',
        precision: 2,
        minMove: 0.01,
      }
    });

    // Format data points with numeric time index
    const formattedData = data.map((d, index) => ({
      time: (index + 1) as any,
      value: d.equity
    }));

    areaSeries.setData(formattedData);

    // Initial baseline
    const baseline = chart.addLineSeries({
      color: '#64748B',
      lineWidth: 1,
      lineStyle: 2,
      priceLineVisible: false
    });
    baseline.setData(formattedData.map(d => ({ time: d.time, value: initialCapital })));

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
  }, [data, initialCapital]);

  return (
    <div className="w-full h-72 rounded-xl bg-[#0B0F19] border border-[#1E293D] p-3 overflow-hidden shadow-inner">
      <div className="flex items-center justify-between mb-2 px-1">
        <span className="text-xs font-mono text-slate-400 font-bold">עקומת הון מודלקת (Equity Curve)</span>
        <span className="text-xs font-mono text-slate-500">הון בסיס: ${initialCapital.toLocaleString()}</span>
      </div>
      <div ref={chartContainerRef} className="w-full h-60" />
    </div>
  );
};
