import React, { useEffect, useMemo, useState } from 'react';
import { Flame, Share2 } from 'lucide-react';
import { ShareCardModal } from './ShareCardModal';
import { addDaysStr, fmtDate, rangeDays, today, weekStart } from '@/lib/dates';
import type { ShareCardPayload } from '@/lib/shareCard';
import { useData } from '@/lib/store';
import { ui, useUi } from '@/lib/ui';

const CONFETTI = [
  { left: '6%', delay: '0ms', color: '#facc15', w: 6, h: 6 },
  { left: '14%', delay: '70ms', color: '#fb7185', w: 4, h: 9 },
  { left: '23%', delay: '30ms', color: '#4ade80', w: 6, h: 6 },
  { left: '33%', delay: '110ms', color: '#60a5fa', w: 5, h: 8 },
  { left: '45%', delay: '20ms', color: '#f472b6', w: 6, h: 6 },
  { left: '56%', delay: '85ms', color: '#facc15', w: 4, h: 9 },
  { left: '66%', delay: '50ms', color: '#38bdf8', w: 6, h: 6 },
  { left: '76%', delay: '130ms', color: '#4ade80', w: 5, h: 8 },
  { left: '86%', delay: '40ms', color: '#fb923c', w: 6, h: 6 },
  { left: '93%', delay: '95ms', color: '#a78bfa', w: 5, h: 8 },
];

function LaurelIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M7.5 18.5c-2.6-1.8-4-4.7-3.7-7.9.2-2.2 1.2-4.2 2.8-5.7.4-.4 1-.2 1.1.3.2 1.2.6 2.3 1.2 3.2.2.3.1.8-.2 1-.9.6-1.4 1.5-1.4 2.6 0 1.4.8 2.6 2 3.2.4.2.5.7.2 1.1-.5.7-1.2 1.5-2 2.2Zm9 0c2.6-1.8 4-4.7 3.7-7.9-.2-2.2-1.2-4.2-2.8-5.7-.4-.4-1-.2-1.1.3-.2 1.2-.6 2.3-1.2 3.2-.2.3-.1.8.2 1 .9.6 1.4 1.5 1.4 2.6 0 1.4-.8 2.6-2 3.2-.4.2-.5.7-.2 1.1.5.7 1.2 1.5 2 2.2Z" />
      <path d="M9.5 19.3h5a.75.75 0 0 1 0 1.5h-5a.75.75 0 0 1 0-1.5Z" />
    </svg>
  );
}

