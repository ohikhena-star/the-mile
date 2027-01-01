import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@iconify/react';

export interface SelectOption {
  value: string;
  label: string;
}

export function Select({
  value,
  onChange,
  options,
  placeholder = 'Select…',
  className = '',
  compact = false,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
  compact?: boolean;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number; width: number; maxHeight: number }>({
    top: 0,
    left: 0,
    width: 200,
    maxHeight: 240,
  });

  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      const w = Math.max(rect.width, 160);
      const maxLeft = window.innerWidth - w - 12;
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const estHeight = Math.min(240, Math.max(52, options.length * 38 + 14));
      const openUp = spaceBelow < estHeight && spaceAbove > spaceBelow;
      setPos(
        openUp
          ? {
              bottom: window.innerHeight - rect.top + 6,
              left: Math.max(12, Math.min(rect.left, maxLeft)),
              width: w,
              maxHeight: Math.min(240, Math.max(80, spaceAbove)),
            }
          : {
              top: rect.bottom + 6,
              left: Math.max(12, Math.min(rect.left, maxLeft)),
              width: w,
              maxHeight: Math.min(240, Math.max(80, spaceBelow)),
            },
      );
    }
    const onDown = (e: MouseEvent) => {
      if (btnRef.current?.contains(e.target as Node) || menuRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, options.length]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center justify-between gap-2 text-left transition border border-line bg-canvas/60 text-ink hover:border-ink/40 focus:border-ink focus:bg-surface focus:outline-none ${
          compact
            ? 'rounded-lg h-7 px-2.5 text-[11px]'
            : 'w-full h-9 rounded-xl px-3 text-[13px]'
        } ${className}`}
      >
        <span className={`truncate ${current ? 'text-ink' : 'text-faint'}`}>
          {current ? current.label : placeholder}
        </span>
        <Icon
          icon="solar:alt-arrow-down-linear"
          className={`shrink-0 text-sub transition-transform ${compact ? 'w-3 h-3' : 'w-4 h-4'} ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              ...(pos.top !== undefined ? { top: pos.top } : {}),
              ...(pos.bottom !== undefined ? { bottom: pos.bottom } : {}),
              left: pos.left,
              minWidth: pos.width,
              maxHeight: pos.maxHeight,
            }}
            className="fixed z-[100] overflow-y-auto no-scrollbar rounded-2xl bg-surface border border-line shadow-float p-1.5 space-y-0.5"
          >
            {options.map((o) => {
              const active = o.value === value;
              return (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs sm:text-sm transition ${
                    active ? 'bg-ink text-surface font-medium' : 'text-ink hover:bg-muted'
                  }`}
                >
                  <span className="truncate">{o.label}</span>
                  {active && <Icon icon="solar:check-circle-bold" className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
