import React from 'react';
import { Icon } from '@iconify/react';
import { CheckCircle } from './ui';
import { catMeta } from '@/lib/constants';
import { fmtDate, fmtTime } from '@/lib/dates';
import { isOpen } from '@/lib/items';
import { reflectionsFor, setStatus } from '@/lib/actions';
import { ui } from '@/lib/ui';
import type { AgendaItem } from '@/lib/types';

export function AgendaRow({
  item,
  showDate,
  onClick,
  draggable,
  onDragStart,
}: {
  item: AgendaItem;
  showDate?: boolean;
  onClick?: () => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
}) {
  const done = item.status === 'completed';
  const reflCount = reflectionsFor(item).length;
  const cat = catMeta(item.category);

  function toggle(e: React.MouseEvent) {
    e.stopPropagation();
    if (done) setStatus(item, 'not_started');
    else ui.openReflection(item.key, { completing: true });
  }

  const leftTop = item.startTime
    ? fmtTime(item.startTime).replace(/ (AM|PM)/, '$1').toLowerCase()
    : showDate && item.date
      ? fmtDate(item.date, 'd MMM')
      : 'Anytime';

  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart}
      onClick={onClick ?? (() => ui.openItem(item.key))}
      className={`group flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-canvas/90 transition cursor-pointer ${
        done ? 'opacity-55' : ''
      }`}
    >
      {/* Left time + category column (like reference inbox/notification list) */}
      <div className="w-14 shrink-0 text-left">
        <p className="text-[11px] font-semibold text-ink tabular-nums leading-tight">{leftTop}</p>
        <p className="text-[10px] font-medium truncate leading-tight mt-0.5" style={{ color: cat.color }}>
          {cat.label}
        </p>
      </div>

      {/* Category checkbox */}
      <CheckCircle checked={done} category={item.category} onClick={toggle} />

      {/* Title + 1-line clean subtitle */}
      <div className="min-w-0 flex-1">
        <p className={`text-[13px] font-medium leading-snug truncate ${done ? 'line-through text-sub' : 'text-ink'}`}>
          {item.title}
        </p>
        <div className="flex items-center gap-2 text-[11px] text-sub mt-0.5 truncate">
          {showDate && item.date && item.startTime && <span>{fmtDate(item.date, 'EEE, d MMM')}</span>}
          {item.startTime && item.endTime && <span>{fmtTime(item.startTime)} – {fmtTime(item.endTime)}</span>}
          {item.kind === 'occurrence' && (
            <span className="inline-flex items-center gap-1">
              <Icon icon="solar:repeat-linear" className="w-3 h-3" /> Recurring
            </span>
          )}
          {reflCount > 0 && (
            <span className="inline-flex items-center gap-1 text-ink">
              <Icon icon="solar:chat-round-dots-linear" className="w-3 h-3" /> {reflCount}
            </span>
          )}
        </div>
      </div>

      {/* Priority dot on right */}
      {item.priority === 'high' && isOpen(item.status) && (
        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" title="High priority" />
      )}
    </div>
  );
}
