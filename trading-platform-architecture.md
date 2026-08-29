# מסמך ארכיטקטורה ואפיון – פלטפורמת ניתוח שוק וסיגנלים למסחר

> **Trading Signals & Market Analysis Platform**
> מסמך אפיון טכני מקיף, מבוסס על הסטאק שהוגדר, לבניית מערכת שקוראת נתוני שוק בזמן אמת, מחשבת אינדיקטורים טכניים, מייצרת סיגנלים ("כדאי/לא כדאי להיכנס לעסקה") ושולחת התראות למשתמש.

---

## תקציר מנהלים

המערכת המתוארת היא **פלטפורמת Decision Support למסחר** – לא בוט מסחר אוטומטי, אלא כלי שמנתח נתוני שוק בזמן אמת והיסטוריים, מריץ עליהם אינדיקטורים טכניים ואסטרטגיות מוגדרות מראש, ומחזיר למשתמש **סיגנל ברור עם רמת ביטחון** (Confidence Score) – יחד עם התראה בערוץ שהמשתמש בחר. ההחלטה הסופית להיכנס לעסקה נשארת תמיד בידי המשתמש (Human-in-the-loop).

המערכת בנויה כארכיטקטורת **Microservices-lite** סביב Backend אחד ב-FastAPI, עם הפרדה ברורה בין קליטת נתונים, עיבוד/ניתוח, ואספקת תוצאות – כך שכל שכבה ניתנת להרחבה ולסקיילינג בנפרד.

---

## תוכן עניינים

