import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Flame, Share2, X } from 'lucide-react';
import { ShareCardModal } from './ShareCardModal';
import { addDaysStr, fmtDate, rangeDays, today, weekStart } from '@/lib/dates';
import type { ShareCardPayload } from '@/lib/shareCard';
import { toast, useData } from '@/lib/store';
import { ui, useUi } from '@/lib/ui';

const CONFETTI = [
  { left: '8%', delay: '0ms', color: '#facc15', w: 6, h: 6 },
  { left: '16%', delay: '70ms', color: '#fb7185', w: 4, h: 9 },
  { left: '25%', delay: '30ms', color: '#4ade80', w: 6, h: 6 },
  { left: '35%', delay: '110ms', color: '#60a5fa', w: 5, h: 8 },
  { left: '47%', delay: '20ms', color: '#f472b6', w: 6, h: 6 },
  { left: '58%', delay: '85ms', color: '#facc15', w: 4, h: 9 },
  { left: '68%', delay: '50ms', color: '#38bdf8', w: 6, h: 6 },
  { left: '78%', delay: '130ms', color: '#4ade80', w: 5, h: 8 },
  { left: '88%', delay: '40ms', color: '#fb923c', w: 6, h: 6 },
];

export function CelebrationCard() {
  const c = useUi((s) => s.celebration);
  const data = useData();
  const [stepIdx, setStepIdx] = useState(0);
  const [burst, setBurst] = useState(false);
  const [copied, setCopied] = useState(false);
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
    timers.push(setTimeout(() => setBurst(true), Math.max(150, (steps.length - 1) * 240 + 140)));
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
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-ink/40 backdrop-blur-[4px] overflow-y-auto"
      onClick={() => ui.closeCelebration()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="stamp-entrance relative w-full max-w-[352px] pt-6 my-auto"
      >
        {/* Top Overlapping Circular Seal (#1, #2, #3 rolling counter) */}
        <div className="relative z-20 -mb-7 flex justify-center">
          <div className="w-14 h-14 rounded-full bg-ink text-surface border-4 border-surface shadow-float flex flex-col items-center justify-center">
            <span className="text-[8px] uppercase tracking-widest opacity-70 leading-none">Done</span>
            <div className="h-[20px] overflow-hidden mt-0.5">
              <div
                className="transition-transform duration-300 ease-out"
                style={{ transform: `translateY(-${stepIdx * 20}px)` }}
              >
                {steps.map((n) => (
                  <div key={n} className="h-[20px] flex items-center justify-center text-sm font-bold tabular-nums">
                    #{n}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Collectible Notched Card Body */}
        <div className="relative rounded-[28px] bg-surface border border-line shadow-float overflow-hidden px-4 pt-10 pb-4 space-y-4">
          <button
            type="button"
            onClick={() => ui.closeCelebration()}
            className="absolute top-3 right-3 z-30 p-1.5 rounded-full text-sub hover:text-ink hover:bg-muted transition"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
          {/* Side Ticket Notches */}
          <span className="pointer-events-none absolute -left-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-canvas/90 border border-line" />
          <span className="pointer-events-none absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-canvas/90 border border-line" />

          {/* Subtle Inner Geometric Orbit Lines */}
          <svg
            viewBox="0 0 320 320"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.06] text-ink"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="160" cy="140" r="120" stroke="currentColor" strokeWidth="1" />
            <circle cx="160" cy="140" r="84" stroke="currentColor" strokeWidth="1" strokeDasharray="4 4" />
            <path d="M160 10 V270 M20 140 H300" stroke="currentColor" strokeWidth="1" />
          </svg>

          {/* Confetti bursts */}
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

          {/* Curved Label & Title */}
          <div className="relative z-10 text-center space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-sub">
              The Mile · Milestone
            </p>
            <h2 className="text-lg font-bold tracking-tight text-ink">
              {c.doneCount} {c.doneCount === 1 ? 'Task Done!' : 'Tasks Done!'}
            </h2>
          </div>

          {/* Centerpiece 3D-Spinning Mile Medallion */}
          <div className="relative z-10 flex justify-center py-1">
            <div className="emblem-spin-settle relative w-24 h-24 rounded-3xl bg-gradient-to-br from-ink via-ink to-ink/80 text-surface shadow-float flex items-center justify-center overflow-hidden">
              <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="badge-shine w-7 h-32 bg-white/30 blur-[2px] -mt-4" />
              </div>
              <svg viewBox="0 0 36 36" className="relative z-10 w-12 h-12" fill="none" aria-hidden="true">
                <path
                  d="M5 25 C8 12, 13 12, 16 21 C18.5 27, 21.5 11, 26 11 C29 11, 30.5 17, 31 24"
                  stroke="currentColor"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="26" cy="6.5" r="2.3" fill="currentColor" />
              </svg>
            </div>
          </div>

          {/* Task Name + Streak Badge */}
          <div className="relative z-10 text-center space-y-1.5">
            <p className="text-xs font-medium text-ink truncate px-3">{c.title}</p>
            <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 text-[11px] font-semibold">
              <Flame className="w-3 h-3" /> {streak}-day streak · {fmtDate(today(), 'd MMM yyyy')}
            </div>
          </div>

          {/* 7-Day Week Strip */}
          <div className="relative z-10 grid grid-cols-7 gap-1 pt-2 border-t border-dashed border-line/80">
            {weekDays.map((d) => (
              <div key={d.date} className="flex flex-col items-center gap-1">
                <span className={`text-[10px] font-medium ${d.isToday ? 'text-ink font-semibold' : 'text-sub'}`}>
                  {d.label}
                </span>
                {d.done ? (
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center ${
                      d.isToday ? 'bg-amber-400/20 text-amber-600' : 'bg-muted text-sub/70'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5" />
                  </span>
                ) : (
                  <span className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold text-ink tabular-nums">
                    {d.dayNum}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Actions */}
          <div className="relative z-10 flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                setSharePayload({
                  kind: 'win',
                  badge: 'Milestone',
                  title: `${c.doneCount} ${c.doneCount === 1 ? 'Task' : 'Tasks'} Done!`,
                  subtitle: c.title,
                  stats: [
                    { label: 'Today', value: `${c.doneCount}` },
                    { label: 'Streak', value: `${streak}d` },
                    { label: 'This week', value: `${weekDays.filter((d) => d.done).length}/7` },
                  ],
                  weekDays,
                  textFallback: `Completed "${c.title}" — ${c.doneCount} ${c.doneCount === 1 ? 'task' : 'tasks'} done (${streak}-day streak on The Mile).`,
                })
              }
              className="flex-1 h-10 rounded-full bg-ink text-surface text-xs font-semibold hover:opacity-90 transition inline-flex items-center justify-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5" /> Share
            </button>
            <button
              type="button"
              onClick={async () => {
                const url = typeof window !== 'undefined' ? window.location.origin : 'https://the-mile-bice.vercel.app';
                await navigator.clipboard?.writeText(url).catch(() => undefined);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
                toast('Link copied', { tone: 'success' });
              }}
              className="flex-1 h-10 rounded-full bg-muted text-ink text-xs font-semibold hover:bg-line/70 transition inline-flex items-center justify-center gap-1.5"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied!' : 'Copy link'}
            </button>
          </div>
        </div>
      </div>
      <ShareCardModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  );
}
