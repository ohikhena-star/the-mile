import React, { useEffect, useMemo, useState } from 'react';
import { fmtTime, timeToMinutes, today } from '@/lib/dates';
import { agenda, isOpen } from '@/lib/items';
import { useData } from '@/lib/store';
import { ui } from '@/lib/ui';

function formatRemaining(mins: number) {
  if (mins <= 0) return 'Ending now';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h} hour${h > 1 ? 's' : ''} ${m} minute${m > 1 ? 's' : ''} remaining`;
  if (h > 0) return `${h} hour${h > 1 ? 's' : ''} remaining`;
  return `${m} minute${m > 1 ? 's' : ''} remaining`;
}

/**
 * Timeblok-inspired live current block & "Up Next..." card.
 * Uses today's timed tasks & recurring blocks (including 9-5).
 */
export function CurrentBlockCard() {
  const data = useData();
  const t = today();
  const [nowMins, setNowMins] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  useEffect(() => {
    const id = setInterval(() => {
      const d = new Date();
      setNowMins(d.getHours() * 60 + d.getMinutes());
    }, 30000);
    return () => clearInterval(id);
  }, []);

  const timed = useMemo(() => {
    return agenda(data, t, t, { includeBlocks: true })
      .filter((i) => !!i.startTime && isOpen(i.status))
      .map((i) => {
        const start = timeToMinutes(i.startTime)!;
        const end = timeToMinutes(i.endTime) ?? start + 60;
        return { item: i, start, end };
      })
      .sort((a, b) => a.start - b.start);
  }, [data, t]);

  const current = timed.find((b) => nowMins >= b.start && nowMins < b.end) ?? null;
  const upNext = timed.find((b) => b.start > nowMins && b !== current) ?? null;

  if (!current && !upNext) return null;

  const pct = current
    ? Math.max(0, Math.min(100, Math.round(((nowMins - current.start) / Math.max(1, current.end - current.start)) * 100)))
    : 0;
  const remaining = current ? current.end - nowMins : 0;

  return (
    <div className="card p-4 sm:p-5 space-y-3.5">
      {current ? (
        <div
          onClick={() => ui.openItem(current.item.key)}
          className="cursor-pointer space-y-2.5"
        >
          <div>
            <p className="text-xs text-sub font-medium">Your current block</p>
            <h3 className="text-lg font-semibold text-ink tracking-tight mt-0.5">{current.item.title}</h3>
            <p className="text-xs text-sub mt-0.5">
              {fmtTime(current.item.startTime)} – {current.item.endTime ? fmtTime(current.item.endTime) : fmtTime(`${String(Math.floor(current.end / 60)).padStart(2, '0')}:${String(current.end % 60).padStart(2, '0')}`)}
            </p>
          </div>

          {/* Dotted Timeblok progress bar */}
          <div className="relative h-3.5 w-full rounded-full bg-muted overflow-hidden flex items-center px-2 justify-between">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-ink transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
            {Array.from({ length: 12 }).map((_, idx) => (
              <span key={idx} className="relative z-10 w-1 h-1 rounded-full bg-sub/25" />
            ))}
          </div>

          <p className="text-xs text-sub">{formatRemaining(remaining)}</p>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs text-sub font-medium">Your current block</p>
            <p className="text-sm font-medium text-ink mt-0.5">Free time right now</p>
          </div>
          <button type="button" onClick={() => ui.openQuickAdd({ date: t })} className="btn-secondary text-xs">
            + Time block
          </button>
        </div>
      )}

      {upNext && (
        <div
          onClick={() => ui.openItem(upNext.item.key)}
          className="p-3.5 rounded-2xl bg-canvas border border-line/70 cursor-pointer hover:border-ink/30 transition"
        >
          <p className="text-xs text-sub font-medium">Up Next...</p>
          <p className="text-sm font-semibold text-ink mt-0.5">{upNext.item.title}</p>
          <p className="text-xs text-sub mt-0.5">
            {fmtTime(upNext.item.startTime)}
            {upNext.item.endTime ? ` – ${fmtTime(upNext.item.endTime)}` : ''}
          </p>
        </div>
      )}
    </div>
  );
}