1. [מטרות ויכולות מרכזיות](#1)
2. [סטאק טכנולוגי](#2)
3. [ארכיטקטורת מערכת – תרשים זרימה](#3)
4. [Frontend – React + TypeScript](#4)
5. [Backend – FastAPI](#5)
6. [עיבוד נתונים – Pandas + NumPy](#6)
7. [אינדיקטורים טכניים – TA-Lib / pandas-ta](#7)
8. [מנוע הסיגנלים וההחלטות (Strategy Engine)](#8)
9. [Backtesting – vectorbt](#9)
10. [בסיס נתונים – PostgreSQL](#10)
11. [Cache – Redis](#11)
12. [משימות רקע – Celery / APScheduler](#12)
13. [תקשורת בזמן אמת – WebSocket](#13)
14. [ולידציית נתונים – Pydantic](#14)
15. [מערכת התראות (Alerts & Notifications)](#15)
16. [Deployment – Docker](#16)
17. [אבטחה](#17)
18. [מפת דרכים לפיתוח (Roadmap)](#18)
19. [הרחבות עתידיות](#19)
20. [הערות חשובות – היבטים תפעוליים ורגולטוריים](#20)
21. [מילון מונחים](#21)

---

<a name="1"></a>
## 1. מטרות ויכולות מרכזיות

### מטרת העל
לספק למשתמש תמונת מצב ברורה של השוק בזמן אמת, ולומר לו **מתי כדאי לשקול כניסה לעסקה, באיזה כיוון, ובאיזו רמת ביטחון** – מבוסס על ניתוח טכני אובייקטיבי ולא על אינטואיציה.

### יכולות מרכזיות

| # | יכולת | תיאור |
|---|-------|-------|
| 1 | **מעקב שוק בזמן אמת** | הצגת מחירים, נרות (Candlesticks) ונפח מסחר בזמן אמת עבור רשימת סימולים נבחרת |
| 2 | **ניתוח טכני אוטומטי** | חישוב רציף של עשרות אינדיקטורים (RSI, MACD, EMA, ATR, Bollinger Bands ועוד) |
| 3 | **מנוע סיגנלים** | קבלת החלטה אוטומטית – BUY / SELL / HOLD – עם ציון ביטחון (0–100) ונימוקים |
| 4 | **Backtesting** | בדיקת ביצועי כל אסטרטגיה על נתונים היסטוריים לפני הסתמכות עליה |
| 5 | **התראות רב-ערוציות** | Push בתוך האפליקציה, Telegram, Email, ועוד – לפי הגדרות אישיות |
| 6 | **Dashboard מקצועי** | תצוגת Watchlist, גרפים אינטראקטיביים, היסטוריית סיגנלים וביצועים |
| 7 | **ניהול אסטרטגיות** | הוספה/עריכה/הפעלה-כיבוי של אסטרטגיות מסחר בממשק |
| 8 | **התאמה אישית** | כל משתמש מגדיר סימולים, ספי ביטחון וערוצי התראה משלו |

### מה המערכת **לא** עושה (הבהרת Scope)
- **לא** מבצעת עסקאות אמיתיות אוטומטית (Execution) – זהו כלי החלטה, לא בוט מסחר. ניתן להרחיב לכך בעתיד (ראו סעיף 19), אך זה מגדיל משמעותית את הסיכון והדרישות הרגולטוריות.
- **לא** מבטיחה רווח – הסיגנלים מבוססים על ניתוח סטטיסטי-טכני של העבר וההווה, לא על יכולת חיזוי ודאית.

---

<a name="2"></a>
## 2. סטאק טכנולוגי

| חלק | כלי | תפקיד במערכת הספציפית |
|---|---|---|
| Frontend | **React 18 + TypeScript** | Dashboard מהיר, Type-safe, קל לתחזוקה עם כמות הרכיבים הגדולה (גרפים, טבלאות, טפסים) |
| UI | **Tailwind CSS + shadcn/ui** | בניית ממשק Dashboard כהה ומקצועי (סגנון "Bloomberg Terminal") במהירות, עם רכיבים נגישים מוכנים (Table, Dialog, Toast, Tabs) |
| Charts | **TradingView Lightweight Charts** | ספריית קנבס קלת-משקל (~45KB, קוד פתוח, רישיון Apache 2.0) לגרפי נרות בזמן אמת עם עשרות אלפי נקודות ללא ירידת ביצועים |
| Backend | **Python + FastAPI** | Async native, מהיר, תיעוד OpenAPI אוטומטי, אינטגרציה טבעית עם Pydantic ועם כל ספריות ה-Data Science |
| חישובים | **Pandas + NumPy** | עיבוד וקטורי של סדרות זמן (OHLCV), resampling בין Timeframes, חישובים סטטיסטיים |
| אינדיקטורים | **TA-Lib / pandas-ta** | ספריות מוכנות לעשרות אינדיקטורים טכניים סטנדרטיים – חוסך implementation ידני ומפחית סיכון לבאגים בחישוב |
| Backtesting | **vectorbt** | בדיקת אלפי קומבינציות פרמטרים לאסטרטגיה במקביל (Vectorized), פי 100-1000 מהר יותר מלולאות Python רגילות |
| DB | **PostgreSQL** | אמינות ACID, תמיכה מעולה ב-JSON (JSONB) לפרמטרים דינמיים, ותשתית טובה ל-Time Series עם הרחבת TimescaleDB |
| Cache | **Redis** | מחירים "חמים" (Last Price), תוצאות אינדיקטורים זמניים, Pub/Sub להפצת עדכונים בין תהליכים, Broker ל-Celery |
| Jobs | **Celery + Redis Broker / APScheduler** | משיכת נתונים תקופתית, הרצת מנוע הסיגנלים על כל הסימולים הפעילים, שליחת התראות מתוזמנות |
| Realtime | **WebSocket** | חיבור נכנס למקור הנתונים החיצוני + חיבור יוצא ל-Frontend לעדכון מחירים/סיגנלים חי |
| Data validation | **Pydantic v2** | ולידציה של כל קלט/פלט ב-API, הגדרות סביבה (Settings), וסינון נתוני שוק פגומים לפני שמירה |
| Deployment | **Docker + docker-compose** | הרצת כל 7 השירותים (Frontend, Backend, Postgres, Redis, Celery Worker, Celery Beat, Reverse Proxy) בפקודה אחת, זהות בין Dev ל-Production |

> **💡 טיפ מעשי – TA-Lib מול pandas-ta:** TA-Lib היא עטיפת Python לספריית C, מהירה מאוד אך דורשת קומפילציה של ספריית C (מסובך יותר ב-Docker/Windows). pandas-ta היא Python טהור, קלה להתקנה (`pip install`) אך מעט איטית יותר על datasets ענקיים. המלצה: להתחיל עם pandas-ta ל-MVP, ולעבור/לשלב TA-Lib אם יש צורך בביצועים בקנה מידה גדול.

---

<a name="3"></a>
## 3. ארכיטקטורת מערכת – תרשים זרימה

```mermaid
flowchart TD
    subgraph External["מקורות נתונים חיצוניים"]
        A1[Exchange WebSocket<br/>לדוגמה Binance]
        A2[Market Data API<br/>Alpaca / Polygon.io / Alpha Vantage]
    end

    subgraph Ingestion["שכבת קליטת נתונים"]
        B1[Market Data Ingestion Service]
    end

    subgraph Storage["אחסון"]
        C1[(PostgreSQL<br/>נתונים היסטוריים)]
        C2[(Redis<br/>מחירים חיים + Cache)]
    end

    subgraph Processing["עיבוד וניתוח"]
        D1[Pandas + NumPy]
        D2[TA-Lib / pandas-ta<br/>אינדיקטורים]
        D3[Strategy / Signal Engine]
    end

    subgraph Jobs["משימות רקע"]
        E1[Celery Workers]
        E2[Celery Beat / APScheduler]
    end

    subgraph Delivery["הפצה למשתמש"]
        F1[Alerts Service]
        F2[Telegram / Email / Push]
        F3[FastAPI WebSocket Server]
    end

    subgraph Client["צד לקוח"]
        G1[React Dashboard]
        G2[Lightweight Charts]
    end

    A1 -->|Live Ticks| B1
    A2 -->|REST / WS| B1
    B1 --> C1
    B1 --> C2
    E2 -.מתזמן.-> B1
    C2 --> D1
    C1 --> D1
    D1 --> D2
    D2 --> D3
    E2 -.מתזמן.-> D3
    D3 -->|סיגנל חדש| F1
    D3 --> C1
    F1 --> F2
    F1 --> F3
    C2 -->|Pub/Sub| F3
    F3 -->|WebSocket| G1
    G1 --> G2
    G1 -->|REST API| B1
    E1 -.מריץ.-> B1
    E1 -.מריץ.-> D3
```

### תיאור זרימת המידע (End-to-End)

1. **קליטה**: שירות Ingestion מתחבר למקור נתונים חיצוני (WebSocket לזמן אמת + REST להיסטוריה), מקבל טיקים/נרות.
2. **שמירה כפולה**: כל עדכון נשמר גם ב-PostgreSQL (לצורך היסטוריה, Backtesting, ודוחות) וגם נדחף ל-Redis (למחיר "החי" הנוכחי, גישה מיידית ללא שאילתת DB).
3. **חישוב**: כאשר מצטבר נר חדש (candle close), Pandas בונה DataFrame מהנתונים העדכניים, ו-TA-Lib/pandas-ta מחשבים את כל האינדיקטורים הרלוונטיים.
4. **החלטה**: מנוע הסיגנלים מריץ את כל האסטרטגיות הפעילות מול האינדיקטורים המחושבים, ומפיק תוצאה: `BUY/SELL/HOLD` + ציון ביטחון + נימוקים.
5. **הפצה**: אם הסיגנל עומד בסף שהוגדר – שירות ההתראות שולח Push/Telegram/Email, ובמקביל משדר את הסיגנל ל-WebSocket Server שמפיץ אותו לכל הלקוחות המחוברים (דרך Redis Pub/Sub, כדי לתמוך בכמה Instances של Backend).
6. **תצוגה**: ה-Dashboard מקבל את העדכון בזמן אמת ומרענן את הגרף, הכרטיסיות והטבלאות – ללא Refresh של הדף.
7. **תזמון**: Celery Beat (או APScheduler) מפעיל את שלבים 1–5 במחזוריות קבועה (למשל כל דקה לכל סימול פעיל), כך שהמערכת עובדת ברקע גם ללא משתמשים מחוברים.

---

<a name="4"></a>
## 4. Frontend – React + TypeScript

### 4.1 מבנה תיקיות מוצע

```
frontend/
├── src/
│   ├── components/
│   │   ├── ui/                     # רכיבי shadcn/ui (Button, Card, Dialog, Toast...)
│   │   ├── charts/
│   │   │   ├── CandlestickChart.tsx    # עטיפת Lightweight Charts
│   │   │   ├── IndicatorOverlay.tsx    # קווי EMA/Bollinger על הגרף הראשי
│   │   │   ├── IndicatorPane.tsx       # פאנל תחתון ל-RSI/MACD
│   │   │   └── ChartToolbar.tsx        # בחירת Timeframe, אינדיקטורים
│   │   ├── dashboard/
│   │   │   ├── SignalCard.tsx          # כרטיס סיגנל בודד (BUY/SELL + ציון)
│   │   │   ├── WatchlistTable.tsx
│   │   │   └── MarketOverview.tsx
│   │   └── alerts/
│   │       ├── AlertsFeed.tsx
│   │       └── AlertRuleForm.tsx
│   ├── pages/
│   │   ├── Dashboard.tsx
│   │   ├── SymbolDetail.tsx
│   │   ├── Strategies.tsx
│   │   ├── Backtesting.tsx
│   │   ├── AlertsHistory.tsx
│   │   └── Settings.tsx
│   ├── hooks/
│   │   ├── useMarketSocket.ts      # ניהול חיבור WebSocket + reconnect
│   │   ├── useCandles.ts           # React Query hook לנתוני נרות
│   │   └── useSignals.ts
│   ├── stores/                     # Zustand – state גלובלי קליל
│   │   ├── watchlistStore.ts
│   │   └── uiStore.ts
│   ├── lib/
│   │   ├── apiClient.ts            # wrapper סביב fetch/axios
│   │   └── wsClient.ts
│   ├── types/
│   │   └── market.ts               # טיפוסי TypeScript תואמים ל-Pydantic schemas
│   └── App.tsx
├── tailwind.config.ts
└── package.json
```

### 4.2 עמודים מרכזיים (Pages)

| עמוד | תיאור |
|---|---|
| **Dashboard** | תצוגה ראשית: Watchlist עם מחירים חיים, כרטיסי סיגנלים אחרונים, סיכום שוק |
| **Symbol Detail** | גרף Candlestick מלא + כל האינדיקטורים + היסטוריית סיגנלים לסימול הספציפי |
| **Strategies** | רשימת אסטרטגיות, הפעלה/כיבוי, עריכת פרמטרים (למשל סף RSI) |
| **Backtesting** | הרצת בדיקה היסטורית על אסטרטגיה + טווח תאריכים, הצגת עקומת הון ומדדים |
| **Alerts History** | לוג מלא של כל ההתראות שנשלחו, עם סטטוס (נשלח/נכשל) |
| **Settings** | ניהול חשבון, ערוצי התראה (Telegram token, Email), סימולים במעקב |

### 4.3 ניהול State
- **Server State** (נתונים מה-Backend): **TanStack Query (React Query)** – caching, refetching אוטומטי, invalidation אחרי mutations.
- **UI State גלובלי** (Theme, Sidebar פתוח/סגור, Symbol נבחר): **Zustand** – קליל, ללא boilerplate של Redux.
- **State בזמן אמת** (מחירים, סיגנלים חיים): hook ייעודי `useMarketSocket` שמעדכן ישירות את ה-Query Cache של React Query עם נתונים מה-WebSocket (`queryClient.setQueryData`), כך שהגרפים והטבלאות מתעדכנים ללא polling.

### 4.4 גרפים – TradingView Lightweight Charts
- ספריית קוד-פתוח (Apache 2.0) — **שונה** מ"TradingView Charting Library" המסחרית שדורשת אישור, ומה-Widget המוטמע. Lightweight Charts היא הבחירה הנכונה לפרויקט עצמאי.
- מבוססת Canvas, מטפלת בעשרות אלפי נרות בזמן אמת ללא lag.
- **Series נתמכות**: Candlestick (נר ראשי), Line (EMA/SMA), Area (Bollinger Bands), Histogram (Volume, MACD).
- אינדיקטורים כמו RSI/MACD מוצגים ב-**Pane נפרד מתחת לגרף הראשי** (Lightweight Charts תומכת במספר panes מחוברים לאותו ציר X).
- עדכון בזמן אמת: כל טיק חדש מה-WebSocket מבצע `series.update()` על הנר האחרון בלבד (לא רינדור מחדש של כל הגרף) – שומר על ביצועים גבוהים.

### 4.5 עיצוב וממשק – Tailwind + shadcn/ui
- ערכת נושא כהה (Dark Mode) כברירת מחדל – סטנדרט בפלטפורמות מסחר (עייפות עיניים פחותה, קונטרסט טוב לצבעי ירוק/אדום).
- רכיבי shadcn/ui מרכזיים לשימוש: `Card` (כרטיסי סיגנל), `Table` (Watchlist), `Tabs` (Timeframes), `Dialog` (עריכת אסטרטגיה), `Sonner/Toast` (התראות Push בזמן אמת), `Badge` (תיוג BUY/SELL/HOLD בצבע), `Skeleton` (loading states).
- קונבנציית צבע אחידה: ירוק לסיגנל קנייה, אדום למכירה, אפור/צהוב ל-HOLD – עקבי בכל הרכיבים (גרף, טבלה, כרטיסים, התראות).

---

<a name="5"></a>
## 5. Backend – FastAPI

### 5.1 מבנה תיקיות מוצע

```
backend/
├── app/
│   ├── main.py                     # נקודת כניסה, רישום routers
│   ├── api/
│   │   └── v1/
│   │       ├── symbols.py
│   │       ├── candles.py
│   │       ├── signals.py
│   │       ├── strategies.py
│   │       ├── backtests.py
│   │       ├── alerts.py
│   │       └── auth.py
│   ├── ws/
│   │   ├── router.py               # /ws/prices, /ws/signals
│   │   ├── connection_manager.py   # ניהול חיבורי לקוח מרובים
│   │   └── price_feed_client.py    # חיבור יוצא למקור החיצוני
│   ├── core/
│   │   ├── config.py               # Pydantic Settings – משתני סביבה
│   │   ├── security.py             # JWT, hashing
│   │   └── celery_app.py
│   ├── models/                     # SQLAlchemy ORM models
│   ├── schemas/                    # Pydantic request/response schemas
│   ├── services/
│   │   ├── market_data_service.py
│   │   ├── indicators_service.py
│   │   ├── strategy_engine.py
│   │   ├── backtest_service.py
│   │   └── notification_service.py
│   ├── strategies/                 # מימוש כל אסטרטגיה כמודול נפרד
│   │   ├── base.py                 # Strategy abstract base class
│   │   ├── rsi_macd_strategy.py
│   │   └── ema_crossover_strategy.py
│   ├── tasks/                      # Celery tasks
│   │   ├── fetch_market_data.py
│   │   ├── run_strategy_engine.py
│   │   └── dispatch_alerts.py
│   └── db/
│       ├── session.py
│       └── base.py
├── alembic/                        # מיגרציות DB
├── requirements.txt
└── Dockerfile
```

### 5.2 ארכיטקטורת שכבות (Layered Architecture)

```
API Layer (routers)  →  Service Layer (לוגיקה עסקית)  →  Repository/ORM Layer  →  PostgreSQL / Redis
```

- **API Layer**: מקבל בקשות, מבצע ולידציה (Pydantic), מחזיר תשובות – ללא לוגיקה עסקית.
- **Service Layer**: כל הלוגיקה – חישוב אינדיקטורים, הרצת אסטרטגיה, שליחת התראה.
- **Repository/ORM Layer**: SQLAlchemy 2.0 (מומלץ במצב Async) לגישה ל-PostgreSQL.

הפרדה זו מאפשרת לבדוק (Unit Test) את מנוע הסיגנלים בנפרד לגמרי מה-API, ולהחליף מקור נתונים בלי לגעת בלוגיקה.

### 5.3 רשימת API Endpoints עיקריים

| שיטה | Endpoint | תיאור |
|---|---|---|
| `GET` | `/api/v1/symbols` | רשימת כל הסימולים הנתמכים |
| `GET` | `/api/v1/symbols/{id}/candles` | נתוני נרות היסטוריים (עם פרמטר timeframe) |
| `GET` | `/api/v1/symbols/{id}/indicators` | ערכי האינדיקטורים העדכניים לסימול |
| `GET` | `/api/v1/signals/latest` | הסיגנלים האחרונים על כל הסימולים במעקב |
| `GET` | `/api/v1/signals/{symbol_id}/history` | היסטוריית סיגנלים לסימול |
| `GET` `/POST` | `/api/v1/strategies` | רשימת/יצירת אסטרטגיות |
| `PUT` `/DELETE` | `/api/v1/strategies/{id}` | עדכון/מחיקת אסטרטגיה |
| `POST` | `/api/v1/backtests` | הרצת Backtest חדש (async job) |
| `GET` | `/api/v1/backtests/{id}` | תוצאות Backtest (מדדים + עקומת הון) |
| `GET` `/POST` | `/api/v1/alert-rules` | ניהול כללי התראה אישיים |
| `GET` | `/api/v1/alerts/history` | לוג התראות שנשלחו |
| `POST` | `/api/v1/auth/login` `/register` | אימות משתמשים |
| `WS` | `/ws/prices?symbols=...` | סטרימינג מחירים חיים |
| `WS` | `/ws/signals` | סטרימינג סיגנלים חדשים בזמן אמת |

תיעוד אוטומטי מלא (Swagger/OpenAPI) זמין תמיד ב-`/docs` – יתרון מובנה של FastAPI.

---

<a name="6"></a>
## 6. עיבוד נתונים – Pandas + NumPy

- כל נתוני השוק (OHLCV – Open/High/Low/Close/Volume) מנוהלים כ-**DataFrame** עם אינדקס זמן (`DatetimeIndex`), מה שמאפשר:
  - **Resampling** בין Timeframes (למשל בניית נרות של שעה מתוך נרות של דקה): `df.resample('1H').agg({'open':'first','high':'max','low':'min','close':'last','volume':'sum'})`.
  - **חישובים וקטוריים** (ללא לולאות Python איטיות) – חיוני כשמריצים אינדיקטורים על עשרות סימולים במקביל.
  - **Rolling windows** לממוצעים נעים וסטיות תקן.
- NumPy משמש "מתחת למכסה המנוע" של Pandas לחישובים מספריים מהירים (וקטורי C), ונעזרים בו ישירות בחישובים מותאמים אישית (כמו נרמול ציון ביטחון, חישובי Position Sizing).
- **Pipeline טיפוסי**: `Raw ticks → Candle aggregation → DataFrame cleanup (הסרת NaN/outliers) → Indicators calculation → Signal scoring`.

---

<a name="7"></a>
## 7. אינדיקטורים טכניים – TA-Lib / pandas-ta

רשימת האינדיקטורים המומלצים ל-MVP ומעבר לו, מחולקים לפי קטגוריה:

| קטגוריה | אינדיקטורים | שימוש עיקרי |
|---|---|---|
| **Momentum** | RSI, Stochastic Oscillator | זיהוי מצבי Overbought (>70) / Oversold (<30) |
| **Trend** | EMA, SMA, MACD, ADX | כיוון ועוצמת המגמה |
| **Volatility** | ATR, Bollinger Bands | קביעת Stop Loss דינמי, זיהוי דחיסת תנודתיות לפני פריצה |
| **Volume** | OBV, Volume MA | אישור תנועת מחיר על ידי נפח מסחר |

### הסבר קצר לכל אינדיקטור מרכזי

- **RSI (Relative Strength Index)** – מודד momentum בטווח 0–100. מעל 70 = קניית יתר, מתחת ל-30 = מכירת יתר.
- **MACD** – הפרש בין EMA(12) ל-EMA(26), עם קו Signal שהוא EMA(9) של ה-MACD עצמו. חציית הקווים = סיגנל קנייה/מכירה.
- **EMA (Exponential Moving Average)** – ממוצע נע שנותן משקל גבוה יותר למחירים אחרונים; שימושי לזיהוי מגמה (למשל חציית EMA50 מעל EMA200 = "Golden Cross").
- **ATR (Average True Range)** – מודד תנודתיות בפועל; משמש לחישוב Stop Loss יחסי לתנודתיות הנוכחית של הנכס (ולא ערך קבוע).
- **Bollinger Bands** – ממוצע נע ± 2 סטיות תקן; "סחיטה" (Squeeze) של הרצועות מרמזת על פריצה קרובה.
- **ADX** – מודד **עוצמת** המגמה (לא כיוון) – מסנן סיגנלים בשוק "שטוח" ללא מגמה ברורה.

כל האינדיקטורים מחושבים כ-Series חדש שנוסף ל-DataFrame הראשי, ונשמרים ב-Redis (TTL קצר) כדי למנוע חישוב חוזר בכל בקשה.

---

<a name="8"></a>
## 8. מנוע הסיגנלים וההחלטות (Strategy Engine)

זהו **הלב של המערכת** – הרכיב שעונה בפועל על השאלה "האם כדאי להיכנס לעסקה".

### 8.1 עיצוב מונחה-דפוסים (Strategy Pattern)

כל אסטרטגיה היא מחלקה שיורשת מ-Base מופשט, כך שניתן להוסיף אסטרטגיות חדשות בלי לגעת בקוד הקיים:

```python
class BaseStrategy(ABC):
    @abstractmethod
    def evaluate(self, df: pd.DataFrame) -> SignalResult:
        """מקבל DataFrame עם אינדיקטורים מחושבים, מחזיר סיגנל"""
        ...
```

### 8.2 מנגנון ניקוד (Confidence Scoring)

כל אסטרטגיה מגדירה סט תנאים; כל תנאי שמתקיים תורם נקודה. ציון הביטחון הוא היחס בין נקודות שהושגו לסך הנקודות האפשריות:

```python
def calculate_signal(indicators: dict) -> SignalResult:
    score, max_score, reasons = 0, 0, []

    max_score += 1
    if indicators["rsi"] < 30:
        score += 1
        reasons.append("RSI באזור Oversold")

    max_score += 1
    if indicators["macd"] > indicators["macd_signal"]:
        score += 1
        reasons.append("MACD חצה מעל קו הסיגנל")

    max_score += 1
    if indicators["close"] > indicators["ema_50"] > indicators["ema_200"]:
        score += 1
        reasons.append("מגמת עלייה מאושרת (EMA50 מעל EMA200)")

    confidence = round((score / max_score) * 100, 2)
    signal_type = "BUY" if confidence >= 70 else "HOLD"
    return SignalResult(signal_type=signal_type, confidence=confidence, reasons=reasons)
```

### 8.3 שכבות נוספות למנוע

- **אישור רב-טווח-זמן (Multi-Timeframe Confirmation)**: דרישה שהסיגנל יתאשר גם ב-Timeframe גבוה יותר (למשל סיגנל ב-15 דקות מתאשר רק אם גם שעתי בכיוון דומה) – מפחית משמעותית False Positives.
- **פרמטרי ניהול סיכון נלווים**: לצד הסיגנל, המנוע מציע (לא מבצע!) Stop Loss מבוסס ATR (`entry - 1.5*ATR`) ו-Take Profit לפי יחס סיכוי/סיכון (למשל 1:2).
- **פתרון קונפליקטים בין אסטרטגיות**: כשכמה אסטרטגיות רצות על אותו סימול – ניתן להשתמש ב-Weighted Voting (כל אסטרטגיה מקבלת משקל לפי ביצועיה ההיסטוריים ב-Backtesting) או לדרוש קונצנזוס.
- **דוגמאות אסטרטגיות מוכנות**: RSI+MACD Combo, EMA Golden/Death Cross, Bollinger Squeeze Breakout, ATR Volatility Breakout, Mean-Reversion vs Trend-Following.

> ⚠️ אסטרטגיה חדשה **לעולם לא** עוברת לשימוש חי לפני שעברה Backtesting מקיף (סעיף הבא) – זהו כלל ברזל למניעת "אסטרטגיות שנראות טוב על הנייר" אך מפסידות בפועל (Overfitting).

---

<a name="9"></a>
## 9. Backtesting – vectorbt

- **vectorbt** מריץ בדיקות היסטוריות בצורה **וקטורית** (NumPy/Numba) במקום לולאות Python – מאפשר לבדוק **אלפי קומבינציות פרמטרים** (למשל: כל שילוב אפשרי של סף RSI בין 20–35) תוך שניות, במקום שעות.
- **תהליך טיפוסי**:
  1. שליפת נתונים היסטוריים מ-PostgreSQL ל-DataFrame.
  2. הרצת האסטרטגיה על כל הטווח, כולל עמלות ו-Slippage משוערים.
  3. חילוץ מדדי ביצוע: `Total Return`, `Win Rate`, `Sharpe Ratio`, `Max Drawdown`, `Profit Factor`.
  4. שמירת התוצאות (כולל עקומת הון – Equity Curve) בטבלת `backtest_results`.
- **שימוש ב-Parameter Optimization**: vectorbt מאפשר להריץ Grid Search על טווחי פרמטרים ולמצוא את הקומבינציה שהניבה את יחס הסיכון/תשואה הטוב ביותר – תוך זהירות מ-Overfitting (מומלץ לבדוק תמיד גם על "תקופת Out-of-Sample" שלא נבדקה באופטימיזציה).
- הצגת התוצאות ב-Frontend: גרף עקומת הון (Line chart), טבלת עסקאות בודדות, וכרטיסי מדדים מרכזיים.
- לתשומת לב: קיימת גם גרסת **vectorbt PRO** בתשלום עם יכולות מתקדמות נוספות; הגרסה הקוד-פתוח מספיקה בהחלט לשלב זה.

---

<a name="10"></a>
## 10. בסיס נתונים – PostgreSQL

### 10.1 סכמת טבלאות מוצעת

```sql
-- סימולים/מכשירים פיננסיים
CREATE TABLE symbols (
    id SERIAL PRIMARY KEY,
    ticker VARCHAR(20) NOT NULL UNIQUE,
    name VARCHAR(100),
    asset_type VARCHAR(20),        -- crypto / stock / forex
    exchange VARCHAR(50),
    is_active BOOLEAN DEFAULT TRUE
);

-- נתוני נרות (OHLCV)
CREATE TABLE candles (
    id BIGSERIAL PRIMARY KEY,
    symbol_id INT REFERENCES symbols(id),
    timeframe VARCHAR(5),          -- 1m, 5m, 1h, 1d
    ts TIMESTAMPTZ NOT NULL,
    open NUMERIC(18,8), high NUMERIC(18,8),
    low NUMERIC(18,8),  close NUMERIC(18,8),
    volume NUMERIC(24,8),
    UNIQUE(symbol_id, timeframe, ts)
);

-- אסטרטגיות
CREATE TABLE strategies (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100),
    description TEXT,
    parameters JSONB,              -- {"rsi_threshold": 30, ...}
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- סיגנלים שנוצרו
CREATE TABLE signals (
    id BIGSERIAL PRIMARY KEY,
    symbol_id INT REFERENCES symbols(id),
    strategy_id INT REFERENCES strategies(id),
    ts TIMESTAMPTZ NOT NULL,
    signal_type VARCHAR(10),       -- BUY / SELL / HOLD
    confidence_score NUMERIC(5,2),
    price_at_signal NUMERIC(18,8),
    suggested_stop_loss NUMERIC(18,8),
    suggested_take_profit NUMERIC(18,8),
    indicators_snapshot JSONB,
    reasons TEXT[],
    created_at TIMESTAMPTZ DEFAULT now()
);

-- תוצאות Backtesting
CREATE TABLE backtest_results (
    id SERIAL PRIMARY KEY,
    strategy_id INT REFERENCES strategies(id),
    symbol_id INT REFERENCES symbols(id),
    date_from DATE, date_to DATE,
    total_return NUMERIC(10,4), win_rate NUMERIC(5,2),
    sharpe_ratio NUMERIC(6,3), max_drawdown NUMERIC(6,3),
    equity_curve JSONB,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- משתמשים
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    hashed_password VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- רשימת מעקב אישית
CREATE TABLE watchlists (
    user_id INT REFERENCES users(id),
    symbol_id INT REFERENCES symbols(id),
    PRIMARY KEY (user_id, symbol_id)
);

-- כללי התראה אישיים
CREATE TABLE alert_rules (
    id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(id),
    symbol_id INT REFERENCES symbols(id),
    strategy_id INT REFERENCES strategies(id),
    min_confidence NUMERIC(5,2) DEFAULT 70,
    channels TEXT[],               -- ['email','telegram']
    is_active BOOLEAN DEFAULT TRUE
);

-- לוג התראות שנשלחו
CREATE TABLE alerts_log (
    id BIGSERIAL PRIMARY KEY,
    user_id INT REFERENCES users(id),
    signal_id BIGINT REFERENCES signals(id),
    channel VARCHAR(20),
    status VARCHAR(20),            -- sent / failed / pending
    sent_at TIMESTAMPTZ
);
```

### 10.2 המלצה: הרחבת TimescaleDB
טבלת `candles` תגדל מהר מאוד (אלפי שורות ליום לכל סימול). מומלץ מאוד להפוך אותה ל-**Hypertable** באמצעות תוסף **TimescaleDB** (הרחבה חינמית ל-PostgreSQL) – משפר דרמטית ביצועי כתיבה/קריאה על נתוני Time Series, ותומך ב-Compression אוטומטי לנתונים ישנים.

---

<a name="11"></a>
## 11. Cache – Redis

Redis משמש בשלושה תפקידים מקבילים במערכת:

| שימוש | Key לדוגמה | TTL |
|---|---|---|
| **מחיר אחרון (Hot Price)** | `price:BTCUSDT` | ללא TTL, נדרס בכל טיק |
| **אינדיקטורים מחושבים** | `indicators:BTCUSDT:1h` | 30–60 שניות |
| **Pub/Sub לעדכונים חיים** | `channel:signals`, `channel:prices` | – (Event-based) |
| **Broker ל-Celery** | תורי משימות פנימיים | – |
| **Rate limiting / Session** | `ratelimit:{user_id}` | לפי חלון זמן |

**חשיבות ה-Pub/Sub**: כאשר יש כמה Instances של FastAPI רצים (Scale Out), חיבור WebSocket של משתמש מסוים מוחזק ע"י Instance ספציפי. Redis Pub/Sub מאפשר לכל Instance "לשמוע" עדכון סיגנל שנוצר ב-Instance/Worker אחר, ולהעביר אותו הלאה ל-Clients שלו – כך המערכת נשארת Stateless וניתנת לסקיילינג אופקי.

---

<a name="12"></a>
## 12. משימות רקע – Celery / APScheduler

### מתי להשתמש בכל אחד

| | APScheduler | Celery + Celery Beat |
|---|---|---|
| **מורכבות הקמה** | נמוכה – רץ בתוך תהליך Python אחד | גבוהה יותר – דורש Broker (Redis) ותהליכי Worker נפרדים |
| **מתאים ל-** | MVP, שרת יחיד, משימות פשוטות | Production, סקיילינג אופקי, משימות ארוכות/כבדות |
| **Retry/Failure handling** | בסיסי | מתקדם (retry אוטומטי, dead-letter queues) |
| **המלצה** | התחלה מהירה בפיתוח | מעבר אליו לפני Production |

### משימות רקע עיקריות

```python
# tasks/fetch_market_data.py
@celery_app.task
def fetch_latest_candles():
    """רץ כל 60 שניות – מושך נתונים לכל הסימולים הפעילים"""

# tasks/run_strategy_engine.py
@celery_app.task
def evaluate_all_strategies():
    """רץ אחרי כל עדכון נתונים – מריץ את כל האסטרטגיות הפעילות"""

# tasks/dispatch_alerts.py
@celery_app.task
def check_and_send_alerts():
    """משווה סיגנלים חדשים מול alert_rules ושולח התראות"""

# תחזוקה
@celery_app.task
def cleanup_old_tick_data():
    """מארכב/מוחק נתוני טיק ישנים כדי לשמור על ביצועי ה-DB"""
```

**Celery Beat** מתזמן את המשימות הללו (Cron-like schedule), בעוד **Celery Workers** (אפשר כמה, לפי עומס) מבצעים אותן בפועל בתהליכים נפרדים – כך שבקשת HTTP למשתמש לעולם לא "נתקעת" בזמן שמתבצע חישוב כבד.

---

<a name="13"></a>
## 13. תקשורת בזמן אמת – WebSocket

קיימות **שתי שכבות WebSocket נפרדות**:

### 13.1 חיבור נכנס (Inbound) – למקור הנתונים
חיבור מתמיד מה-Backend אל ה-Exchange/Data Provider (למשל `wss://stream.binance.com`), עם:
- **Reconnect אוטומטי** עם Exponential Backoff אם החיבור נופל.
- **Heartbeat/Ping-Pong** לזיהוי מוקדם של ניתוקים.
- מנוי (Subscribe) דינמי לרשימת הסימולים הפעילים בלבד (לא לכל השוק).

### 13.2 חיבור יוצא (Outbound) – ל-Frontend
FastAPI חושף `WebSocket endpoint` משלו (`/ws/prices`, `/ws/signals`) שהלקוח (React) מתחבר אליו:

```python
class ConnectionManager:
    def __init__(self):
        self.active_connections: dict[str, list[WebSocket]] = {}

    async def connect(self, symbol: str, ws: WebSocket):
        await ws.accept()
        self.active_connections.setdefault(symbol, []).append(ws)

    async def broadcast(self, symbol: str, message: dict):
        for connection in self.active_connections.get(symbol, []):
            await connection.send_json(message)
```

- ניהול ריבוי חיבורים במחלקת `ConnectionManager` (דפוס נפוץ ב-FastAPI).
- שידור (Broadcast) מתבצע דרך Redis Pub/Sub (ראו סעיף 11) כדי לתמוך במספר Instances.
- הלקוח שולח רשימת סימולים לצפייה (Subscribe message) מיד עם החיבור.

---

<a name="14"></a>
## 14. ולידציית נתונים – Pydantic

Pydantic (v2) משמש בשלוש נקודות קריטיות:

1. **ולידציית קלט/פלט ב-API** – כל Request/Response מוגדר כ-`BaseModel`, כך שבקשה עם שדה חסר/סוג שגוי נדחית אוטומטית עם שגיאת 422 ברורה.
2. **ניהול הגדרות סביבה** (`pydantic-settings`) – כל משתני הסביבה (`DATABASE_URL`, `REDIS_URL`, API Keys) נטענים ומאומתים פעם אחת בעלייה, במקום `os.environ.get()` מפוזר בקוד.
3. **סינון נתוני שוק פגומים** – טיק עם מחיר 0 או שלילי, timestamp עתידי, או Spread לא הגיוני נדחה **לפני** שהוא נכנס ל-DB, כדי לא "להרעיל" חישובי אינדיקטורים.

```python
class CandleIn(BaseModel):
    symbol: str
    timeframe: Literal["1m","5m","15m","1h","4h","1d"]
    ts: datetime
    open: float = Field(gt=0)
    high: float = Field(gt=0)
    low: float = Field(gt=0)
    close: float = Field(gt=0)
    volume: float = Field(ge=0)

    @model_validator(mode="after")
    def check_ohlc_consistency(self):
        if not (self.low <= self.open <= self.high and self.low <= self.close <= self.high):
            raise ValueError("ערכי OHLC לא עקביים")
        return self
```

---

<a name="15"></a>
## 15. מערכת התראות (Alerts & Notifications)

### 15.1 זרימת התראה
`סיגנל חדש` → בדיקה מול `alert_rules` של כל המשתמשים → אם `confidence ≥ min_confidence` המוגדר → שליחה בערוצים שנבחרו.

### 15.2 ערוצים נתמכים

| ערוץ | טכנולוגיה | הערה |
|---|---|---|
| **In-App** | WebSocket + shadcn/ui Toast/Sonner | מיידי, לא דורש הגדרה |
| **Telegram** | `python-telegram-bot` | פופולרי מאוד לשימוש זה, פשוט להטמעה |
| **Email** | SMTP / SendGrid / Amazon SES | טוב לסיכומים יומיים ולא רק להתראות מיידיות |
| **Web Push** | Web Push API | התראות גם כשהדפדפן סגור |
| **(הרחבה)** | Discord Webhook, SMS (Twilio) | לפי צורך |

### 15.3 מניעת "רעש התראות" (Alert Fatigue)
- **דה-דופליקציה**: התראה נשלחת רק כשיש **שינוי מצב** (למשל מ-HOLD ל-BUY), לא בכל מחזור הערכה שבו הסיגנל עדיין תקף.
- **Cooldown** מוגדר לכל כלל (למשל לא לשלוח שוב על אותו סימול/אסטרטגיה תוך 30 דקות).
- מתן אפשרות למשתמש לקבץ התראות לסיכום תקופתי במקום התראה בודדת לכל אירוע.

---

<a name="16"></a>
## 16. Deployment – Docker

### 16.1 docker-compose.yml (ליבה)

```yaml
version: "3.9"

services:
  frontend:
    build: ./frontend
    ports: ["3000:80"]
    depends_on: [backend]

  backend:
    build: ./backend
    ports: ["8000:8000"]
    env_file: .env
    depends_on: [postgres, redis]

  celery-worker:
    build: ./backend
    command: celery -A app.core.celery_app worker --loglevel=info
    env_file: .env
    depends_on: [redis, postgres]

  celery-beat:
    build: ./backend
    command: celery -A app.core.celery_app beat --loglevel=info
    env_file: .env
    depends_on: [redis]

  postgres:
    image: postgres:16
    environment:
      POSTGRES_DB: trading_db
      POSTGRES_USER: trading_user
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes: ["pg_data:/var/lib/postgresql/data"]
    ports: ["5432:5432"]

  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]

volumes:
  pg_data:
```

### 16.2 נקודות חשובות ל-Dockerfile של ה-Backend
- Base image: `python:3.12-slim`.
- אם משתמשים ב-**TA-Lib** (לא pandas-ta): נדרש להתקין קודם את ספריית ה-C (`build-essential`, הורדת מקור TA-Lib, `./configure && make && make install`) **לפני** `pip install ta-lib` – שלב שמפתחים רבים נתקעים בו; זו סיבה טובה נוספת להתחיל עם pandas-ta.
- Multi-stage build ל-**Frontend**: שלב 1 בונה עם Node (`npm run build`), שלב 2 מגיש את הקבצים הסטטיים דרך Nginx קליל.

### 16.3 שיקולי Production נוספים
- **Reverse Proxy** (Nginx/Traefik) מול הכול – SSL termination, ניתוב בין Frontend/Backend/WebSocket.
- **Health checks** לכל שירות ב-compose.
- קובץ `docker-compose.override.yml` נפרד ל-Dev מול `docker-compose.prod.yml` ל-Production (restart policies, resource limits).
- ניטור (מומלץ כהרחבה עתידית): **Prometheus + Grafana** למדדים, **Sentry** למעקב שגיאות.

---

<a name="17"></a>
## 17. אבטחה

- **אימות**: JWT (Access + Refresh tokens), סיסמאות מוצפנות עם bcrypt/argon2.
- **הרשאות API**: הפרדה בין Endpoints ציבוריים (מחירים, גרפים) ל-Endpoints מוגנים (הגדרות אישיות, כללי התראה).
- **Rate Limiting**: הגנה על ה-API (למשל עם `slowapi`) — חשוב במיוחד כי גם מקורות הנתונים החיצוניים מגבילים קצב בקשות.
- **CORS** מוגדר במפורש לדומיין ה-Frontend בלבד.
- **סודות**: מפתחות API (לספקי נתונים, Telegram Bot Token) נשמרים ב-`.env` שלא נכנס ל-Git; ב-Production מומלץ Secrets Manager (AWS Secrets Manager / HashiCorp Vault).
- **הצפנה בעתיד**: אם בהמשך תתווסף אפשרות לחבר חשבון ברוקר/בורסה אמיתי של המשתמש (ל-Execution) – מפתחות ה-API של המשתמש **חייבים** הצפנה ב-DB (not plaintext), לא רק ב-transit.
- כל תעבורה – HTTPS/WSS בלבד ב-Production (נאכף ב-Reverse Proxy).

---

<a name="18"></a>
## 18. מפת דרכים לפיתוח (Roadmap)

| שלב | תכולה |
|---|---|
| **1 – MVP** | חיבור למקור נתונים אחד, גרף Candlestick בסיסי, 2–3 אינדיקטורים (RSI, EMA), Dashboard פשוט ללא התראות |
| **2 – מנוע סיגנלים** | מימוש Strategy Engine מבוסס-חוקים, שמירת סיגנלים ב-DB, הצגה בממשק |
| **3 – Backtesting** | אינטגרציית vectorbt, עמוד תוצאות Backtest עם עקומת הון ומדדים |
| **4 – התראות** | Celery + Beat, שילוב Telegram/Email, מסך הגדרת כללי התראה אישיים |
| **5 – Realtime מלא** | WebSocket דו-כיווני מלא, עדכון חי של Dashboard ללא Polling |
| **6 – הרחבה וסקייל** | ריבוי אסטרטגיות עם Weighted Voting, Multi-Timeframe confirmation, אופטימיזציית ביצועים, TimescaleDB |

---

<a name="19"></a>
## 19. הרחבות עתידיות

- **ציון מבוסס Machine Learning**: מודל שלומד ממאגר הסיגנלים וההיסטוריה איזה שילוב אינדיקטורים חזה הכי טוב בעבר, כתוסף (לא תחליף) לניקוד מבוסס-חוקים.
- **ניתוח סנטימנט**: שילוב חדשות/רשתות חברתיות כאינדיקטור נוסף.
- **Paper Trading Simulator**: "חשבון וירטואלי" שמדמה ביצוע אוטומטי של הסיגנלים לצורך בדיקה עתידית (Forward Testing) לפני מעבר לכסף אמיתי.
- **תמיכה במספר סוגי נכסים** (קריפטו + מניות + פורקס) תחת אותה תשתית.
- **אפליקציית מובייל** (React Native) שמתחברת לאותו Backend.
- **Execution אמיתי** (בזהירות רבה): רק בשלב מתקדם ובוגר, עם ניהול סיכונים מחמיר, Kill switch ידני, ודרישות רגולטוריות רלוונטיות למדינת הפעילות.

---

<a name="20"></a>
## 20. הערות חשובות – היבטים תפעוליים ורגולטוריים

מערכת שמייצרת סיגנלי "כדאי/לא כדאי להיכנס לעסקה" נחשבת רגישה יותר ממערכת תצוגה סטטית. כמה עקרונות מומלצים לשילוב **בתוך המוצר עצמו**, לא רק כהערה במסמך:

- **Disclaimer גלוי בממשק**: הבהרה קבועה שהסיגנלים הם תוצר של ניתוח טכני-סטטיסטי אוטומטי, אינם ייעוץ פיננסי, ואינם מבטיחים תוצאה – מוצג ליד כל סיגנל, לא רק פעם אחת ב-Onboarding.
- **שקיפות הנימוקים**: כל סיגנל מציג את הסיבות (`reasons`) שהובילו אליו – לא רק "BUY", אלא *למה*. זה גם בונה אמון וגם עוזר למשתמש ללמוד.
- **Backtesting לפני אמון**: לעולם לא להציג אסטרטגיה חדשה כ"מומלצת" בלי היסטוריית Backtest נלווית וזמינה לצפייה.
- **התחלה ב-Paper Trading**: מומלץ להנחות משתמשים חדשים להתנסות במעקב וירטואלי לפני הסתמכות על כסף אמיתי.
- אם המוצר יופץ מסחרית, מומלץ להתייעץ עם עו"ד המתמחה ברגולציה פיננסית באזור הפעילות הרלוונטי (ברוב המקומות, כלי שמספק "המלצות מסחר" עשוי לחייב עמידה בדרישות רישוי מסוימות, גם אם אינו מבצע עסקאות בעצמו) – זהו תחום שמשתנה משמעותית בין מדינות ואינו חלק מהיקף מסמך טכני זה.

---

<a name="21"></a>
## 21. מילון מונחים

| מונח | הסבר |
|---|---|
| **OHLCV** | Open, High, Low, Close, Volume – חמשת הערכים שמרכיבים נר מסחר |
| **Backtesting** | הרצת אסטרטגיה על נתונים היסטוריים כדי לבדוק כיצד הייתה מתפקדת |
| **Slippage** | הפרש בין המחיר המצופה לביצוע עסקה למחיר בפועל |
| **Drawdown** | הירידה המקסימלית מפסגה לשפל בעקומת ההון בתקופה נתונה |
| **Sharpe Ratio** | מדד תשואה מותאם-סיכון (תשואה עודפת חלקי תנודתיות) |
| **Overfitting** | אסטרטגיה ש"משתפרת" מדי על נתוני העבר הספציפיים ונכשלת על נתונים חדשים |
| **Golden/Death Cross** | חציית EMA50 מעל/מתחת ל-EMA200 – סיגנל מגמה קלאסי |
| **Pub/Sub** | דפוס תקשורת שבו מפרסם (Publisher) שולח הודעה לערוץ, וכל המנויים (Subscribers) מקבלים אותה |

---

### סיכום
המסמך מכסה את כל 13 רכיבי הסטאק שהוגדרו, מהצגת הנתונים ועד קבלת ההחלטה עצמה, כולל סכמת DB מלאה, מבנה תיקיות ל-Frontend ול-Backend, ומפת דרכים מדורגת שמאפשרת להתחיל מ-MVP קטן ולהתרחב בהדרגה. אפשר להשתמש בו כבסיס ישיר להתחלת פיתוח.
