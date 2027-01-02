import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { Check, Flag, X } from 'lucide-react';
import { DesktopUtilities } from './Layout';
import { catMeta } from '@/lib/constants';
import { useToasts } from '@/lib/store';

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  wide,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  wide?: boolean;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-ink/30 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'} bg-surface border border-line rounded-t-3xl sm:rounded-3xl shadow-float max-h-[85dvh] sm:max-h-[90dvh] flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
        onFocusCapture={(e) => {
          const el = e.target as HTMLElement;
          if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) {
            setTimeout(() => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 150);
          }
        }}
      >
        {(title || subtitle) && (
          <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-line/60">
            <div className="min-w-0">
              {title && <h2 className="text-base font-semibold text-ink truncate">{title}</h2>}
              {subtitle && <p className="text-xs text-sub mt-0.5">{subtitle}</p>}
            </div>
            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-muted text-sub hover:text-ink transition shrink-0" aria-label="Close">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        <div className="overflow-y-auto px-4 sm:px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex-1">{children}</div>
      </div>
    </div>
  );
}

export function ProgressBar({ value, color, className = '' }: { value: number; color?: string; className?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={`h-2 w-full rounded-full bg-muted overflow-hidden ${className}`}>
      <div
        className="h-full rounded-full transition-all duration-300"
        style={{ width: `${pct}%`, backgroundColor: color ?? 'rgb(var(--ink))' }}
      />
    </div>
  );
}

export function CategoryPill({ category, small }: { category?: string | null; small?: boolean }) {
  const c = catMeta(category);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium shrink-0 ${small ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs'}`}
      style={{ backgroundColor: c.bg, color: c.color }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: c.color }} />
      {c.label}
    </span>
  );
}

export function PriorityFlag({ priority, showLabel = false }: { priority?: string | null; showLabel?: boolean }) {
  const p = (priority ?? 'medium').toLowerCase();
  const cfg =
    p === 'high'
      ? { label: 'High', cls: 'text-rose-500 bg-rose-500/12', fill: 'currentColor' }
      : p === 'low'
        ? { label: 'Low', cls: 'text-sky-500 bg-sky-500/12', fill: 'none' }
        : { label: 'Medium', cls: 'text-amber-500 bg-amber-500/12', fill: 'currentColor' };

  if (!showLabel) {
    return (
      <span className={`inline-flex items-center justify-center p-0.5 ${cfg.cls.split(' ')[0]}`} title={`${cfg.label} priority`}>
        <Flag className="w-3.5 h-3.5" fill={cfg.fill} />
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium shrink-0 ${cfg.cls}`} title={`${cfg.label} priority`}>
      <Flag className="w-3 h-3" fill={cfg.fill} />
      {cfg.label}
    </span>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'dark' | 'success' | 'warn' | 'danger';
}) {
  const cls = {
    neutral: 'bg-muted text-sub',
    dark: 'bg-ink text-surface',
    success: 'bg-emerald-50 text-emerald-700 border border-emerald-200/70',
    warn: 'bg-amber-50 text-amber-800 border border-amber-200/70',
    danger: 'bg-rose-50 text-rose-700 border border-rose-200/70',
  }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${cls}`}>{children}</span>;
}

export function CheckCircle({
  checked,
  category,
  onClick,
  size = 'md',
}: {
  checked: boolean;
  category?: string | null;
  onClick: (e: React.MouseEvent) => void;
  size?: 'sm' | 'md';
}) {
  const c = catMeta(category);
  const dim = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={checked ? 'Mark incomplete' : 'Mark complete'}
      className={`${dim} rounded-full flex items-center justify-center shrink-0 transition border-2`}
      style={{
        borderColor: checked ? c.color : c.color + '88',
        backgroundColor: checked ? c.color : 'transparent',
      }}
    >
      {checked && <Check className="w-3 h-3 text-white stroke-[3]" />}
    </button>
  );
}

