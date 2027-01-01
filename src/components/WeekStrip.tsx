import React from 'react';
import { addDaysStr, fmtDate, rangeDays, today, weekStart } from '@/lib/dates';

export function WeekStrip({
  selected,
  onSelect,
  dotDates,
}: {
  selected: string;
  onSelect: (date: string) => void;
  dotDates?: Set<string>;
}) {
  const t = today();
  const ws = weekStart(selected);
  const days = rangeDays(ws, addDaysStr(ws, 6));

  return (
    <div className="grid grid-cols-7 gap-1 p-1.5 rounded-2xl bg-muted/70 border border-line/60">
      {days.map((d) => {
        const active = d === selected;
        const isToday = d === t;
        const hasDot = dotDates?.has(d);
        return (
          <button
            key={d}
            type="button"
            onClick={() => onSelect(d)}
            className={`flex flex-col items-center justify-center py-2 px-1 rounded-xl transition ${
              active
                ? 'bg-surface text-ink shadow-card font-semibold'
                : isToday
                  ? 'text-ink font-medium hover:bg-surface/50'
                  : 'text-sub hover:bg-surface/40'
            }`}
          >
            <span className="text-[10px] leading-none uppercase tracking-wide">{fmtDate(d, 'EEE')}</span>
            <span className="text-[13px] leading-none mt-1">{Number(d.slice(8, 10))}</span>
            {hasDot && (
              <span className={`w-1 h-1 rounded-full mt-1 ${active ? 'bg-ink' : 'bg-sub/60'}`} />
            )}
          </button>
        );
      })}
    </div>
  );
}
