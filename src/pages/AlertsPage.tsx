import React, { useState } from 'react';
import { AlertChannel, AlertLog, AlertRule, Strategy, SymbolInfo } from '../types/market';
import { AlertRuleModal } from '../components/alerts/AlertRuleModal';
import { AlertsHistoryTable } from '../components/alerts/AlertsHistoryTable';
import { Bell, Plus, Trash2, Send, ToggleLeft, ToggleRight, MessageSquare, Mail, Smartphone, Globe, ShieldCheck } from 'lucide-react';

interface AlertsPageProps {
  alertRules: AlertRule[];
  alertLogs: AlertLog[];
  symbols: SymbolInfo[];
  strategies: Strategy[];
  onAddRule: (rule: AlertRule) => void;
  onToggleRule: (ruleId: string) => void;
  onDeleteRule: (ruleId: string) => void;
  onTriggerTestAlert: (channel: AlertChannel) => void;
}

export const AlertsPage: React.FC<AlertsPageProps> = ({
  alertRules,
  alertLogs,
  symbols,
  strategies,
  onAddRule,
  onToggleRule,
  onDeleteRule,
  onTriggerTestAlert
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <div className="space-y-6">
      {/* Top Banner & Actions */}
      <div className="p-5 rounded-xl bg-[#111728] border border-[#1E293F] shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Bell className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-white">מרכז התראות וחוקים אישיים (Alerts Engine)</h2>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed max-w-xl">
            הגדר כללי התראה אישיים לפי נכס, אסטרטגיה ורמת ביטחון מינימלית. המערכת תשלח התראה מיידית בערוצים שנבחרו כאשר נוצר סיגנל חדש.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onTriggerTestAlert('telegram')}
            className="px-3.5 py-2 rounded-lg bg-[#1A243B] hover:bg-sky-600 text-slate-200 hover:text-white text-xs font-bold transition-all border border-slate-700 hover:border-sky-400 flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5 text-sky-400" />
            <span>שלח בדיקת Telegram</span>
          </button>

          <button
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-all shadow-md shadow-emerald-500/20 flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>כלל התראה חדש</span>
          </button>
        </div>
      </div>

      {/* Rules Grid */}
      <div>
        <h3 className="text-sm font-bold text-white mb-3">כללי התראה פעילים ({alertRules.length})</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {alertRules.map((rule) => {
            const strat = strategies.find(s => s.id === rule.strategyId);
            return (
              <div
                key={rule.id}
                className={`p-4 rounded-xl border transition-all ${
                  rule.isActive
                    ? 'bg-[#111728] border-emerald-500/30 shadow-lg'
                    : 'bg-[#0E1320] border-slate-800 opacity-60'
                }`}
              >
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <span className="font-mono text-sm font-bold text-white">{rule.symbolTicker}</span>
                    <div className="text-xs text-emerald-400/90 font-medium">{strat?.nameHe || strat?.name || 'כללי'}</div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => onToggleRule(rule.id)}
                      className="text-slate-400 hover:text-white p-1"
                      title={rule.isActive ? 'השבת כלל' : 'הפעל כלל'}
                    >
                      {rule.isActive ? <ToggleRight className="w-6 h-6 text-emerald-400" /> : <ToggleLeft className="w-6 h-6" />}
                    </button>
                    <button
                      onClick={() => onDeleteRule(rule.id)}
                      className="text-slate-500 hover:text-rose-400 p-1"
                      title="מחק כלל"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-slate-300 font-mono bg-[#0A0E18] p-2.5 rounded-lg border border-[#1A2338]">
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-sans">סף ביטחון:</span>
                    <span className="font-bold text-emerald-400">{rule.minConfidence}%+</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-sans">השהייה (Cooldown):</span>
                    <span className="text-slate-200">{rule.cooldownMinutes} דקות</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 mt-3 pt-2 border-t border-slate-800">
                  <span className="text-[11px] text-slate-400 font-medium">ערוצים:</span>
                  <div className="flex items-center gap-1">
                    {rule.channels.map(ch => (
                      <span key={ch} className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-slate-300 border border-slate-700 capitalize">
                        {ch.replace('_', ' ')}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Alerts Log History Table */}
      <AlertsHistoryTable logs={alertLogs} />

      {/* New Rule Modal */}
      <AlertRuleModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSaveRule={onAddRule}
        symbols={symbols}
        strategies={strategies}
      />
    </div>
  );
};
