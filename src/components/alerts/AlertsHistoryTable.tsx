import React from 'react';
import { AlertLog } from '../../types/market';
import { Bell, Send, CheckCircle2, AlertCircle, Clock, MessageSquare, Mail, Smartphone, Globe } from 'lucide-react';

interface AlertsHistoryTableProps {
  logs: AlertLog[];
}

export const AlertsHistoryTable: React.FC<AlertsHistoryTableProps> = ({ logs }) => {
  const getChannelIcon = (channel: string) => {
    switch (channel) {
      case 'telegram': return <MessageSquare className="w-3.5 h-3.5 text-sky-400" />;
      case 'email': return <Mail className="w-3.5 h-3.5 text-amber-400" />;
      case 'push': return <Smartphone className="w-3.5 h-3.5 text-purple-400" />;
      default: return <Globe className="w-3.5 h-3.5 text-emerald-400" />;
    }
  };

  return (
    <div className="rounded-xl bg-[#111728] border border-[#1E293F] shadow-xl overflow-hidden">
      <div className="p-4 border-b border-[#1E293F] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-emerald-400" />
          <h3 className="font-bold text-white text-sm">היסטוריית התראות שנשלחו ({logs.length})</h3>
        </div>
        <span className="text-xs text-slate-400 font-mono">Real-time Dispatch Log</span>
      </div>

      <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
        <table className="w-full text-right border-collapse">
          <thead className="sticky top-0 bg-[#0C111E] border-b border-[#1E293F] text-[11px] font-bold text-slate-400 uppercase">
            <tr>
              <th className="py-2.5 px-3">זמן</th>
              <th className="py-2.5 px-3">נכס</th>
              <th className="py-2.5 px-3">סיגנל</th>
              <th className="py-2.5 px-3">ביטחון</th>
              <th className="py-2.5 px-3">ערוץ</th>
              <th className="py-2.5 px-3">סטטוס</th>
              <th className="py-2.5 px-3">תוכן הודעה</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1A2338] text-xs">
            {logs.map((log) => (
              <tr key={log.id} className="hover:bg-[#151D2F] transition-colors">
                <td className="py-2.5 px-3 font-mono text-slate-400 text-[11px]">{log.timestamp}</td>
                <td className="py-2.5 px-3 font-mono font-bold text-white">{log.symbolTicker}</td>
                <td className="py-2.5 px-3">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                    log.signalType === 'BUY'
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : log.signalType === 'SELL'
                      ? 'bg-rose-500/20 text-rose-400'
                      : 'bg-amber-500/20 text-amber-400'
                  }`}>
                    {log.signalType}
                  </span>
                </td>
                <td className="py-2.5 px-3 font-mono font-bold text-slate-200">{log.confidenceScore}%</td>
                <td className="py-2.5 px-3">
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-300 capitalize">
                    {getChannelIcon(log.channel)}
                    <span>{log.channel.replace('_', ' ')}</span>
                  </span>
                </td>
                <td className="py-2.5 px-3">
                  <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    log.status === 'delivered' || log.status === 'sent'
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                  }`}>
                    <CheckCircle2 className="w-3 h-3" />
                    {log.status === 'delivered' ? 'נמסר' : 'נשלח'}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-slate-300 text-[11px] truncate max-w-xs">{log.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
