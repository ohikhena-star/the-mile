import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Clock, Moon, Sun, Sunrise } from 'lucide-react';
import { AgendaRow } from './AgendaRow';
import type { AgendaItem } from '@/lib/types';

type PeriodKey = 'morning' | 'afternoon' | 'evening' | 'anytime';

const PERIODS: { key: PeriodKey; label: string; icon: React.ReactNode }[] = [
  { key: 'morning', label: 'Morning', icon: <Sunrise className="w-3.5 h-3.5 text-amber-500" /> },
  { key: 'afternoon', label: 'Afternoon', icon: <Sun className="w-3.5 h-3.5 text-orange-500" /> },
  { key: 'evening', label: 'Evening', icon: <Moon className="w-3.5 h-3.5 text-indigo-400" /> },
  { key: 'anytime', label: 'Anytime', icon: <Clock className="w-3.5 h-3.5 text-sub" /> },
];

function classifyPeriod(startTime: string | null): PeriodKey {
  if (!startTime) return 'anytime';
  const hh = Number(startTime.slice(0, 2));
  if (!Number.isFinite(hh)) return 'anytime';
  if (hh < 12) return 'morning';
  if (hh < 17) return 'afternoon';
  return 'evening';
}

export function TimeGroupedAgenda({
  items,
  showDate,
}: {
  items: AgendaItem[];
  showDate?: boolean;
}) {
  const [collapsed, setCollapsed] = useState<Record<PeriodKey, boolean>>({
    morning: false,
    afternoon: false,
    evening: false,
    anytime: false,
  });

  const groups: Record<PeriodKey, AgendaItem[]> = {
    morning: [],
    afternoon: [],
    evening: [],
    anytime: [],
  };
  for (const item of items) {
    groups[classifyPeriod(item.startTime)].push(item);
  }

  return (
    <div className="space-y-3">
      {PERIODS.map(({ key, label, icon }) => {
        const list = groups[key];
        if (list.length === 0) return null;
        const isCollapsed = collapsed[key];
        return (
          <div key={key} className="space-y-1.5">
            <button
              type="button"
              onClick={() => setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }))}
              className="w-full flex items-center justify-between px-1 py-1 rounded-lg text-left hover:bg-muted/60 transition"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                {isCollapsed ? <ChevronRight className="w-3.5 h-3.5 text-sub" /> : <ChevronDown className="w-3.5 h-3.5 text-sub" />}
                {icon}
                <span>{label}</span>
              </span>
              <span className="text-[11px] font-medium text-sub tabular-nums px-1.5 py-0.5 rounded-full bg-muted">
                {list.length}
              </span>
            </button>
            {!isCollapsed && (
              <div className="space-y-2">
                {list.map((item) => (
                  <AgendaRow key={item.key} item={item} showDate={showDate} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
