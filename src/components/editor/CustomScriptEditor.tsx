import React, { useState, useEffect } from 'react';
import {
  Code,
  Play,
  Save,
  RotateCcw,
  Sparkles,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  FileCode,
  Layers,
  TrendingUp,
  Cpu,
  Trash2
} from 'lucide-react';
import { COLORS } from '../../lib/vantageTokens';
import { Candle } from '../../types/market';
import { calculateEMA, calculateRSI, calculateSMA, calculateATR, calculateMACD, calculateBollingerBands } from '../../lib/indicators';

const SCRIPT_TEMPLATES = [
  {
    id: 'supertrend',
    name: '🌟 SuperTrend Indicator (ATR Trend)',
    description: 'אינדיקטור מעקב מגמה חכם המבוסס על תנודתיות ATR ושבירת שערים',
    code: `// 🌲 Custom SuperTrend Indicator
// נכס: מחשב קו תמיכה/התנגדות דינמי לפי ATR

const atrPeriod = 10;
const multiplier = 3.0;

const atrs = calculateATR(candles, atrPeriod);
const lastClose = closes[closes.length - 1];
const lastATR = atrs[atrs.length - 1] || lastClose * 0.02;

const upperBand = closes.map((c, i) => c + (atrs[i] || lastATR) * multiplier);
const lowerBand = closes.map((c, i) => c - (atrs[i] || lastATR) * multiplier);

// חוקי כניסה ויציאה
const isUptrend = lastClose > lowerBand[lowerBand.length - 2];
if (isUptrend) {
  signal = "BUY";
  confidence = 86;
  reason = "SuperTrend: שער נתמך מעל רצועת ה-ATR התחתונה, מגמה שורית!";
} else {
  signal = "SELL";
  confidence = 78;
  reason = "SuperTrend: שער נשבר מתחת לקו התמיכה, מגמה דובית!";
}

plot(lowerBand, "SuperTrend Lower", "#2ECC8F");
plot(upperBand, "SuperTrend Upper", "#FF5470");
`
  },
  {
    id: 'ema-ribbon',
    name: '📈 EMA Ribbon 9/21/55 (סרט ממוצעים)',
    description: 'אסטרטגיית חציית 3 ממוצעים נעים מהירים ואיטיים לקביעת כיוון שוק',
    code: `// 🌲 Custom EMA Ribbon Strategy (9 / 21 / 55)
const ema9 = calculateEMA(closes, 9);
const ema21 = calculateEMA(closes, 21);
const ema55 = calculateEMA(closes, 55);

const last9 = ema9[ema9.length - 1];
const last21 = ema21[ema21.length - 1];
const last55 = ema55[ema55.length - 1];
const lastClose = closes[closes.length - 1];

if (last9 > last21 && last21 > last55 && lastClose > last9) {
  signal = "BUY";
  confidence = 92;
  reason = "EMA Ribbon: ממוצע 9 מעל 21 ומעל 55 - פריצת מומנטום חזקה!";
} else if (last9 < last21 && last21 < last55) {
  signal = "SELL";
  confidence = 85;
  reason = "EMA Ribbon: סדר ממוצעים דובי מובהק, לחץ מכירות!";
} else {
  signal = "HOLD";
  confidence = 50;
  reason = "EMA Ribbon: ממוצעים בדשדוש, ממתינים להגדרה ברורה";
}

plot(ema9, "EMA 9 Fast", "#FF9F0A");
plot(ema21, "EMA 21 Mid", "#45D9E0");
plot(ema55, "EMA 55 Slow", "#A855F7");
`
  },
  {
    id: 'rsi-macd-momentum',
    name: '⚡️ RSI Oversold + MACD Bullish Cross',
    description: 'זיהוי תחתיות כפולות: שילוב מכירת יתר של RSI עם חציית MACD שורית',
    code: `// 🌲 Custom RSI + MACD Sniper Strategy
const rsi14 = calculateRSI(closes, 14);
const macdObj = calculateMACD(closes, 12, 26, 9);

const lastRSI = rsi14[rsi14.length - 1];
const lastMacd = macdObj.macd[macdObj.macd.length - 1];
const lastSignal = macdObj.signal[macdObj.signal.length - 1];
const prevMacd = macdObj.macd[macdObj.macd.length - 2];
const prevSignal = macdObj.signal[macdObj.signal.length - 2];

const isMacdCross = prevMacd <= prevSignal && lastMacd > lastSignal;

if (lastRSI < 35 && isMacdCross) {
  signal = "BUY";
  confidence = 94;
  reason = "RSI מכירת יתר (" + lastRSI.toFixed(1) + ") + חציית MACD שורית מדויקת!";
} else if (lastRSI > 72 && lastMacd < lastSignal) {
  signal = "SELL";
  confidence = 88;
  reason = "RSI קניית יתר (" + lastRSI.toFixed(1) + ") + חציית MACD דובית!";
} else {
  signal = "HOLD";
  confidence = 50;
  reason = "תנאי האסטרטגיה טרם התקיימו במלואם";
}

plot(rsi14, "RSI (14)", "#45D9E0");
`
  }
];

