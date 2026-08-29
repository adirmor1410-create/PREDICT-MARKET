import React, { useState } from 'react';
import {
  X,
  BookOpen,
  Search,
  TrendingUp,
  Activity,
  Shield,
  Layers,
  BarChart2,
  Sparkles,
  HelpCircle,
  Check,
  Lightbulb
} from 'lucide-react';
import { COLORS } from '../../lib/vantageTokens';

interface IndicatorInfo {
  id: string;
  name: string;
  nameEn: string;
  category: 'trend' | 'momentum' | 'volatility' | 'volume' | 'risk';
  categoryLabel: string;
  icon: any;
  shortSummary: string;
  whatIsIt: string;
  howItWorks: string;
  buySignalWhen: string;
  sellSignalWhen: string;
  proTip: string;
  badgeColor: string;
}

const INDICATORS_DATA: IndicatorInfo[] = [
  {
    id: 'ema',
    name: 'ממוצע נע מעריכי (EMA)',
    nameEn: 'Exponential Moving Average',
    category: 'trend',
    categoryLabel: 'Trend / מגמה',
    icon: TrendingUp,
    badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
    shortSummary: 'מציג את כיוון המגמה הכללי תוך מתן משקל גבוה יותר למחירים האחרונים.',
    whatIsIt: 'ממוצע נע מעריכי מחליק את תנודות המחיר ומסייע לראות את כיוון השוק בלי "הרעש" של כל תנודה קטנה. בניגוד לממוצע פשוט (SMA), ה-EMA מגיב מהר יותר לשינויי מחיר עדכניים.',
    howItWorks: 'המערכת משתמשת בשלושה ממוצעים מרכזיים:\n• EMA 20 (כתום/ענבר): מודד מומנטום קצר טווח\n• EMA 50 (תכלת/ציאן): מודד מגמה לטווח בינוני\n• EMA 200 (סגול): "הקו המפריד" הראשי בין שוק שורי לשוק דובי',
    buySignalWhen: 'כאשר המחיר חוצה ועולה מעל ה-EMA, או כש-EMA 50 חוצה מעל EMA 200 ("חציית זהב" / Golden Cross).',
    sellSignalWhen: 'כאשר המחיר שובר ויורד מתחת ל-EMA, או כש-EMA 50 חוצה מתחת ל-EMA 200 ("חציית מוות" / Death Cross).',
    proTip: 'כשמחיר נמצא הרבה מעל ה-EMA 200, השוק במגמת עלייה חזקה ועדיף לחפש רק עסקאות קנייה (BUY) בתיקונים.'
  },
  {
    id: 'rsi',
    name: 'מדד העוצמה היחסית (RSI)',
    nameEn: 'Relative Strength Index',
    category: 'momentum',
    categoryLabel: 'Momentum / מומנטום',
    icon: Activity,
    badgeColor: 'bg-pink-500/20 text-pink-300 border-pink-500/30',
    shortSummary: 'מודד האם הנכס נמכר יותר מדי (זול מדי) או נקנה יותר מדי (יקר מדי) בסקאלה של 0 עד 100.',
    whatIsIt: 'אינדיקטור מומנטום קלאסי שמשווה את עוצמת העליות לעוצמת הירידות ב-14 הנרות האחרונים.',
    howItWorks: '• מתחת ל-30 (Oversold / מכירת יתר): המחיר ירד במהירות, הקונים עשויים לחזור והסיכוי להיפוך מעלה גדל.\n• מעל 70 (Overbought / קניית יתר): המחיר עלה בחדות, הקונים מתעייפים והסיכוי למימוש רווחים/תיקון מטה עולה.\n• קו 50 (קו האמצע): מעל 50 = שליטה שורית, מתחת ל-50 = שליטה דובית.',
    buySignalWhen: 'כאשר ה-RSI יורד מתחת ל-30 ומתחיל לעלות חזרה מעלה (יציאה מאזור מכירת יתר), במיוחד בשילוב תמיכה טכנית.',
    sellSignalWhen: 'כאשר ה-RSI עולה מעל 70 ומתחיל להתכופף מטה (יציאה מאזור קניית יתר קיצונית).',
    proTip: 'במגמת עלייה חזקה, RSI יכול להישאר מעל 70 זמן רב. אל תמכור רק כי הוא מעל 70 - חכה לסימן היפוך נוסף.'
  },
  {
    id: 'macd',
    name: 'התכנסות/התבדרות ממוצעים (MACD)',
    nameEn: 'Moving Average Convergence Divergence',
    category: 'momentum',
    categoryLabel: 'Momentum / מומנטום',
    icon: Layers,
    badgeColor: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
    shortSummary: 'מזהה תאוצה ושינויי מומנטום בעזרת חציית שני ממוצעים נעים והיסטוגרמה צבעונית.',
    whatIsIt: 'אינדיקטור שמורכב משלושה חלקים: קו MACD (מהיר), קו Signal (איטי), והיסטוגרמה שמציגה את המרחק ביניהם.',
    howItWorks: 'כאשר קו ה-MACD מתרחק מעל קו הסיגנל, ההיסטוגרמה ירוקה וגדלה - מומנטום הקנייה מתעצם. כשהוא יורד מתחתיו, ההיסטוגרמה אדומה ומעידה על מומנטום מכירות.',
    buySignalWhen: 'קו ה-MACD הכחול חוצה מעלה מעל קו הסיגנל הכתום (Bullish Crossover), במיוחד כאשר שניהם מתחת לקו האפס ומתחילים לעלות.',
    sellSignalWhen: 'קו ה-MACD חוצה מטה מתחת לקו הסיגנל (Bearish Crossover).',
    proTip: 'אישור כפול: שילוב של RSI באזור נמוך יחד עם חציית MACD מעלה הוא אחד מסיגנלי הכניסה האמינים ביותר במסחר.'
  },
  {
    id: 'bollinger',
    name: 'רצועות בולינג\'ר (Bollinger Bands)',
    nameEn: 'Bollinger Bands',
    category: 'volatility',
    categoryLabel: 'Volatility / תנודתיות',
    icon: Sparkles,
    badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    shortSummary: 'מודד את תנודתיות השוק בעזרת רצועה עליונה ותחתונה העוטפות את המחיר (2 סטיות תקן).',
    whatIsIt: 'רצועות סטטיסטיות שמציגות את הטווח שבו 95% מתנועת המחיר צפויה להתרחש.',
    howItWorks: '• רצועות מתרחבות: התנודתיות בשוק גבוהה והמחיר זז בעוצמה.\n• רצועות מתכווצות (Squeeze): השוק "נרגע" ונדחס - בדרך כלל סימן מקדים לפריצה עוצמתית קרובה לאחד הכיוונים.',
    buySignalWhen: 'כאשר המחיר נוגע ברצועה התחתונה ומראה נר היפוך מעלה חזרה לתוך הרצועה, או פריצה מעלה לאחר Squeeze.',
    sellSignalWhen: 'כאשר המחיר פוגע ברצועה העליונה ונתקל בהתנגדות, או שבירה מטה.',
    proTip: 'תופעת ה-Squeeze: כשרוחב הרצועות הופך לצר במיוחד, שים לב! מהלך גדול עומד להתרחש תוך זמן קצר.'
  },
  {
    id: 'atr',
    name: 'טווח תנועה ממוצע (ATR)',
    nameEn: 'Average True Range',
    category: 'volatility',
    categoryLabel: 'Volatility & Risk / ניהול סיכונים',
    icon: Shield,
    badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    shortSummary: 'מחשב כמה דולרים הנכס זז בממוצע בכל נר - הבסיס לקביעת Stop Loss חכם.',
    whatIsIt: 'ה-ATR אינו מצביע על כיוון (עלייה או ירידה), אלא רק על כמות הדולרים או האחוזים שהנכס "נושם" וזז בממוצע.',
    howItWorks: 'המערכת משתמשת ב-ATR כדי לקבוע Stop Loss דינמי:\nStop Loss מומלץ = מחיר כניסה מינוס 1.5 פעמים ה-ATR. כך ה-Stop Loss ממוקם מחוץ לרעש השוק הטבעי.',
    buySignalWhen: 'משמש להגנת העסקה: אם התנודתיות עולה, המערכת מרחיקה את ה-Stop Loss ומקטינה את גודל הפוזיציה כדי לשמור עליך.',
    sellSignalWhen: 'אם ה-ATR נמוך במיוחד, השוק רגוע וניתן לתפוס מהלכים מדויקים עם סיכון נמוך יותר.',
    proTip: 'לעולם אל תשים Stop Loss במספר קבוע שרירותי (כמו 50$). תמיד התאם אותו ל-ATR של אותו הנכס באותה נקודת זמן!'
  },
  {
    id: 'volume',
    name: 'נפח מסחר (Volume & Volume MA)',
    nameEn: 'Trading Volume',
    category: 'volume',
    categoryLabel: 'Volume / נפח מסחר',
    icon: BarChart2,
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    shortSummary: 'מציג את כמות הכסף והעסקאות שהתרחשו - האישור החשוב ביותר לכל פריצה.',
    whatIsIt: 'נפח המסחר הוא "מד הדלק" של השוק. תנועת מחיר ללא נפח מסחר גבוה היא לרוב חלשה ועלולה להיות מלכודת.',
    howItWorks: 'עמודה ירוקה = נר עלייה, עמודה אדומה = נר ירידה. גובה העמודה מראה כמה חוזים/מניות נסחרו באותו פרק זמן.',
    buySignalWhen: 'פריצה של רמת התנגדות מלווה בעמודת נפח מסחר הגבוהה ב-30%+ מממוצע הנפח הרגיל.',
    sellSignalWhen: 'ירידה חדה עם נפח מסחר ענק מעידה על לחץ מכירות מוסדי כבד.',
    proTip: 'חוק ברזל: "מחיר עולה + נפח עולה = מהלך אמיתי ובריא". "מחיר עולה + נפח יורד = אזהרת סיום מומנטום".'
  },
  {
    id: 'risk_reward',
    name: 'יחס סיכוי/סיכון (Risk/Reward Ratio)',
    nameEn: 'Risk to Reward (R:R)',
    category: 'risk',
    categoryLabel: 'Risk Management / ניהול סיכונים',
    icon: Shield,
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    shortSummary: 'הכלל החשוב ביותר למסחר רווחי: להרוויח יותר בעסקאות טובות ממה שמפסידים בעסקאות רעות.',
    whatIsIt: 'היחס בין הרווח הפוטנציאלי (Take Profit) לבין ההפסד האפשרי (Stop Loss).',
    howItWorks: 'לדוגמה, יחס של 1:2 אומר שאם אתה מסכן 100$, היעד שלך להרוויח הוא 200$. ביחס כזה, מספיק שתצדק רק ב-40% מהעסקאות כדי להיות רווחי לאורך זמן!',
    buySignalWhen: 'המערכת מאשרת כניסה לעסקה רק כאשר יש יחס סיכוי/סיכון של לפחות 1:1.5 ומעלה.',
    sellSignalWhen: 'אם היעד קרוב מדי וה-Stop Loss רחוק מדי (יחס מתחת ל-1:1) - המערכת תסמן HOLD ותמליץ לא להיכנס.',
    proTip: 'סוחרים מקצועיים לא מנסים לצדוק 100% מהזמן. הם מנצחים בזכות יחס סיכוי/סיכון מעולה ומשמעת ברזל ב-Stop Loss.'
  }
];

