import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@iconify/react';
import { MONTHS, addDaysStr, daysInMonthOf, fmtDate, fmtTime, today, weekdayOf } from '@/lib/dates';

function formatIphoneDate(s?: string | null) {
  if (!s) return '';
  const t = today();
  if (s === t) return `Today · ${fmtDate(s, 'd MMM')}`;
  if (s === addDaysStr(t, 1)) return `Tomorrow · ${fmtDate(s, 'd MMM')}`;
  return fmtDate(s, 'EEE, d MMM yyyy');
}

export function DateField({
  value,
  onChange,
  placeholder = 'Select date',
  className = '',
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const initial = value || today();
  const [ym, setYm] = useState({ y: Number(initial.slice(0, 4)), m: Number(initial.slice(5, 7)) });

  useEffect(() => {
    if (!open) return;
    const base = value || today();
    setYm({ y: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) });
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      const w = 280;
      const spaceBelow = window.innerHeight - rect.bottom;
      setPos({
        top: spaceBelow < 330 && rect.top > 340 ? rect.top - 330 : rect.bottom + 6,
        left: Math.max(12, Math.min(rect.left, window.innerWidth - w - 12)),
      });
    }
    const onDown = (e: MouseEvent) => {
      if (btnRef.current?.contains(e.target as Node) || popRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, value]);

  const dim = daysInMonthOf(ym.y, ym.m);
  const firstStr = `${ym.y}-${String(ym.m).padStart(2, '0')}-01`;
  const pad = (weekdayOf(firstStr) + 6) % 7;

  function stepMonth(dir: -1 | 1) {
    const d = new Date(ym.y, ym.m - 1 + dir, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() + 1 });
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full h-9 flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas/60 px-3 text-[13px] text-left hover:border-ink/40 focus:border-ink focus:bg-surface focus:outline-none transition ${className}`}
      >
        <span className={`truncate ${value ? 'text-ink' : 'text-faint'}`}>
          {value ? formatIphoneDate(value) : placeholder}
        </span>
        <Icon icon="solar:calendar-linear" className="w-4 h-4 text-sub shrink-0" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popRef}
            style={{ top: pos.top, left: pos.left, width: 280 }}
            className="fixed z-[100] rounded-2xl bg-surface border border-line shadow-float p-3 space-y-2.5"
          >
            {/* Quick iOS pills */}
            <div className="flex items-center gap-1.5">
              {[
                { label: 'Today', val: today() },
                { label: 'Tomorrow', val: addDaysStr(today(), 1) },
                { label: 'Clear', val: '' },
              ].map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => {
                    onChange(q.val);
                    setOpen(false);
                  }}
                  className="px-2.5 py-1 rounded-full bg-muted text-[11px] font-medium text-ink hover:bg-line/80 transition"
                >
                  {q.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between">
              <button type="button" onClick={() => stepMonth(-1)} className="p-1 rounded-full hover:bg-muted">
                <Icon icon="solar:alt-arrow-left-linear" className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold">{MONTHS[ym.m - 1]} {ym.y}</span>
              <button type="button" onClick={() => stepMonth(1)} className="p-1 rounded-full hover:bg-muted">
                <Icon icon="solar:alt-arrow-right-linear" className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-sub">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <div key={i}>{d}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-1 text-center">
              {Array.from({ length: pad }).map((_, i) => <div key={`p${i}`} />)}
              {Array.from({ length: dim }).map((_, i) => {
                const ds = `${ym.y}-${String(ym.m).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
                const active = ds === value;
                const isToday = ds === today();
                return (
                  <button
                    key={ds}
                    type="button"
                    onClick={() => {
                      onChange(ds);
                      setOpen(false);
                    }}
                    className={`h-8 rounded-lg text-xs font-medium transition ${
                      active ? 'bg-ink text-surface font-semibold' : isToday ? 'bg-muted text-ink font-semibold' : 'text-ink hover:bg-muted/70'
                    }`}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/** iPhone-style 12-hour Hour / Minute / AM-PM time picker */
export function TimeField({
  value,
  onChange,
  placeholder = 'Set time',
  className = '',
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const parse = (v: string) => {
    if (!v) return { h12: 9, min: 0, ampm: 'AM' as 'AM' | 'PM' };
    const [h, m] = v.split(':').map(Number);
    return {
      h12: h % 12 === 0 ? 12 : h % 12,
      min: m || 0,
      ampm: (h >= 12 ? 'PM' : 'AM') as 'AM' | 'PM',
    };
  };

  const [parts, setParts] = useState(() => parse(value));

  useEffect(() => {
    if (!open) return;
    setParts(parse(value));
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      const w = 240;
      const spaceBelow = window.innerHeight - rect.bottom;
      setPos({
        top: spaceBelow < 260 && rect.top > 270 ? rect.top - 260 : rect.bottom + 6,
        left: Math.max(12, Math.min(rect.left, window.innerWidth - w - 12)),
      });
    }
    const onDown = (e: MouseEvent) => {
      if (btnRef.current?.contains(e.target as Node) || popRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, value]);

  function commitParts(next: { h12: number; min: number; ampm: 'AM' | 'PM' }) {
    setParts(next);
    let h24 = next.h12 % 12;
    if (next.ampm === 'PM') h24 += 12;
    onChange(`${String(h24).padStart(2, '0')}:${String(next.min).padStart(2, '0')}`);
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full h-9 flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas/60 px-3 text-[13px] text-left hover:border-ink/40 focus:border-ink focus:bg-surface focus:outline-none transition ${className}`}
      >
        <span className={`truncate ${value ? 'text-ink' : 'text-faint'}`}>
          {value ? fmtTime(value) : placeholder}
        </span>
        <Icon icon="solar:clock-circle-linear" className="w-4 h-4 text-sub shrink-0" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popRef}
            style={{ top: pos.top, left: pos.left, width: 240 }}
            className="fixed z-[100] rounded-2xl bg-surface border border-line shadow-float p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">
                {parts.h12}:{String(parts.min).padStart(2, '0')} {parts.ampm}
              </span>
              <div className="flex gap-1.5">
                {value && (
                  <button type="button" onClick={() => { onChange(''); setOpen(false); }} className="text-[11px] text-sub hover:text-ink">
                    Clear
                  </button>
                )}
                <button type="button" onClick={() => setOpen(false)} className="text-[11px] font-semibold text-ink">
                  Done
                </button>
              </div>
            </div>

            {/* 3-column iOS wheel columns */}
            <div className="grid grid-cols-3 gap-1.5 h-40">
              <div className="overflow-y-auto no-scrollbar space-y-1 pr-0.5">
                {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => commitParts({ ...parts, h12: h })}
                    className={`w-full py-1.5 rounded-lg text-xs font-medium transition ${
                      parts.h12 === h ? 'bg-ink text-surface' : 'text-sub hover:bg-muted'
                    }`}
                  >
                    {h}
                  </button>
                ))}
              </div>
              <div className="overflow-y-auto no-scrollbar space-y-1 pr-0.5">
                {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => commitParts({ ...parts, min: m })}
                    className={`w-full py-1.5 rounded-lg text-xs font-medium transition ${
                      parts.min === m ? 'bg-ink text-surface' : 'text-sub hover:bg-muted'
                    }`}
                  >
                    {String(m).padStart(2, '0')}
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-1 justify-center">
                {(['AM', 'PM'] as const).map((ap) => (
                  <button
                    key={ap}
                    type="button"
                    onClick={() => commitParts({ ...parts, ampm: ap })}
                    className={`w-full py-2 rounded-lg text-xs font-semibold transition ${
                      parts.ampm === ap ? 'bg-ink text-surface' : 'text-sub hover:bg-muted'
                    }`}
                  >
                    {ap}
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