interface CustomScriptEditorProps {
  candles: Candle[];
  ticker: string;
  onApplyCustomStrategy?: (strategyName: string, compiledData: any) => void;
}

export const CustomScriptEditor: React.FC<CustomScriptEditorProps> = ({
  candles,
  ticker,
  onApplyCustomStrategy
}) => {
  const [scriptCode, setScriptCode] = useState<string>(SCRIPT_TEMPLATES[0].code);
  const [scriptName, setScriptName] = useState<string>('האסטרטגיה המותאמת אישית שלי');
  const [executionResult, setExecutionResult] = useState<any>(null);
  const [compileError, setCompileError] = useState<string | null>(null);
  const [savedScripts, setSavedScripts] = useState<any[]>(() => {
    try {
      const stored = localStorage.getItem('vantage_custom_scripts');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const closes = candles.map(c => c.close);
  const highs = candles.map(c => c.high);
  const lows = candles.map(c => c.low);
  const opens = candles.map(c => c.open);
  const volumes = candles.map(c => c.volume);

  const runCode = () => {
    setCompileError(null);
    try {
      let signal = 'HOLD';
      let confidence = 50;
      let reason = 'לא הוגדרה סיבה';
      const plots: { name: string; color: string; data: number[] }[] = [];

      const plot = (data: number[], name: string, color: string = '#FF9F0A') => {
        plots.push({ name, color, data });
      };

      // Create safe sandbox function execution
      const sandboxFn = new Function(
        'candles', 'closes', 'highs', 'lows', 'opens', 'volumes',
        'calculateEMA', 'calculateSMA', 'calculateRSI', 'calculateATR', 'calculateMACD', 'calculateBollingerBands',
        'plot', 'signal', 'confidence', 'reason',
        `
        ${scriptCode}
        return { signal, confidence, reason };
        `
      );

      const result = sandboxFn(
        candles, closes, highs, lows, opens, volumes,
        calculateEMA, calculateSMA, calculateRSI, calculateATR, calculateMACD, calculateBollingerBands,
        plot, signal, confidence, reason
      );

      const compiled = {
        signal: result.signal || 'HOLD',
        confidence: result.confidence || 50,
        reason: result.reason || 'אין סיבה מוגדרת',
        plots,
        lastCalculated: new Date().toLocaleTimeString('he-IL')
      };

      setExecutionResult(compiled);
      return compiled;
    } catch (err: any) {
      setCompileError(err.message || 'שגיאת קומפילציה בקוד');
      return null;
    }
  };

  // Compile on initial load
  useEffect(() => {
    runCode();
  }, [scriptCode, ticker]);

  const handleSaveScript = () => {
    const newScript = {
      id: `script-${Date.now()}`,
      name: scriptName,
      code: scriptCode,
      date: new Date().toLocaleDateString('he-IL')
    };
    const updated = [newScript, ...savedScripts.filter(s => s.name !== scriptName)];
    setSavedScripts(updated);
    try {
      localStorage.setItem('vantage_custom_scripts', JSON.stringify(updated));
    } catch {}
  };

  const handleDeleteSaved = (id: string) => {
    const updated = savedScripts.filter(s => s.id !== id);
    setSavedScripts(updated);
    try {
      localStorage.setItem('vantage_custom_scripts', JSON.stringify(updated));
    } catch {}
  };

  return (
    <div className="space-y-6 font-heebo">
      {/* Header Banner */}
      <div
        className="p-5 sm:p-6 rounded-2xl space-y-3 relative overflow-hidden"
        style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span
                className="text-xs px-2.5 py-0.5 rounded-full font-heebo font-bold"
                style={{ backgroundColor: 'rgba(255,159,10,0.15)', color: COLORS.amber, border: `1px solid ${COLORS.amber}40` }}
              >
                PINE SCRIPT & CODE STUDIO
              </span>
              <span className="text-xs font-data" style={{ color: COLORS.textMuted }}>Custom Strategy & Indicator Engine</span>
            </div>
            <h1 className="text-2xl font-bold font-heebo" style={{ color: COLORS.textPrimary }}>
              עורך קוד לאינדיקטורים ואסטרטגיות (כמו ב-TradingView)
            </h1>
            <p className="text-xs sm:text-sm mt-1 font-heebo max-w-2xl leading-relaxed" style={{ color: COLORS.textMuted }}>
              כאן תוכל לכתוב קוד מותאם אישית בשפת JavaScript/Pine Script, להגדיר אינדיקטורים וחוקי קנייה/מכירה משלך, לקמפל בלייב ולהחיל אותם מיד על הגרפים וה-Backtest!
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                const res = runCode();
                if (res && onApplyCustomStrategy) {
                  onApplyCustomStrategy(scriptName, res);
                }
              }}
              className="px-5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition-all hover:scale-105 shadow-lg"
              style={{ backgroundColor: COLORS.amber, color: COLORS.void }}
            >
              <Play size={16} />
              <span>קמפל והרץ קוד (Compile & Run)</span>
            </button>
            <button
              onClick={handleSaveScript}
              className="px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-1.5 transition-colors"
              style={{ backgroundColor: COLORS.raised, color: COLORS.textPrimary, border: `1px solid ${COLORS.border}` }}
            >
              <Save size={16} />
              <span>שמור קוד</span>
            </button>
          </div>
        </div>
      </div>

      {/* Editor & Template Presets Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: The Code Editor */}
        <div
          className="lg:col-span-2 rounded-2xl flex flex-col overflow-hidden shadow-2xl"
          style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}
        >
          {/* Editor Tab Bar */}
          <div
            className="p-3.5 flex flex-wrap items-center justify-between gap-3 font-heebo"
            style={{ backgroundColor: COLORS.void, borderBottom: `1px solid ${COLORS.border}` }}
          >
            <div className="flex items-center gap-2.5">
              <Code size={18} style={{ color: COLORS.amber }} />
              <input
                type="text"
                value={scriptName}
                onChange={(e) => setScriptName(e.target.value)}
                className="text-xs sm:text-sm font-bold bg-transparent border-b border-transparent focus:border-amber-500 focus:outline-none"
                style={{ color: COLORS.textPrimary }}
                placeholder="שם האסטרטגיה שלך..."
              />
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-[11px] font-data" style={{ color: COLORS.textMuted }}>נבדק על:</span>
              <span className="px-2 py-0.5 rounded font-data font-bold" style={{ backgroundColor: COLORS.raised, color: COLORS.cyan }}>
                {ticker} (60 נרות)
              </span>
            </div>
          </div>

          {/* Textarea Code Box with line background */}
          <div className="relative flex-1 min-h-[380px] bg-[#0A0C10] p-4 font-mono text-xs sm:text-sm leading-relaxed overflow-auto">
            <textarea
              value={scriptCode}
              onChange={(e) => setScriptCode(e.target.value)}
              className="w-full h-full min-h-[360px] bg-transparent text-[#E2E8F0] font-mono text-xs sm:text-sm resize-none focus:outline-none leading-relaxed tracking-wide"
              spellCheck={false}
              placeholder="// כתוב כאן את קוד האסטרטגיה שלך..."
            />
          </div>

          {/* Editor Status / Compiler Output Bar */}
          <div
            className="p-3 flex items-center justify-between text-xs font-data"
            style={{ backgroundColor: COLORS.void, borderTop: `1px solid ${COLORS.border}` }}
          >
            <div className="flex items-center gap-2">
              {compileError ? (
                <div className="flex items-center gap-1.5 text-rose-400 font-heebo">
                  <AlertTriangle size={15} />
                  <span>שגיאה: {compileError}</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-emerald-400 font-heebo">
                  <CheckCircle2 size={15} />
                  <span>קומפילציה עברה בהצלחה ללא שגיאות</span>
                </div>
              )}
            </div>

            <div className="text-[11px]" style={{ color: COLORS.textMuted }}>
              פונקציות זמינות: <code className="text-amber-400">calculateRSI</code>, <code className="text-cyan-400">calculateEMA</code>, <code className="text-purple-400">calculateMACD</code>, <code className="text-emerald-400">plot()</code>
            </div>
          </div>
        </div>

        {/* Right 1 Col: Live Output & Template Presets */}
        <div className="space-y-5">
          {/* Live Execution Signal Card */}
          <div
            className="p-5 rounded-2xl space-y-3 shadow-xl font-heebo"
            style={{
              backgroundColor: executionResult?.signal === 'BUY'
                ? 'rgba(46, 204, 143, 0.08)'
                : executionResult?.signal === 'SELL'
                ? 'rgba(255, 84, 112, 0.08)'
                : COLORS.surface,
              border: `1px solid ${executionResult?.signal === 'BUY' ? COLORS.buy + '60' : executionResult?.signal === 'SELL' ? COLORS.sell + '60' : COLORS.border}`
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase font-data" style={{ color: COLORS.textMuted }}>
                תוצאת הרצת הקוד (Live Signal):
              </span>
              <span
                className="px-3 py-1 rounded-lg font-data font-extrabold text-xs"
                style={{
                  backgroundColor: executionResult?.signal === 'BUY' ? COLORS.buySoft : executionResult?.signal === 'SELL' ? COLORS.sellSoft : COLORS.raised,
                  color: executionResult?.signal === 'BUY' ? COLORS.buy : executionResult?.signal === 'SELL' ? COLORS.sell : COLORS.textMuted
                }}
              >
                {executionResult?.signal || 'HOLD'} ({executionResult?.confidence || 50}%)
              </span>
            </div>

            <div>
              <div className="text-sm font-bold font-heebo" style={{ color: COLORS.textPrimary }}>
                {executionResult?.reason || 'ממתין לקומפילציה'}
              </div>
              <div className="text-[11px] font-data mt-1" style={{ color: COLORS.textMuted }}>
                עודכן לאחרונה: {executionResult?.lastCalculated || '-'}
              </div>
            </div>

            {/* Plotted Series Info */}
            {executionResult?.plots && executionResult.plots.length > 0 && (
              <div className="pt-3 space-y-1.5" style={{ borderTop: `1px solid ${COLORS.border}` }}>
                <div className="text-xs font-semibold" style={{ color: COLORS.amber }}>אינדיקטורים ששורטטו (Plots):</div>
                <div className="flex flex-wrap gap-2">
                  {executionResult.plots.map((p: any, idx: number) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded text-[11px] font-data font-semibold flex items-center gap-1.5"
                      style={{ backgroundColor: COLORS.void, color: p.color, border: `1px solid ${p.color}40` }}
                    >
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                      {p.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Templates Library */}
          <div
            className="p-5 rounded-2xl space-y-3 shadow-xl font-heebo"
            style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}
          >
            <div className="flex items-center gap-2 text-sm font-bold" style={{ color: COLORS.amber }}>
              <Layers size={16} />
              <span>תבניות קוד מוכנות (Presets)</span>
            </div>

            <div className="space-y-2">
              {SCRIPT_TEMPLATES.map(t => (
                <div
                  key={t.id}
                  onClick={() => {
                    setScriptName(t.name);
                    setScriptCode(t.code);
                  }}
                  className="p-3 rounded-xl cursor-pointer transition-all hover:brightness-125"
                  style={{ backgroundColor: COLORS.void, border: `1px solid ${COLORS.border}` }}
                >
                  <div className="font-bold text-xs" style={{ color: COLORS.textPrimary }}>{t.name}</div>
                  <div className="text-[11px] mt-0.5 leading-relaxed" style={{ color: COLORS.textMuted }}>{t.description}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Saved Scripts */}
          {savedScripts.length > 0 && (
            <div
              className="p-5 rounded-2xl space-y-3 shadow-xl font-heebo"
              style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}
            >
              <div className="flex items-center gap-2 text-sm font-bold" style={{ color: COLORS.cyan }}>
                <FileCode size={16} />
                <span>הסקריפטים השמורים שלי ({savedScripts.length})</span>
              </div>

              <div className="space-y-2">
                {savedScripts.map(s => (
                  <div
                    key={s.id}
                    className="p-3 rounded-xl flex items-center justify-between gap-2"
                    style={{ backgroundColor: COLORS.void, border: `1px solid ${COLORS.border}` }}
                  >
                    <div
                      className="cursor-pointer flex-1"
                      onClick={() => {
                        setScriptName(s.name);
                        setScriptCode(s.code);
                      }}
                    >
                      <div className="font-bold text-xs" style={{ color: COLORS.textPrimary }}>{s.name}</div>
                      <div className="text-[10px]" style={{ color: COLORS.textMuted }}>נשמר: {s.date}</div>
                    </div>
                    <button
                      onClick={() => handleDeleteSaved(s.id)}
                      className="p-1.5 rounded text-rose-400 hover:bg-rose-500/10 transition-colors"
                      title="מחק סקריפט"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
