import React, { useState } from 'react';
import { Strategy } from '../types/market';
import { StrategyCard } from '../components/strategies/StrategyCard';
import { StrategyModal } from '../components/strategies/StrategyModal';
import { Compass, Plus, Sliders, CheckCircle2, ShieldAlert } from 'lucide-react';

interface StrategiesPageProps {
  strategies: Strategy[];
  onUpdateStrategy: (updated: Strategy) => void;
  onToggleActive: (id: string) => void;
}

export const StrategiesPage: React.FC<StrategiesPageProps> = ({
  strategies,
  onUpdateStrategy,
  onToggleActive
}) => {
  const [editingStrategy, setEditingStrategy] = useState<Strategy | null>(null);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-5 rounded-xl bg-[#111728] border border-[#1E293F] shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Compass className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-white">מנוע אסטרטגיות וסיגנלים (Strategy Engine)</h2>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
            המערכת מיישמת את תבנית ה-Strategy Pattern: כל אסטרטגיה מריצה סט אינדיקטורים, בוחנת תנאי כניסה/יציאה ומחשבת ציון ביטחון (Confidence Score 0-100%) יחד עם נימוקים טכניים וניהול סיכונים מבוסס ATR.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-slate-300 bg-[#0A0E18] px-3 py-1.5 rounded-lg border border-slate-700">
            {strategies.filter(s => s.isActive).length} מתוך {strategies.length} אסטרטגיות פעילות
          </span>
        </div>
      </div>

      {/* Strategies Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {strategies.map((strategy) => (
          <StrategyCard
            key={strategy.id}
            strategy={strategy}
            onToggleActive={onToggleActive}
            onEdit={(strat) => setEditingStrategy(strat)}
          />
        ))}
      </div>

      {/* Strategy Edit Modal */}
      <StrategyModal
        strategy={editingStrategy}
        isOpen={!!editingStrategy}
        onClose={() => setEditingStrategy(null)}
        onSave={onUpdateStrategy}
      />
    </div>
  );
};