export function Tabs<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number }[];
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  function syncArrows() {
    const el = scrollerRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }

  useEffect(() => {
    syncArrows();
    window.addEventListener('resize', syncArrows);
    return () => window.removeEventListener('resize', syncArrows);
  }, [options.length]);

  function nudge(dir: -1 | 1) {
    scrollerRef.current?.scrollBy({ left: dir * 140, behavior: 'smooth' });
  }

  return (
    <div className="inline-flex items-center max-w-full rounded-full bg-muted/90 border border-line/60 p-1">
      {canLeft && (
        <button
          type="button"
          onClick={() => nudge(-1)}
          aria-label="Scroll tabs left"
          className="w-6 h-6 rounded-full bg-surface text-ink shadow-sm flex items-center justify-center shrink-0 mr-0.5 hover:bg-canvas transition"
        >
          <Icon icon="solar:alt-arrow-left-linear" className="w-3.5 h-3.5" />
        </button>
      )}
      <div
        ref={scrollerRef}
        onScroll={syncArrows}
        className="flex items-center gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar whitespace-nowrap min-w-0 flex-1"
      >
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              onClick={() => onChange(o.value)}
              className={`px-2.5 sm:px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-medium transition flex items-center gap-1 sm:gap-1.5 shrink-0 ${
                active ? 'bg-ink text-surface shadow-sm' : 'text-sub hover:text-ink'
              }`}
            >
              <span>{o.label}</span>
              {o.count !== undefined && (
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${active ? 'bg-surface/20 text-surface' : 'bg-surface text-sub'}`}>
                  {o.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {canRight && (
        <button
          type="button"
          onClick={() => nudge(1)}
          aria-label="Scroll tabs right"
          className="w-6 h-6 rounded-full bg-surface text-ink shadow-sm flex items-center justify-center shrink-0 ml-0.5 hover:bg-canvas transition"
        >
          <Icon icon="solar:alt-arrow-right-linear" className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

function EmptyIllustration({ kind }: { kind: string }) {
  const stroke = 'currentColor';
  if (kind === 'books') {
    return (
      <svg viewBox="0 0 120 100" className="w-24 h-20 text-sub/70 mb-1" fill="none" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M26 28 L60 18 L94 28 L94 74 L60 84 L26 74 Z" className="fill-surface" />
        <path d="M60 18 L60 84" />
        <path d="M34 38 L52 33 M34 48 L52 43 M34 58 L52 53" />
        <path d="M68 33 L86 38 M68 43 L86 48 M68 53 L86 58" />
      </svg>
    );
  }
  if (kind === 'tasks') {
    return (
      <svg viewBox="0 0 120 100" className="w-24 h-20 text-sub/70 mb-1" fill="none" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <rect x="30" y="16" width="60" height="70" rx="10" className="fill-surface" />
        <path d="M46 16 L74 16 L72 22 L48 22 Z" className="fill-muted" />
        <circle cx="43" cy="38" r="4" /><path d="M53 38 L78 38" />
        <circle cx="43" cy="54" r="4" /><path d="M53 54 L74 54" />
        <circle cx="43" cy="70" r="4" /><path d="M53 70 L68 70" />
      </svg>
    );
  }
  if (kind === 'finance') {
    return (
      <svg viewBox="0 0 120 100" className="w-24 h-20 text-sub/70 mb-1" fill="none" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <rect x="24" y="28" width="72" height="48" rx="10" className="fill-surface" />
        <path d="M24 40 L96 40" />
        <rect x="66" y="48" width="32" height="16" rx="5" className="fill-canvas" />
        <circle cx="75" cy="56" r="2.5" />
      </svg>
    );
  }
  if (kind === 'journal') {
    return (
      <svg viewBox="0 0 120 100" className="w-24 h-20 text-sub/70 mb-1" fill="none" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <rect x="30" y="16" width="56" height="70" rx="8" className="fill-surface" />
        <path d="M40 16 L40 86" />
        <path d="M49 34 L75 34 M49 46 L75 46 M49 58 L67 58" />
        <path d="M74 68 L92 50 L96 54 L78 72 L72 74 Z" className="fill-canvas" />
      </svg>
    );
  }
  if (kind === 'events') {
    return (
      <svg viewBox="0 0 120 100" className="w-24 h-20 text-sub/70 mb-1" fill="none" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <rect x="26" y="24" width="68" height="60" rx="10" className="fill-surface" />
        <path d="M26 40 L94 40" />
        <path d="M44 18 L44 28 M76 18 L76 28" />
        <circle cx="44" cy="54" r="2.5" /><circle cx="60" cy="54" r="2.5" /><circle cx="76" cy="54" r="2.5" />
        <circle cx="44" cy="68" r="2.5" /><circle cx="60" cy="68" r="2.5" />
      </svg>
    );
  }
  if (kind === 'content' || kind === 'ads') {
    return (
      <svg viewBox="0 0 120 100" className="w-24 h-20 text-sub/70 mb-1" fill="none" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <rect x="24" y="22" width="72" height="54" rx="10" className="fill-surface" />
        <path d="M54 40 L72 49 L54 58 Z" className="fill-canvas" />
        <path d="M36 82 L84 82" />
      </svg>
    );
  }
  // Default / general records (isometric filing cabinet)
  return (
    <svg viewBox="0 0 120 110" className="w-24 h-20 text-sub/70 mb-1" fill="none" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M36 26 L64 12 L92 26 L92 78 L64 92 L36 78 Z" className="fill-canvas/60" />
      <path d="M36 26 L64 40 L92 26" />
      <path d="M64 40 L64 92" />
      <path d="M40 52 L60 62 L60 80 L40 70 Z" className="fill-surface" />
      <path d="M22 68 L42 58 L62 68 L42 78 Z" className="fill-surface" />
      <path d="M22 68 L22 83 L42 93 L42 78" className="fill-canvas/80" />
      <path d="M42 93 L62 83 L62 68" />
      <path d="M29 79 L35 82" />
      <path d="M48 26 L56 30" />
    </svg>
  );
}

function inferEmptyKind(title: string) {
  const s = title.toLowerCase();
  if (s.includes('book')) return 'books';
  if (s.includes('task') || s.includes('todo')) return 'tasks';
  if (s.includes('transaction') || s.includes('saving')) return 'finance';
  if (s.includes('journal') || s.includes('reflection') || s.includes('entries')) return 'journal';
  if (s.includes('event') || s.includes('partnership')) return 'events';
  if (s.includes('content') || s.includes('campaign') || s.includes('ad')) return 'content';
  return 'default';
}

export function EmptyState({
  title,
  hint,
  action,
  variant,
}: {
  icon?: React.ReactNode;
  title: string;
  hint?: string;
  action?: React.ReactNode;
  variant?: 'books' | 'tasks' | 'finance' | 'journal' | 'events' | 'content' | 'ads' | 'default';
}) {
  const kind = variant ?? inferEmptyKind(title);
  return (
    <div className="card py-10 px-6 text-center flex flex-col items-center justify-center gap-2">
      <EmptyIllustration kind={kind} />
      <p className="text-sm font-semibold text-ink">{title}</p>
      {hint && <p className="text-xs text-sub max-w-[260px] leading-relaxed">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
      <div className="hidden md:block min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="text-xs text-sub mt-0.5">{subtitle}</p>}
      </div>
      {subtitle && <p className="md:hidden text-xs text-sub leading-snug max-w-[260px]">{subtitle}</p>}
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {actions}
        <DesktopUtilities />
      </div>
    </div>
  );
}

export function ToastContainer() {
  const toasts = useToasts();
  if (!toasts.length) return null;
  return (
    <div className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-5 left-4 right-4 sm:left-auto z-[90] flex flex-col gap-2 sm:max-w-sm">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl shadow-float text-xs font-medium border ${
            t.tone === 'error'
              ? 'bg-rose-950 text-rose-50 border-rose-800'
              : t.tone === 'success'
                ? 'bg-ink text-surface border-ink'
                : 'bg-surface text-ink border-line'
          }`}
        >
          <span>{t.message}</span>
          {t.action && (
            <button
              type="button"
              onClick={t.action.run}
              className="underline font-semibold shrink-0 hover:opacity-80"
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