export function CelebrationCard() {
  const c = useUi((s) => s.celebration);
  const data = useData();
  const [stepIdx, setStepIdx] = useState(0);
  const [burst, setBurst] = useState(false);
  const [sharePayload, setSharePayload] = useState<ShareCardPayload | null>(null);

  const len = c ? Math.min(3, Math.max(1, c.doneCount)) : 0;
  const steps = c ? Array.from({ length: len }, (_, i) => c.doneCount - len + 1 + i) : [];

  useEffect(() => {
    if (!c) return;
    setStepIdx(0);
    setBurst(false);
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let i = 1; i < steps.length; i++) {
      timers.push(setTimeout(() => setStepIdx(i), i * 240));
    }
    timers.push(setTimeout(() => setBurst(true), Math.max(150, (steps.length - 1) * 240 + 120)));
    return () => timers.forEach(clearTimeout);
  }, [c?.title, c?.doneCount]);

  const { weekDays, streak } = useMemo(() => {
    const t = today();
    const ws = weekStart(t);
    const days = rangeDays(ws, addDaysStr(ws, 6));
    const doneDates = new Set<string>([t]);
    for (const task of data.tasks) {
      if (task.status === 'completed' && task.due_date) doneDates.add(task.due_date);
    }
    for (const occ of data.task_occurrences) {
      if (occ.status === 'completed' && occ.due_date) doneDates.add(occ.due_date);
    }
    for (const hl of data.habit_logs) {
      if (hl.done && hl.log_date) doneDates.add(hl.log_date);
    }
    let s = 0;
    let cursor = t;
    while (doneDates.has(cursor) && s < 365) {
      s++;
      cursor = addDaysStr(cursor, -1);
    }
    return {
      streak: s,
      weekDays: days.map((d) => ({
        date: d,
        label: fmtDate(d, 'EEE'),
        dayNum: Number(d.slice(8, 10)),
        done: d <= t && doneDates.has(d),
        isToday: d === t,
      })),
    };
  }, [data.tasks, data.task_occurrences, data.habit_logs, c?.doneCount]);

  if (!c) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-ink/30 backdrop-blur-[3px]"
      onClick={() => ui.closeCelebration()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="card-pop-shake relative w-full max-w-[340px] rounded-[28px] bg-surface border border-line p-4 shadow-float overflow-hidden space-y-4"
      >
        {/* Confetti bursts when counter lands */}
        {burst &&
          CONFETTI.map((p, idx) => (
            <span
              key={idx}
              className="confetti-piece absolute top-0 z-20 rounded-sm pointer-events-none"
              style={{
                left: p.left,
                width: p.w,
                height: p.h,
                backgroundColor: p.color,
                animationDelay: p.delay,
              }}
            />
          ))}

        {/* Soft inner frame with glowing badge + overlapping white card */}
        <div className="relative rounded-2xl bg-muted/70 pt-4 px-2 pb-2 overflow-hidden">
          <p className="text-xs font-medium text-sub text-center mb-10">Daily Progress</p>

          {/* Shining radial light behind the gold pentagon badge */}
          <div className="pointer-events-none absolute left-1/2 top-11 -translate-x-1/2 w-28 h-28 rounded-full bg-amber-300/45 blur-xl glow-pulse" />

          {/* Gold Pentagon Laurel Badge overlapping the card top */}
          <div className="relative z-10 -mb-7 flex justify-center">
            <div className="relative w-14 h-14 flex items-center justify-center drop-shadow-[0_6px_14px_rgba(245,158,11,0.35)]">
              <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
                <defs>
                  <linearGradient id="goldPentagon" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#fde047" />
                    <stop offset="100%" stopColor="#f59e0b" />
                  </linearGradient>
                </defs>
                <path
                  d="M32 4 L58 23 L48 54 L16 54 L6 23 Z"
                  fill="url(#goldPentagon)"
                  stroke="#fef08a"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              </svg>
              <div className="absolute inset-0 overflow-hidden rounded-xl pointer-events-none">
                <div className="badge-shine w-6 h-20 bg-white/45 blur-[2px] -mt-2" />
              </div>
              <LaurelIcon className="relative z-10 w-6 h-6 text-amber-900/80 mt-0.5" />
            </div>
          </div>

          {/* White Inner Card */}
          <div className="relative rounded-2xl bg-surface border border-line/60 pt-10 pb-4 px-3.5 text-center shadow-card space-y-4">
            <div className="space-y-1">
              <div className="flex items-center justify-center gap-1.5 text-lg font-bold tracking-tight text-ink">
                <div className="h-[26px] overflow-hidden inline-block">
                  <div
                    className="transition-transform duration-300 ease-out"
                    style={{ transform: `translateY(-${stepIdx * 26}px)` }}
                  >
                    {steps.map((n) => (
                      <div key={n} className="h-[26px] flex items-center justify-center tabular-nums">
                        {n}
                      </div>
                    ))}
                  </div>
                </div>
                <span>{c.doneCount === 1 ? 'Task Done!' : 'Tasks Done!'}</span>
              </div>
              <p className="text-xs text-sub truncate px-2">{c.title}</p>
              <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 text-[11px] font-semibold">
                <Flame className="w-3 h-3" /> {streak}-day streak
              </div>
            </div>

            {/* 7-Day Week Strip */}
            <div className="grid grid-cols-7 gap-1 pt-1">
              {weekDays.map((d) => (
                <div key={d.date} className="flex flex-col items-center gap-1.5">
                  <span className={`text-[10px] font-medium ${d.isToday ? 'text-ink font-semibold' : 'text-sub'}`}>
                    {d.label}
                  </span>
                  {d.done ? (
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center ${
                        d.isToday ? 'bg-amber-400/20 text-amber-600' : 'bg-muted text-sub/60'
                      }`}
                    >
                      <LaurelIcon className="w-4 h-4" />
                    </span>
                  ) : (
                    <span className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold text-ink tabular-nums">
                      {d.dayNum}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setSharePayload({
                kind: 'win',
                badge: 'Daily win',
                title: `${c.doneCount} ${c.doneCount === 1 ? 'Task' : 'Tasks'} Done!`,
                subtitle: c.title,
                stats: [
                  { label: 'Today', value: `${c.doneCount}` },
                  { label: 'Streak', value: `${streak}d` },
                  { label: 'This week', value: `${weekDays.filter((d) => d.done).length}/7` },
                ],
                textFallback: `Completed "${c.title}" — ${c.doneCount} ${c.doneCount === 1 ? 'task' : 'tasks'} done (${streak}-day streak on The Mile).`,
              })
            }
            className="h-11 px-4 rounded-full bg-muted text-ink text-xs font-semibold hover:bg-line/70 transition inline-flex items-center gap-1.5 shrink-0"
          >
            <Share2 className="w-3.5 h-3.5" /> Share
          </button>
          <button
            type="button"
            onClick={() => ui.closeCelebration()}
            className="flex-1 h-11 rounded-full bg-ink text-surface text-sm font-semibold hover:opacity-90 transition"
          >
            Claim
          </button>
        </div>
      </div>
      <ShareCardModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  );
}