interface IndicatorsGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialIndicatorId?: string;
}

export const IndicatorsGuideModal: React.FC<IndicatorsGuideModalProps> = ({
  isOpen,
  onClose,
  initialIndicatorId
}) => {
  const [selectedId, setSelectedId] = useState<string>(initialIndicatorId || 'ema');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  if (!isOpen) return null;

  const filteredIndicators = INDICATORS_DATA.filter((ind) => {
    const matchesCat = selectedCategory === 'all' || ind.category === selectedCategory;
    const matchesSearch =
      ind.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ind.nameEn.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ind.whatIsIt.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const activeIndicator =
    INDICATORS_DATA.find((ind) => ind.id === selectedId) || filteredIndicators[0] || INDICATORS_DATA[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-150 font-heebo">
      <div
        className="rounded-2xl w-full max-w-5xl h-[88vh] max-h-[820px] flex flex-col shadow-2xl overflow-hidden font-heebo"
        style={{ backgroundColor: COLORS.surface, border: `1px solid ${COLORS.border}` }}
      >
        {/* Top Header */}
        <div
          className="p-5 flex items-center justify-between"
          style={{ backgroundColor: COLORS.void, borderBottom: `1px solid ${COLORS.border}` }}
        >
          <div className="flex items-center gap-3.5">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center font-extrabold"
              style={{ backgroundColor: COLORS.amber, color: COLORS.void }}
            >
              <BookOpen size={20} />
            </div>
            <div>
              <h2 className="text-xl font-bold font-heebo flex items-center gap-2.5" style={{ color: COLORS.textPrimary }}>
                <span>מדריך אינדיקטורים ומושגי מסחר</span>
                <span
                  className="text-xs px-2.5 py-0.5 rounded-full font-heebo font-bold"
                  style={{ backgroundColor: 'rgba(255,159,10,0.15)', color: COLORS.amber, border: `1px solid ${COLORS.amber}40` }}
                >
                  ACADEMY
                </span>
              </h2>
              <p className="text-xs mt-0.5 font-heebo font-normal" style={{ color: COLORS.textMuted }}>
                הסברים פשוטים, ברורים ומקצועיים לכל האינדיקטורים והחישובים במערכת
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

        {/* Main Content */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden font-heebo">
          {/* Sidebar / Indicator List */}
          <div
            className="w-full md:w-80 border-b md:border-b-0 md:border-l flex flex-col font-heebo"
            style={{ backgroundColor: COLORS.void, borderColor: COLORS.border }}
          >
            {/* Search and Filters */}
            <div className="p-3.5 space-y-2.5" style={{ borderBottom: `1px solid ${COLORS.border}` }}>
              <div className="relative">
                <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: COLORS.textMuted }} />
                <input
                  type="text"
                  placeholder="חיפוש אינדיקטור..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-lg pr-9 pl-3 py-2 text-xs font-heebo focus:outline-none"
                  style={{
                    backgroundColor: COLORS.raised,
                    border: `1px solid ${COLORS.border}`,
                    color: COLORS.textPrimary,
                  }}
                />
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-1 no-scrollbar text-xs font-heebo">
                {[
                  { id: 'all', label: 'הכל' },
                  { id: 'trend', label: 'מגמה' },
                  { id: 'momentum', label: 'מומנטום' },
                  { id: 'volatility', label: 'תנודתיות' },
                  { id: 'risk', label: 'סיכונים' }
                ].map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className="px-2.5 py-1 rounded-md whitespace-nowrap font-semibold transition-colors"
                    style={{
                      backgroundColor: selectedCategory === cat.id ? COLORS.amber : 'transparent',
                      color: selectedCategory === cat.id ? COLORS.void : COLORS.textMuted
                    }}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1 font-heebo">
              {filteredIndicators.map((ind) => {
                const Icon = ind.icon;
                const isSelected = activeIndicator.id === ind.id;
                return (
                  <button
                    key={ind.id}
                    onClick={() => setSelectedId(ind.id)}
                    className="w-full text-right p-3 rounded-xl transition-all flex items-start gap-3 font-heebo"
                    style={{
                      backgroundColor: isSelected ? 'rgba(255,159,10,0.12)' : 'transparent',
                      border: `1px solid ${isSelected ? COLORS.amber + '60' : 'transparent'}`,
                    }}
                  >
                    <div
                      className="p-2 rounded-lg mt-0.5 shrink-0"
                      style={{
                        backgroundColor: isSelected ? COLORS.amber : COLORS.raised,
                        color: isSelected ? COLORS.void : COLORS.textMuted
                      }}
                    >
                      <Icon size={16} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div
                        className="text-xs font-bold font-heebo truncate"
                        style={{ color: isSelected ? COLORS.amber : COLORS.textPrimary }}
                      >
                        {ind.name}
                      </div>
                      <div className="text-[11px] font-heebo truncate mt-0.5" style={{ color: COLORS.textMuted }}>
                        {ind.nameEn}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Details Pane */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-5 font-heebo" style={{ backgroundColor: COLORS.surface }}>
            {activeIndicator && (
              <div className="space-y-6 animate-in fade-in duration-150 font-heebo">
                {/* Title */}
                <div className="pb-4" style={{ borderBottom: `1px solid ${COLORS.border}` }}>
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-3">
                      <div
                        className="p-3 rounded-xl"
                        style={{ backgroundColor: 'rgba(255,159,10,0.15)', color: COLORS.amber }}
                      >
                        {React.createElement(activeIndicator.icon, { size: 22 })}
                      </div>
                      <div>
                        <h3 className="text-2xl font-bold font-heebo" style={{ color: COLORS.textPrimary }}>
                          {activeIndicator.name}
                        </h3>
                        <div className="font-heebo text-xs font-semibold" style={{ color: COLORS.textMuted }}>
                          {activeIndicator.nameEn}
                        </div>
                      </div>
                    </div>
                    <span
                      className="px-3 py-1 rounded-lg text-xs font-heebo font-bold"
                      style={{ backgroundColor: COLORS.raised, color: COLORS.cyan, border: `1px solid ${COLORS.border}` }}
                    >
                      {activeIndicator.categoryLabel}
                    </span>
                  </div>
                  <p
                    className="text-sm font-medium leading-relaxed p-4 rounded-xl mt-3 font-heebo"
                    style={{ backgroundColor: COLORS.void, color: COLORS.textPrimary, border: `1px solid ${COLORS.border}` }}
                  >
                    {activeIndicator.shortSummary}
                  </p>
                </div>

                {/* Section 1: What is it */}
                <div className="space-y-2 font-heebo">
                  <h4 className="text-xs uppercase font-heebo font-extrabold tracking-wider" style={{ color: COLORS.amber }}>
                    מה זה ואיך זה עוזר לי?
                  </h4>
                  <p
                    className="text-sm leading-relaxed whitespace-pre-line p-4 rounded-xl font-heebo"
                    style={{ backgroundColor: COLORS.void, color: COLORS.textPrimary, border: `1px solid ${COLORS.border}` }}
                  >
                    {activeIndicator.whatIsIt}
                  </p>
                </div>

                {/* Section 2: How it works */}
                <div className="space-y-2 font-heebo">
                  <h4 className="text-xs uppercase font-heebo font-extrabold tracking-wider" style={{ color: COLORS.cyan }}>
                    איך זה מחושב במערכת?
                  </h4>
                  <p
                    className="text-sm leading-relaxed whitespace-pre-line p-4 rounded-xl font-heebo"
                    style={{ backgroundColor: COLORS.void, color: COLORS.textPrimary, border: `1px solid ${COLORS.border}` }}
                  >
                    {activeIndicator.howItWorks}
                  </p>
                </div>

                {/* Section 3: Buy vs Sell */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 font-heebo">
                  <div
                    className="p-4 rounded-xl space-y-2 font-heebo"
                    style={{ backgroundColor: COLORS.buySoft, border: `1px solid ${COLORS.buy}40` }}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold font-heebo" style={{ color: COLORS.buy }}>
                      <Check size={16} />
                      <span>מתי נוצר סיגנל קנייה (BUY)?</span>
                    </div>
                    <p className="text-xs sm:text-sm leading-relaxed font-heebo" style={{ color: COLORS.textPrimary }}>
                      {activeIndicator.buySignalWhen}
                    </p>
                  </div>

                  <div
                    className="p-4 rounded-xl space-y-2 font-heebo"
                    style={{ backgroundColor: COLORS.sellSoft, border: `1px solid ${COLORS.sell}40` }}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold font-heebo" style={{ color: COLORS.sell }}>
                      <X size={16} />
                      <span>מתי נוצר סיגנל מכירה (SELL)?</span>
                    </div>
                    <p className="text-xs sm:text-sm leading-relaxed font-heebo" style={{ color: COLORS.textPrimary }}>
                      {activeIndicator.sellSignalWhen}
                    </p>
                  </div>
                </div>

                {/* Section 4: Pro Tip */}
                <div
                  className="p-4 rounded-xl flex items-start gap-3 font-heebo"
                  style={{
                    backgroundColor: 'rgba(255,159,10,0.08)',
                    border: `1px solid ${COLORS.amber}40`
                  }}
                >
                  <div
                    className="p-2 rounded-lg shrink-0"
                    style={{ backgroundColor: 'rgba(255,159,10,0.2)', color: COLORS.amber }}
                  >
                    <Lightbulb size={18} />
                  </div>
                  <div className="font-heebo">
                    <h5 className="text-xs font-extrabold font-heebo mb-1" style={{ color: COLORS.amber }}>
                      טיפ מקצועי של סוחרים מנוסים:
                    </h5>
                    <p className="text-xs sm:text-sm leading-relaxed font-heebo" style={{ color: COLORS.textPrimary }}>
                      {activeIndicator.proTip}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          className="p-4 flex items-center justify-between text-xs font-heebo"
          style={{ backgroundColor: COLORS.void, borderTop: `1px solid ${COLORS.border}`, color: COLORS.textMuted }}
        >
          <span className="font-heebo">💡 טיפ: ניתן לפתוח מדריך זה בכל שלב מהסרגל העליון</span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-lg font-bold transition-all font-heebo"
            style={{ backgroundColor: COLORS.amber, color: COLORS.void }}
          >
            סגור מדריך
          </button>
        </div>
      </div>
    </div>
  );
};
