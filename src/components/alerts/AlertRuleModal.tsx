import React, { useState } from 'react';
import { AlertChannel, AlertRule, Strategy, SymbolInfo } from '../../types/market';
import { X, Bell, Plus, Save } from 'lucide-react';

interface AlertRuleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveRule: (rule: AlertRule) => void;
  symbols: SymbolInfo[];
  strategies: Strategy[];
}

export const AlertRuleModal: React.FC<AlertRuleModalProps> = ({
  isOpen,
  onClose,
  onSaveRule,
  symbols,
  strategies
}) => {
  if (!isOpen) return null;

  const [symbolId, setSymbolId] = useState(symbols[0]?.id || '');
  const [strategyId, setStrategyId] = useState(strategies[0]?.id || '');
  const [minConfidence, setMinConfidence] = useState<number>(75);
  const [channels, setChannels] = useState<AlertChannel[]>(['in_app', 'telegram']);
  const [cooldownMinutes, setCooldownMinutes] = useState<number>(15);

  const toggleChannel = (ch: AlertChannel) => {
    if (channels.includes(ch)) {
      if (channels.length > 1) {
        setChannels(channels.filter(c => c !== ch));
      }
    } else {
      setChannels([...channels, ch]);
    }
  };

  const handleSave = () => {
    const sym = symbols.find(s => s.id === symbolId);
    const newRule: AlertRule = {
      id: `rule-${Date.now()}`,
      symbolId,
      symbolTicker: sym ? sym.ticker : 'UNKNOWN',
      strategyId,
      minConfidence,
      channels,
      isActive: true,
      cooldownMinutes
    };
    onSaveRule(newRule);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="bg-[#111728] border border-[#1E293F] rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between p-4 border-b border-[#1E293F] bg-[#0D121F]">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-emerald-400" />
            <h3 className="font-bold text-white text-base">הגדרת כלל התראה חדש (Alert Rule)</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded text-slate-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Symbol */}
          <div>
            <label className="block text-xs text-slate-400 font-semibold mb-1">נכס למעקב</label>
            <select
              value={symbolId}
              onChange={(e) => setSymbolId(e.target.value)}
              className="w-full bg-[#0A0E18] border border-[#1F293D] rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
            >
              {symbols.map(s => (
                <option key={s.id} value={s.id}>
                  {s.ticker} - {s.nameHe || s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Strategy */}
          <div>
            <label className="block text-xs text-slate-400 font-semibold mb-1">אסטרטגיה מפעילה</label>
            <select
              value={strategyId}
              onChange={(e) => setStrategyId(e.target.value)}
              className="w-full bg-[#0A0E18] border border-[#1F293D] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
            >
              {strategies.map(st => (
                <option key={st.id} value={st.id}>
                  {st.nameHe || st.name}
                </option>
              ))}
            </select>
          </div>

          {/* Min Confidence */}
          <div>
            <div className="flex justify-between text-xs text-slate-300 font-semibold mb-1">
              <span>סף ביטחון מינימלי להתראה</span>
              <span className="font-mono text-emerald-400 font-bold">{minConfidence}%</span>
            </div>
            <input
              type="range"
              min="50"
              max="95"
              step="5"
              value={minConfidence}
              onChange={(e) => setMinConfidence(Number(e.target.value))}
              className="w-full accent-emerald-500 bg-slate-800"
            />
          </div>

          {/* Channels Multi-select */}
          <div>
            <label className="block text-xs text-slate-400 font-semibold mb-2">ערוצי קבלת התראה</label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'in_app' as AlertChannel, label: 'In-App Popups (בדפדפן)' },
                { id: 'telegram' as AlertChannel, label: 'בוט טלגרם (Telegram)' },
                { id: 'email' as AlertChannel, label: 'אימייל (Email Digest)' },
                { id: 'push' as AlertChannel, label: 'Web Push (לנייד/דסקטופ)' },
              ].map(ch => {
                const isSelected = channels.includes(ch.id);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => toggleChannel(ch.id)}
                    className={`p-2.5 rounded-lg border text-xs font-semibold text-right transition-all flex items-center justify-between ${
                      isSelected
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 font-bold'
                        : 'bg-[#0A0E18] text-slate-400 border-[#1F293D]'
                    }`}
                  >
                    <span>{ch.label}</span>
                    <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center text-[10px] ${
                      isSelected ? 'border-emerald-400 bg-emerald-400 text-slate-950 font-bold' : 'border-slate-600'
                    }`}>
                      {isSelected ? '✓' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cooldown */}
          <div>
            <label className="block text-xs text-slate-400 font-semibold mb-1">השהיית התראה חוזרת (Cooldown - בדקות)</label>
            <input
              type="number"
              min="1"
              max="240"
              value={cooldownMinutes}
              onChange={(e) => setCooldownMinutes(Math.max(1, Number(e.target.value)))}
              className="w-full bg-[#0A0E18] border border-[#1F293D] rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
            />
            <span className="text-[11px] text-slate-500 mt-1 block">מונע הצפת התראות על אותו הסימול</span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 p-4 border-t border-[#1E293F] bg-[#0D121F]">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#1A243B] hover:bg-slate-700 text-slate-300 text-xs font-semibold"
          >
            ביטול
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold shadow-md shadow-emerald-500/20 flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            <span>שמור כלל התראה</span>
          </button>
        </div>
      </div>
    </div>
  );
};
