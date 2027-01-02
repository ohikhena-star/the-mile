import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@iconify/react';
import { Edit3, MoreVertical, Share2, Trash2 } from 'lucide-react';
import { CheckCircle, PriorityFlag } from './ui';
import { catMeta } from '@/lib/constants';
import { fmtDate, fmtTime } from '@/lib/dates';
import { isOpen } from '@/lib/items';
import { occurrenceUpsert, reflectionsFor, setStatus } from '@/lib/actions';
import { commit, db, toast } from '@/lib/store';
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      const w = 152;
      const spaceBelow = window.innerHeight - rect.bottom;
      setPos({
        top: spaceBelow < 150 ? rect.top - 132 : rect.bottom + 6,
        left: Math.max(12, Math.min(rect.right - w, window.innerWidth - w - 12)),
      });
    }
    const onDown = (e: MouseEvent) => {
      if (btnRef.current?.contains(e.target as Node) || menuRef.current?.contains(e.target as Node)) return;
      setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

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
      {/* Left time + category column */}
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

      {/* Priority flag + 3-dot action menu */}
      <div className="flex items-center gap-1 shrink-0">
        {isOpen(item.status) && <PriorityFlag priority={item.priority} />}
        <button
          ref={btnRef}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((o) => !o);
          }}
          className="p-1.5 rounded-full text-faint hover:text-ink hover:bg-muted transition"
          aria-label="Task actions"
        >
          <MoreVertical className="w-4 h-4" />
        </button>
      </div>

      {menuOpen &&
        createPortal(
          <div
            ref={menuRef}
            style={{ top: pos.top, left: pos.left, width: 152 }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-[90] rounded-2xl bg-surface border border-line shadow-float p-1.5 space-y-0.5"
          >
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                ui.openShare({
                  kind: 'task',
                  badge: done ? 'Task completed' : 'Task',
                  title: item.title,
                  subtitle: item.date ? `Scheduled: ${fmtDate(item.date, 'EEE, d MMM yyyy')}` : 'Unscheduled',
                  stats: [
                    { label: 'Category', value: cat.label },
                    { label: 'Priority', value: item.priority },
                    { label: 'Status', value: done ? 'Done' : 'Open' },
                  ],
                  textFallback: `${item.title}${item.date ? ` · ${fmtDate(item.date, 'EEE, d MMM yyyy')}` : ''}`,
                });
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-ink hover:bg-muted transition text-left"
            >
              <Share2 className="w-3.5 h-3.5" /> Share
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                if (item.kind === 'task' && item.task) ui.openTaskEditor(item.task);
                else if (item.rec) ui.openRecurringEditor(item.rec);
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-ink hover:bg-muted transition text-left"
            >
              <Edit3 className="w-3.5 h-3.5" /> Edit
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                if (item.kind === 'task' && item.task) {
                  const id = item.task.id;
                  ui.askConfirm({
                    title: 'Delete task?',
                    message: `Are you sure you want to delete "${item.title}"?`,
                    onConfirm: async () => {
                      await db.remove('tasks', id);
                      toast('Task deleted');
                    },
                  });
                } else if (item.rec) {
                  const id = item.rec.id;
                  const dayLabel = item.date ? fmtDate(item.date, 'EEE, d MMM') : 'this day';
                  ui.askConfirm({
                    title: 'Delete recurring task?',
                    message: `Delete "${item.title}" for ${dayLabel} only, or delete the entire recurring series?`,
                    altLabel: 'This day only',
                    onAlt: async () => {
                      await commit([occurrenceUpsert(item, { status: 'cancelled' }).op]);
                      toast('Removed for this day');
                    },
                    confirmLabel: 'Delete all',
                    onConfirm: async () => {
                      await db.remove('recurring_tasks', id);
                      toast('Recurring task deleted');
                    },
                  });
                }
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-rose-500 hover:bg-muted transition text-left"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}
