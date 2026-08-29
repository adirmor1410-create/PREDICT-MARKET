import React, { useState } from 'react';
import { UserSettings } from '../types/market';
import { Settings, Shield, MessageSquare, Bell, Globe, Save, CheckCircle2, Radio } from 'lucide-react';

interface SettingsPageProps {
  settings: UserSettings;
  onSaveSettings: (newSettings: UserSettings) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ settings, onSaveSettings }) => {
  const [formData, setFormData] = useState<UserSettings>({ ...settings });
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(formData);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="p-5 rounded-xl bg-[#111728] border border-[#1E293F] shadow-lg flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Settings className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-white">הגדרות מערכת ואינטגרציות (Platform Settings)</h2>
          </div>
          <p className="text-xs text-slate-400">ניהול סיכונים, התראות טלגרם והגדרות הזנת נתונים חיה</p>
        </div>

        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 transition-all flex items-center gap-1.5"
        >
          <Save className="w-4 h-4" />
          <span>שמור הגדרות</span>
        </button>
      </div>

      {savedSuccess && (
        <div className="p-3 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4" />
          <span>ההגדרות נשמרו בהצלחה במערכת!</span>
        </div>
      )}

      {/* 1. Risk Management Defaults */}
      <div className="p-5 rounded-xl bg-[#111728] border border-[#1E293F] shadow-lg space-y-4">
        <div className="flex items-center gap-2 border-b border-[#1E293F] pb-3">
          <Shield className="w-4 h-4 text-purple-400" />
          <h3 className="font-bold text-white text-sm">הגדרות ברירת מחדל לניהול סיכונים</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-400 font-semibold mb-1">סיכון מקסימלי לעסקה (% מיתרת החשבון)</label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              max="10"
              value={formData.defaultRiskPercent}
              onChange={(e) => setFormData({ ...formData, defaultRiskPercent: Number(e.target.value) })}
              className="w-full bg-[#0A0E18] border border-[#1F293D] rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
            />
            <span className="text-[11px] text-slate-500 mt-1 block">המלצה מקצועית: 1.0% - 2.0%</span>
          </div>

          <div>
            <label className="block text-xs text-slate-400 font-semibold mb-1">יחס סיכוי/סיכון רצוי (Take Profit R:R)</label>
            <input
              type="number"
              step="0.1"
              min="1.0"
              max="5.0"
              value={formData.defaultTakeProfitRR}
              onChange={(e) => setFormData({ ...formData, defaultTakeProfitRR: Number(e.target.value) })}
              className="w-full bg-[#0A0E18] border border-[#1F293D] rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
            />
            <span className="text-[11px] text-slate-500 mt-1 block">לדוגמה: 1.5 מייצג יעד רווח של פי 1.5 מהמרחק ל-Stop Loss</span>
          </div>
        </div>
      </div>

      {/* 2. Telegram Bot Integration */}
      <div className="p-5 rounded-xl bg-[#111728] border border-[#1E293F] shadow-lg space-y-4">
        <div className="flex items-center gap-2 border-b border-[#1E293F] pb-3">
          <MessageSquare className="w-4 h-4 text-sky-400" />
          <h3 className="font-bold text-white text-sm">אינטגרציה לבוט טלגרם (Telegram Bot Notifications)</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-400 font-semibold mb-1">Telegram Bot Token</label>
            <input
              type="text"
              value={formData.telegramBotToken}
              onChange={(e) => setFormData({ ...formData, telegramBotToken: e.target.value })}
              className="w-full bg-[#0A0E18] border border-[#1F293D] rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 font-semibold mb-1">Telegram Chat ID</label>
            <input
              type="text"
              value={formData.telegramChatId}
              onChange={(e) => setFormData({ ...formData, telegramChatId: e.target.value })}
              className="w-full bg-[#0A0E18] border border-[#1F293D] rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>
      </div>

      {/* 3. Live Data & Audio Preferences */}
      <div className="p-5 rounded-xl bg-[#111728] border border-[#1E293F] shadow-lg space-y-4">
        <div className="flex items-center gap-2 border-b border-[#1E293F] pb-3">
          <Radio className="w-4 h-4 text-emerald-400" />
          <h3 className="font-bold text-white text-sm">הזנת נתונים והעדפות תצוגה</h3>
        </div>

        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between p-3 rounded-lg bg-[#0A0E18] border border-[#1A2338]">
            <div>
              <div className="font-bold text-slate-200">חיבור WebSocket חי (Binance Real-Time Stream)</div>
              <div className="text-[11px] text-slate-400">קבלת טיקים ומחירים חיים בזמן אמת</div>
            </div>
            <input
              type="checkbox"
              checked={formData.liveWebSocketEnabled}
              onChange={(e) => setFormData({ ...formData, liveWebSocketEnabled: e.target.checked })}
              className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg bg-[#0A0E18] border border-[#1A2338]">
            <div>
              <div className="font-bold text-slate-200">התראות קוליות (Audio Chime)</div>
              <div className="text-[11px] text-slate-400">השמעת צליל בעת הפקת סיגנל ביטחון גבוה</div>
            </div>
            <input
              type="checkbox"
              checked={formData.soundEnabled}
              onChange={(e) => setFormData({ ...formData, soundEnabled: e.target.checked })}
              className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
            />
          </div>
        </div>
      </div>
    </form>
  );
};
