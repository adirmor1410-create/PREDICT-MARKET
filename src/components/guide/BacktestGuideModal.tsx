import React from 'react';
import {
  X,
  PlayCircle,
  TrendingUp,
  Shield,
  Target,
  Activity,
  DollarSign,
  AlertTriangle,
  Lightbulb,
  CheckCircle2,
  SlidersHorizontal,
  HelpCircle,
  PieChart
} from 'lucide-react';
import { COLORS } from '../../lib/vantageTokens';

interface BacktestGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const BacktestGuideModal: React.FC<BacktestGuideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-150 font-heebo">
      <div
        dir="rtl"
        className="rounded-2xl w-full max-w-4xl h-[88vh] max-h-[800px] flex flex-col shadow-2xl overflow-hidden font-heebo"
        style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}
      >
        {/* Modal Top Header */}
        <div
          className="p-5 flex items-center justify-between"
          style={{ backgroundColor: COLORS.void, borderBottom: `1px solid ${COLORS.border}` }}
        >
          <div className="flex items-center gap-3.5">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center font-extrabold"
              style={{ backgroundColor: COLORS.amber, color: COLORS.void }}
            >
              <PlayCircle size={22} />
            </div>
            <div>
              <h2 className="text-xl font-bold font-heebo flex items-center gap-2.5" style={{ color: COLORS.textPrimary }}>
                <span>מדריך Backtest (בדיקת אסטרטגיה היסטורית)</span>
                <span
                  className="text-xs px-2.5 py-0.5 rounded-full font-heebo font-bold"
                  style={{ backgroundColor: 'rgba(255,159,10,0.15)', color: COLORS.amber, border: `1px solid ${COLORS.amber}40` }}
                >
                  SIMULATOR GUIDE
                </span>
              </h2>
              <p className="text-xs mt-0.5 font-heebo font-normal" style={{ color: COLORS.textMuted }}>
                למה עושים בדיקה לאחור, איך מריצים סימולציה ומה המשמעות של כל מדד ביצועים
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg transition-colors hover:brightness-125"
            style={{ backgroundColor: COLORS.raised, color: COLORS.textMuted }}
            title="סגור"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6 font-heebo" style={{ backgroundColor: COLORS.surface }}>
          {/* Section 1: What is Backtesting */}
          <div
            className="p-5 rounded-2xl space-y-2.5"
            style={{ backgroundColor: COLORS.void, border: `1px solid ${COLORS.border}` }}
          >
            <div className="flex items-center gap-2 font-bold text-base" style={{ color: COLORS.amber }}>
              <HelpCircle size={18} />
              <span>מה זה Backtesting ולמה זה הצעד החשוב ביותר לסוחר?</span>
            </div>
            <p className="text-sm font-heebo leading-relaxed" style={{ color: COLORS.textPrimary }}>
              <strong>בק-טסטינג (Backtesting)</strong> הוא תהליך שבו אנחנו לוקחים את חוקי האסטרטגיה שלנו (למשל: "קנה כשה-RSI מתחת ל-30 ומחיר מעל EMA 20"), ומריצים אותה על גבי נתוני העבר האמיתיים של השוק.
            </p>
            <p className="text-sm font-heebo leading-relaxed" style={{ color: COLORS.textMuted }}>
              המטרה המרכזית: לבדוק האם האסטרטגיה הייתה מייצרת רווח בעבר, מה היה אחוז ההצלחה שלה, ומה ההפסד המקסימלי שהיינו עלולים לחוות – <strong>מבלי לסכן אפילו דולר אחד מכספנו האמיתי!</strong>
            </p>
          </div>

          {/* Section 2: The 3 Steps of Simulation */}
          <div className="space-y-3">
            <h3 className="text-sm font-extrabold uppercase font-heebo tracking-wider" style={{ color: COLORS.cyan }}>
              3 הצעדים לביצוע סימולציה נכונה
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 font-heebo">
              <div
                className="p-4 rounded-xl space-y-1.5"
                style={{ backgroundColor: COLORS.void, border: `1px solid ${COLORS.border}` }}
              >
                <div className="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs" style={{ backgroundColor: COLORS.cyan, color: COLORS.void }}>
                  1
                </div>
                <div className="font-bold text-sm" style={{ color: COLORS.textPrimary }}>בחירת נכס ואסטרטגיה</div>
                <p className="text-xs leading-relaxed" style={{ color: COLORS.textMuted }}>
                  בוחרים את המטבע או המניה (כמו BTC, ETH או NVDA) ואת האסטרטגיה שברצונך לבחון.
                </p>
              </div>

              <div
                className="p-4 rounded-xl space-y-1.5"
                style={{ backgroundColor: COLORS.void, border: `1px solid ${COLORS.border}` }}
              >
                <div className="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs" style={{ backgroundColor: COLORS.amber, color: COLORS.void }}>
                  2
                </div>
                <div className="font-bold text-sm" style={{ color: COLORS.textPrimary }}>הגדרת הון ועמלות</div>
                <p className="text-xs leading-relaxed" style={{ color: COLORS.textMuted }}>
                  מגדירים סכום התחלתי (למשל 10,000$) ומביאים בחשבון עמלות בורסה והחלקת מחיר (Slippage).
                </p>
              </div>

              <div
                className="p-4 rounded-xl space-y-1.5"
                style={{ backgroundColor: COLORS.void, border: `1px solid ${COLORS.border}` }}
              >
                <div className="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs" style={{ backgroundColor: COLORS.buy, color: COLORS.void }}>
                  3
                </div>
                <div className="font-bold text-sm" style={{ color: COLORS.textPrimary }}>ניתוח עקומת ההון והמדדים</div>
                <p className="text-xs leading-relaxed" style={{ color: COLORS.textMuted }}>
                  בוחנים את עקומת ההון (Equity Curve), את אחוז ההצלחה (Win Rate) ואת יחס השארפ.
                </p>
              </div>
            </div>
          </div>

          {/* Section 3: Performance Metrics Dictionary */}
          <div className="space-y-3">
            <h3 className="text-sm font-extrabold uppercase font-heebo tracking-wider" style={{ color: COLORS.amber }}>
              מילון מדדי הביצועים של ה-Backtest
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 font-heebo">
              {/* Metric 1 */}
              <div
                className="p-4 rounded-xl space-y-1.5"
                style={{ backgroundColor: COLORS.void, border: `1px solid ${COLORS.border}` }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm" style={{ color: COLORS.buy }}>
                    <TrendingUp size={16} />
                    <span>תשואה כוללת (Total Return)</span>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded font-data font-bold" style={{ backgroundColor: COLORS.buySoft, color: COLORS.buy }}>
                    +34.2%
                  </span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: COLORS.textMuted }}>
                  אחוז הרווח או ההפסד הנקי שייצרה האסטרטגיה ביחס לסכום ההתחלתי, לאחר שקלול כל עסקאות הקנייה והמכירה והעמלות.
                </p>
              </div>

              {/* Metric 2 */}
              <div
                className="p-4 rounded-xl space-y-1.5"
                style={{ backgroundColor: COLORS.void, border: `1px solid ${COLORS.border}` }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm" style={{ color: COLORS.cyan }}>
                    <Target size={16} />
                    <span>אחוז הצלחה (Win Rate %)</span>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded font-data font-bold" style={{ backgroundColor: 'rgba(69,217,224,0.12)', color: COLORS.cyan }}>
                    71.4%
                  </span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: COLORS.textMuted }}>
                  אחוז העסקאות שהסתיימו ברווח מתוך סך כל העסקאות שבוצעו. שים לב: גם אחוז הצלחה של 50% יכול להיות רווחי ביותר אם יחס הסיכוי/סיכון (R:R) גבוה!
                </p>
              </div>

              {/* Metric 3 */}
              <div
                className="p-4 rounded-xl space-y-1.5"
                style={{ backgroundColor: COLORS.void, border: `1px solid ${COLORS.border}` }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm" style={{ color: COLORS.sell }}>
                    <AlertTriangle size={16} />
                    <span>נסיגה מקסימלית (Max Drawdown)</span>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded font-data font-bold" style={{ backgroundColor: COLORS.sellSoft, color: COLORS.sell }}>
                    -6.8%
                  </span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: COLORS.textMuted }}>
                  המדד החשוב ביותר לניהול סיכונים: הירידה החדה ביותר בתיק מנקודת השיא עד נקודת השפל. מראה את "הכאב" המקסימלי שהסוחר היה נאלץ לספוג.
                </p>
              </div>

              {/* Metric 4 */}
              <div
                className="p-4 rounded-xl space-y-1.5"
                style={{ backgroundColor: COLORS.void, border: `1px solid ${COLORS.border}` }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm" style={{ color: COLORS.amber }}>
                    <Activity size={16} />
                    <span>יחס שארפ (Sharpe Ratio)</span>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded font-data font-bold" style={{ backgroundColor: 'rgba(255,159,10,0.15)', color: COLORS.amber }}>
                    2.14
                  </span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: COLORS.textMuted }}>
                  מודד את איכות התשואה ביחס לתנודתיות ולסיכון שנלקח. יחס מעל 1.0 נחשב טוב, ומעל 2.0 נחשב למצוין ויציב במיוחד.
                </p>
              </div>
            </div>
          </div>

          {/* Section 4: Pro Tip */}
          <div
            className="p-4 rounded-xl flex items-start gap-3.5 font-heebo"
            style={{
              backgroundColor: 'rgba(255,159,10,0.08)',
              border: `1px solid ${COLORS.amber}40`
            }}
          >
            <div
              className="p-2 rounded-lg shrink-0"
              style={{ backgroundColor: 'rgba(255,159,10,0.2)', color: COLORS.amber }}
            >
              <Lightbulb size={20} />
            </div>
            <div>
              <h5 className="text-xs font-bold font-heebo mb-1" style={{ color: COLORS.amber }}>
                💡 חוק הברזל של סוחרים מקצועיים:
              </h5>
              <p className="text-xs sm:text-sm leading-relaxed font-heebo" style={{ color: COLORS.textPrimary }}>
                "לעולם אל תסכן כסף אמיתי על שום אסטרטגיה לפני שביצעת לה Backtest מקיף של לפחות 60-100 עסקאות בתנאי שוק שונים (עלייה, ירידה ודשדוש). נתוני העבר הם המפה הטובה ביותר לבניית ביטחון במסחר חי!"
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className="p-4 flex items-center justify-between text-xs font-heebo"
          style={{ backgroundColor: COLORS.void, borderTop: `1px solid ${COLORS.border}`, color: COLORS.textMuted }}
        >
          <span>💡 טיפ: ניתן לפתוח מדריך זה בכל שלב בלחיצה על 'מדריך Backtest'</span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-lg font-bold transition-all font-heebo"
            style={{ backgroundColor: COLORS.amber, color: COLORS.void }}
          >
            הבנתי, בוא נריץ סימולציה!
          </button>
        </div>
      </div>
    </div>
  );
};
