import React from 'react';

/**
 * The Mile brand mark & wordmark.
 * Flowing milestone-path "M" with a destination dot.
 */
export function MileMark({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <div className={`rounded-2xl bg-ink text-surface flex items-center justify-center shrink-0 ${className}`}>
      <svg viewBox="0 0 36 36" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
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
  );
}

export function MileLogo({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const markCls = size === 'lg' ? 'w-14 h-14 rounded-3xl shadow-float' : 'w-9 h-9 rounded-2xl';
  const textCls = size === 'lg' ? 'text-2xl font-bold tracking-tight' : 'text-sm font-semibold tracking-tight';
  return (
    <div className="inline-flex items-center gap-3 text-ink select-none">
      <MileMark className={markCls} />
      <span className={textCls}>the mile</span>
    </div>
  );
}
