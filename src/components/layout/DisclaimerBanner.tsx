import React, { useState } from 'react';
import { AlertTriangle, Info, X } from 'lucide-react';

export const DisclaimerBanner: React.FC = () => {
  const [isDismissed, setIsDismissed] = useState(false);

  if (isDismissed) return null;

  return (
    <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2 text-xs text-amber-300 flex items-center justify-between transition-all">
      <div className="flex items-center gap-2 max-w-7xl mx-auto w-full">
        <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
        <span>
          <strong>הבהרה משפטית וניהול סיכונים:</strong> פלטפורמה זו מהווה כלי תומך החלטה (Decision Support) המבוסס על ניתוח טכני וסטטיסטי אוטומטי. הסיגנלים והאינדיקטורים אינם מהווים ייעוץ פיננסי, המלצה לביצוע עסקאות או הבטחת תשואה. ההחלטה הסופית והאחריות נשארות תמיד בידי המשתמש.
        </span>
      </div>
      <button
        onClick={() => setIsDismissed(true)}
        className="text-amber-400/70 hover:text-amber-300 ml-2 p-1 rounded transition-colors"
        title="סגור הבהרה"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
