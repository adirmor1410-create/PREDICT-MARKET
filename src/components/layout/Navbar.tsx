import React from 'react';
import { Activity, Bell, Compass, LineChart, PlayCircle, Settings, Zap, BookOpen } from 'lucide-react';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isWsLive: boolean;
  unreadAlertsCount: number;
  onOpenGuide: (indicatorId?: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  isWsLive,
  unreadAlertsCount,
  onOpenGuide
}) => {
  const navItems = [
    { id: 'dashboard', label: 'דשבורד ראשי', icon: Activity },
    { id: 'charts', label: 'גרף וניתוח חי', icon: LineChart },
    { id: 'strategies', label: 'אסטרטגיות וסיגנלים', icon: Compass },
    { id: 'backtest', label: 'סטודיו Backtesting', icon: PlayCircle },
    { id: 'alerts', label: 'מרכז התראות', icon: Bell, badge: unreadAlertsCount },
    { id: 'settings', label: 'הגדרות', icon: Settings },
  ];

  return (
    <header className="bg-[#0D1322]/95 backdrop-blur-lg border-b border-[#1E293F] sticky top-0 z-40 shadow-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">
          {/* Logo & Branding - Large & Prominent */}
          <div
            className="flex items-center gap-3.5 cursor-pointer select-none group"
            onClick={() => setActiveTab('dashboard')}
          >
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-blue-600 flex items-center justify-center shadow-lg shadow-emerald-500/30 border border-emerald-400/40 group-hover:scale-105 transition-transform">
              <Zap className="w-6 h-6 text-slate-950 font-bold fill-slate-950" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <span className="font-extrabold text-xl tracking-tight text-white group-hover:text-emerald-400 transition-colors">
                  MARKET PRO
                </span>
                <span className="text-xs uppercase font-extrabold tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  Signals v2.0
                </span>
              </div>
              <p className="text-xs text-slate-400 font-medium">פלטפורמת חיזוי שוק וסיגנלים למסחר</p>
            </div>
          </div>

          {/* Nav Links - Large & Comfortable */}
          <nav className="hidden lg:flex items-center gap-1.5 bg-[#12192B] p-1.5 rounded-2xl border border-[#202C44] shadow-inner">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`relative flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-sm font-bold transition-all ${
                    isActive
                      ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/25 scale-[1.02]'
                      : 'text-slate-300 hover:text-white hover:bg-[#1A253D]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-slate-950' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`text-xs px-1.5 py-0.2 rounded-full font-extrabold ${
                        isActive ? 'bg-slate-950 text-emerald-400' : 'bg-rose-500 text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Action buttons: Indicators Guide Button + Status */}
          <div className="flex items-center gap-3">
            {/* Friendly Indicators Guide Popup Button - Prominent */}
            <button
              onClick={() => onOpenGuide()}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500/20 via-teal-500/20 to-blue-500/20 hover:from-emerald-500/30 hover:to-blue-500/30 border border-emerald-500/40 text-emerald-300 hover:text-white text-xs sm:text-sm font-bold transition-all shadow-md shadow-emerald-500/10 hover:scale-105 active:scale-95"
              title="לחץ כאן לפתיחת מדריך והסברים על כל האינדיקטורים"
            >
              <BookOpen className="w-4 h-4 text-emerald-400" />
              <span>מדריך אינדיקטורים</span>
            </button>

            {/* Live Feed Status Pill */}
            <div className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-xl bg-[#12192B] border border-[#202C44]">
              <span className="relative flex h-2.5 w-2.5">
                {isWsLive && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                )}
                <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${isWsLive ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
              </span>
              <span className="text-xs font-mono text-slate-300 font-semibold">
                {isWsLive ? 'WebSocket LIVE' : 'FEED ACTIVE'}
              </span>
            </div>

            {/* Settings Button */}
            <button
              onClick={() => setActiveTab('settings')}
              className="p-2.5 rounded-xl bg-[#12192B] hover:bg-[#1A253D] border border-[#202C44] text-slate-300 hover:text-white transition-colors"
              title="הגדרות מערכת"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Nav Bar */}
      <div className="lg:hidden flex items-center justify-around border-t border-[#1E293F] bg-[#0E1526] px-2 py-2.5 overflow-x-auto no-scrollbar">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                isActive ? 'text-emerald-400 bg-emerald-500/10' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </div>
    </header>
  );
};
