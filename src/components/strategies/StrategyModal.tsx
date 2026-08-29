import React, { useState } from 'react';
import { Strategy } from '../../types/market';
import { X, Save, RotateCcw } from 'lucide-react';

interface StrategyModalProps {
  strategy: Strategy | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updatedStrategy: Strategy) => void;
}

export const StrategyModal: React.FC<StrategyModalProps> = ({
  strategy,
  isOpen,
  onClose,
  onSave
}) => {
  if (!isOpen || !strategy) return null;

  const [formData, setFormData] = useState<Strategy>({ ...strategy });

  const handleParamChange = (key: string, value: any) => {
    setFormData({
      ...formData,
      parameters: {
        ...formData.parameters,
        [key]: value
      }
    });
  };

  const handleSave = () => {
    onSave(formData);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="bg-[#111728] border border-[#1E293F] rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-4 border-b border-[#1E293F] bg-[#0D121F]">
          <div>
            <h3 className="font-bold text-white text-base">עריכת אסטרטגיה: {formData.nameHe || formData.name}</h3>
            <p className="text-xs text-slate-400">התאמת פרמטרים וספי ביטחון</p>
          </div>
          <button onClick={onClose} className="p-1 rounded text-slate-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Min Confidence Slider */}
          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1">
              <span>סף ביטחון מינימלי להפקת סיגנל (%)</span>
              <span className="font-mono text-emerald-400 font-bold">{formData.minConfidence}%</span>
            </div>
            <input
              type="range"
              min="50"
              max="90"
              step="5"
              value={formData.minConfidence}
              onChange={(e) => setFormData({ ...formData, minConfidence: Number(e.target.value) })}
              className="w-full accent-emerald-500 bg-slate-800"
            />
          </div>

          {/* RSI Parameters if applicable */}
          {formData.parameters.rsiPeriod !== undefined && (
            <div className="grid grid-cols-3 gap-3 p-3 rounded-lg bg-[#0A0E18] border border-[#1A2338]">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">RSI תקופה</label>
                <input
                  type="number"
                  value={formData.parameters.rsiPeriod}
                  onChange={(e) => handleParamChange('rsiPeriod', Number(e.target.value))}
                  className="w-full bg-[#111728] border border-slate-700 rounded px-2 py-1 text-xs text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-emerald-400 mb-1">סף מכירת יתר</label>
                <input
                  type="number"
                  value={formData.parameters.rsiOversold}
                  onChange={(e) => handleParamChange('rsiOversold', Number(e.target.value))}
                  className="w-full bg-[#111728] border border-slate-700 rounded px-2 py-1 text-xs text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-rose-400 mb-1">סף קניית יתר</label>
                <input
                  type="number"
                  value={formData.parameters.rsiOverbought}
                  onChange={(e) => handleParamChange('rsiOverbought', Number(e.target.value))}
                  className="w-full bg-[#111728] border border-slate-700 rounded px-2 py-1 text-xs text-white font-mono"
                />
              </div>
            </div>
          )}

          {/* EMA Parameters if applicable */}
          {formData.parameters.emaFast !== undefined && (
            <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-[#0A0E18] border border-[#1A2338]">
              <div>
                <label className="block text-[11px] text-amber-400 mb-1">EMA מהיר (תקופות)</label>
                <input
                  type="number"
                  value={formData.parameters.emaFast}
                  onChange={(e) => handleParamChange('emaFast', Number(e.target.value))}
                  className="w-full bg-[#111728] border border-slate-700 rounded px-2 py-1 text-xs text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-cyan-400 mb-1">EMA איטי (תקופות)</label>
                <input
                  type="number"
                  value={formData.parameters.emaSlow}
                  onChange={(e) => handleParamChange('emaSlow', Number(e.target.value))}
                  className="w-full bg-[#111728] border border-slate-700 rounded px-2 py-1 text-xs text-white font-mono"
                />
              </div>
            </div>
          )}

          {/* ATR Multiplier */}
          {formData.parameters.atrMultiplier !== undefined && (
            <div className="p-3 rounded-lg bg-[#0A0E18] border border-[#1A2338]">
              <label className="block text-[11px] text-purple-400 mb-1">מכפיל ATR לקביעת Stop Loss דינמי</label>
              <input
                type="number"
                step="0.1"
                min="0.5"
                max="5.0"
                value={formData.parameters.atrMultiplier}
                onChange={(e) => handleParamChange('atrMultiplier', Number(e.target.value))}
                className="w-full bg-[#111728] border border-slate-700 rounded px-2 py-1 text-xs text-white font-mono"
              />
            </div>
          )}

          {/* Multi-Timeframe toggle */}
          <div className="flex items-center justify-between p-3 rounded-lg bg-[#0A0E18] border border-[#1A2338]">
            <div>
              <div className="text-xs font-bold text-slate-200">אישור בטווח זמן גבוה (Multi-Timeframe)</div>
              <div className="text-[11px] text-slate-400">דרישה שהסיגנל יתאשר גם במסגרת זמן עליונה</div>
            </div>
            <input
              type="checkbox"
              checked={formData.parameters.requireMultiTimeframe || false}
              onChange={(e) => handleParamChange('requireMultiTimeframe', e.target.checked)}
              className="w-4 h-4 accent-emerald-500 rounded"
            />
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-end gap-2 p-4 border-t border-[#1E293F] bg-[#0D121F]">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#1A243B] hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
          >
            ביטול
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-all shadow-md shadow-emerald-500/20 flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            <span>שמור שינויים</span>
          </button>
        </div>
      </div>
    </div>
  );
};
