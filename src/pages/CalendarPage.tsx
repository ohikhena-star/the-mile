import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { ChevronLeft, ChevronRight, Plus, StickyNote, X } from 'lucide-react';
import { AgendaRow } from '@/components/AgendaRow';
import { WeekStrip } from '@/components/WeekStrip';
import { Select } from '@/components/Select';
import { DateField, TimeField } from '@/components/DateTimePickers';
import { Badge, Modal, PageHeader, Tabs } from '@/components/ui';
import { catMeta, getCategories } from '@/lib/constants';
import {
  MONTHS,
  WEEKDAYS_SHORT,
  addDaysStr,
  daysInMonthOf,
  fmtDate,
  fmtTime,
  monthRange,
  quarterRange,
  rangeDays,
  timeToMinutes,
  today,
  weekStart,
  weekdayOf,
} from '@/lib/dates';
import { agenda, isOpen, overdueTasks } from '@/lib/items';
import { reschedule, rollOver } from '@/lib/actions';
import { db, toast, useData, useSettings } from '@/lib/store';
import { ui } from '@/lib/ui';
import type { AgendaItem } from '@/lib/types';

type CalView = 'day' | 'week' | 'month' | 'quarter' | 'year';

export function CalendarPage() {
  const data = useData();
  const settings = useSettings();
  const t = today();
  const [view, setView] = useState<CalView>('month');
  const [cursor, setCursor] = useState(t);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [eventModal, setEventModal] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [noteDrawer, setNoteDrawer] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const [evForm, setEvForm] = useState({ title: '', category: 'personal', event_date: t, start_time: '', end_time: '', is_deadline: false, location: '', notes: '' });
  const [dragKey, setDragKey] = useState<string | null>(null);

  useEffect(() => {
    if (!filterOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!filterRef.current?.contains(e.target as Node)) setFilterOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [filterOpen]);

  const year = Number(cursor.slice(0, 4));
  const month = Number(cursor.slice(5, 7));
  const quarter = Math.ceil(month / 3);

  const dateRange = useMemo(() => {
    if (view === 'day') return { from: cursor, to: cursor };
    if (view === 'week') {
      const s = weekStart(cursor);
      return { from: s, to: addDaysStr(s, 6) };
    }
    if (view === 'month') {
      const r = monthRange(year, month);
      return { from: weekStart(r.from), to: addDaysStr(weekStart(r.to), 6) };
    }
    if (view === 'quarter') return quarterRange(year, quarter);
    return { from: `${year}-01-01`, to: `${year}-12-31` };
  }, [view, cursor, year, month, quarter]);

  const items = useMemo(() => {
    const list = agenda(data, dateRange.from, dateRange.to, { includeBlocks: view === 'day' || view === 'week' });
    if (statusFilter === 'pending') return list.filter((i) => isOpen(i.status));
    if (statusFilter === 'completed') return list.filter((i) => i.status === 'completed');
    return list;
  }, [data, dateRange, view, statusFilter]);

  const byDate = useMemo(() => {
    const m = new Map<string, AgendaItem[]>();
    for (const i of items) {
      const arr = m.get(i.date) ?? [];
      arr.push(i);
      m.set(i.date, arr);
    }
    return m;
  }, [items]);

  const eventsByDate = useMemo(() => {
    const m = new Map<string, typeof data.calendar_events>();
    for (const e of data.calendar_events) {
      if (e.event_date < dateRange.from || e.event_date > dateRange.to) continue;
      const arr = m.get(e.event_date) ?? [];
      arr.push(e);
      m.set(e.event_date, arr);
    }
    return m;
  }, [data.calendar_events, dateRange]);

  const overdue = useMemo(() => overdueTasks(data, t), [data, t]);
  const noteForCursor = data.date_notes.find((n) => n.note_date === cursor)?.body ?? '';

  function step(dir: -1 | 1) {
    if (view === 'day') setCursor(addDaysStr(cursor, dir));
    else if (view === 'week') setCursor(addDaysStr(cursor, dir * 7));
    else if (view === 'month') {
      const d = new Date(year, month - 1 + dir, 1);
      setCursor(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`);
    } else if (view === 'quarter') {
      const d = new Date(year, month - 1 + dir * 3, 1);
      setCursor(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`);
    } else {
      setCursor(`${year + dir}-01-01`);
    }
  }

  function onDropDate(targetDate: string) {
    if (!dragKey) return;
    const item = items.find((i) => i.key === dragKey);
    setDragKey(null);
    if (!item || item.date === targetDate || item.isBlock) return;
    reschedule(item, targetDate).then((ok) => ok && toast(`Moved to ${fmtDate(targetDate, 'd MMM')}`, { tone: 'success' }));
  }

  async function saveEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!evForm.title.trim()) return;
    await db.insert('calendar_events', {
      title: evForm.title.trim(),
      category: evForm.category,
      event_date: evForm.event_date,
      start_time: evForm.start_time || null,
      end_time: evForm.end_time || null,
      is_deadline: evForm.is_deadline,
      location: evForm.location || null,
      notes: evForm.notes || null,
    });
    setEventModal(false);
    toast('Event added', { tone: 'success' });
  }

  const headerTitle =
    view === 'day'
      ? fmtDate(cursor, 'EEEE, d MMMM yyyy')
      : view === 'week'
        ? `Week of ${fmtDate(dateRange.from, 'd MMM')} – ${fmtDate(dateRange.to, 'd MMM yyyy')}`
        : view === 'month'
          ? `${MONTHS[month - 1]} ${year}`
          : view === 'quarter'
            ? `Q${quarter} · ${year}`
            : `${year}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Calendar"
        subtitle="Synchronised with your tasks, recurring schedule, events and date notes"
        actions={
          <>
            {overdue.length > 0 && (
              <button type="button" onClick={() => rollOver(overdue, cursor)} className="btn-secondary text-xs">
                Reschedule {overdue.length} unfinished → {fmtDate(cursor, 'd MMM')}
              </button>
            )}
            <button type="button" onClick={() => ui.openQuickAdd({ date: cursor })} className="btn-primary hidden md:inline-flex">
              <Plus className="w-4 h-4" /> New task
            </button>
          </>
        }
      />

      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <Tabs
            value={view}
            onChange={setView}
            options={[
              { value: 'year', label: 'Annual' },
              { value: 'quarter', label: 'Quarterly' },
              { value: 'month', label: 'Monthly' },
              { value: 'week', label: 'Weekly' },
              { value: 'day', label: 'Daily' },
            ]}
          />
        </div>
        <div ref={filterRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setFilterOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-full border text-xs font-medium transition ${
              statusFilter !== 'all' || cursor !== t
                ? 'bg-ink text-surface border-ink'
                : 'bg-surface text-ink border-line hover:bg-muted'
            }`}
          >
            <Icon icon="solar:filter-linear" className="w-3.5 h-3.5" />
            <span>Filter</span>
          </button>

          {filterOpen && (
            <div className="absolute right-0 top-11 z-40 w-64 rounded-2xl bg-surface border border-line shadow-float p-3.5 space-y-3">
              <div>
                <p className="label">Navigate</p>
                <div className="flex items-center justify-between bg-canvas border border-line rounded-xl px-2 py-1">
                  <button type="button" onClick={() => step(-1)} className="p-1.5 rounded-lg hover:bg-muted"><ChevronLeft className="w-4 h-4" /></button>
                  <button type="button" onClick={() => { setCursor(t); setFilterOpen(false); }} className="px-2 text-xs font-medium hover:underline">Today</button>
                  <button type="button" onClick={() => step(1)} className="p-1.5 rounded-lg hover:bg-muted"><ChevronRight className="w-4 h-4" /></button>
                </div>
              </div>
              <div>
                <p className="label">Show</p>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-muted/80">
                  {([
                    ['all', 'All'],
                    ['pending', 'Pending'],
                    ['completed', 'Done'],
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setStatusFilter(val)}
                      className={`py-1.5 rounded-lg text-xs font-medium transition ${
                        statusFilter === val ? 'bg-ink text-surface shadow-sm' : 'text-sub hover:text-ink'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFilterOpen(false);
                  setEvForm((f) => ({ ...f, event_date: cursor }));
                  setEventModal(true);
                }}
                className="btn-secondary w-full text-xs"
              >
                + Add event / deadline
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-ink">{headerTitle}</h2>
        {view === 'day' && (
          <button
            type="button"
            onClick={() => setNoteDrawer(true)}
            className="btn-secondary text-xs shrink-0"
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span>{noteForCursor.trim() ? 'View note' : 'Add note'}</span>
          </button>
        )}
      </div>

      {/* ---------------- DAILY VIEW (Full-width Timeline + Side Note Drawer) ---------------- */}
      {view === 'day' && (() => {
        const dayItems = byDate.get(cursor) ?? [];
        const dayEvents = eventsByDate.get(cursor) ?? [];
        const untimed = dayItems.filter((i) => !i.startTime);
        const timed = dayItems.filter((i) => !!i.startTime);
        const hours = Array.from({ length: 16 }, (_, idx) => idx + 6); // 6 AM - 9 PM
        const now = new Date();
        const nowMins = now.getHours() * 60 + now.getMinutes();

        return (
          <div className="space-y-4">
            <WeekStrip selected={cursor} onSelect={setCursor} />

            <div className="space-y-4">
              {dayEvents.map((ev) => (
                <div key={ev.id} className="card p-3.5 flex items-center justify-between gap-2 border-l-4" style={{ borderLeftColor: catMeta(ev.category).color }}>
                  <div>
                    <p className="text-sm font-semibold">{ev.title}</p>
                    <p className="text-xs text-sub">
                      {ev.is_deadline ? 'Deadline' : 'Event'}
                      {ev.start_time && ` · ${fmtTime(ev.start_time)}${ev.end_time ? `–${fmtTime(ev.end_time)}` : ''}`}
                      {ev.location && ` · ${ev.location}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      ui.askConfirm({
                        title: 'Delete event?',
                        message: `Are you sure you want to delete "${ev.title}"?`,
                        onConfirm: async () => {
                          await db.remove('calendar_events', ev.id);
                          toast('Event deleted');
                        },
                      })
                    }
                    className="text-xs text-faint hover:text-rose-600"
                  >
                    Delete
                  </button>
                </div>
              ))}

              {untimed.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold text-sub uppercase tracking-wider">Anytime today</p>
                  {untimed.map((item) => <AgendaRow key={item.key} item={item} />)}
                </div>
              )}

              {/* Full-width Hourly Timeline */}
              <div className="card p-3 sm:p-5 space-y-1 min-w-0">
                {hours.map((h) => {
                  const slotItems = timed.filter((i) => {
                    const m = timeToMinutes(i.startTime);
                    return m !== null && Math.floor(m / 60) === h;
                  });
                  const isCurrentHour = cursor === t && Math.floor(nowMins / 60) === h;
                  const hourLabel = h === 12 ? '12 PM' : h > 12 ? `${h - 12} PM` : `${h} AM`;
                  return (
                    <div key={h} className="flex gap-3 sm:gap-4 min-h-[48px] min-w-0">
                      <div className="w-12 shrink-0 text-xs font-medium text-sub pt-1.5 text-right">{hourLabel}</div>
                      <div className={`flex-1 min-w-0 border-t border-line/60 pt-1.5 pb-2 relative ${isCurrentHour ? 'border-ink/60' : ''}`}>
                        {isCurrentHour && (
                          <span className="absolute -left-1.5 -top-1 w-2 h-2 rounded-full bg-ink" />
                        )}
                        {slotItems.length > 0 ? (
                          <div className="space-y-1.5">
                            {slotItems.map((item) => <AgendaRow key={item.key} item={item} />)}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => ui.openQuickAdd({ date: cursor, start_time: `${String(h).padStart(2, '0')}:00` })}
                            className="w-full h-8 rounded-xl text-left px-2 text-xs text-transparent hover:text-sub hover:bg-canvas transition"
                          >
                            + Add at {hourLabel}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Side Note Drawer */}
      {noteDrawer && (
        <div className="fixed inset-0 z-50 bg-ink/20 backdrop-blur-[1px] flex justify-end" onClick={() => setNoteDrawer(false)}>
          <div className="w-full max-w-sm bg-surface h-full p-5 border-l border-line shadow-float flex flex-col gap-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-line/70">
              <div className="flex items-center gap-2">
                <StickyNote className="w-4 h-4 text-sub" />
                <h3 className="text-sm font-semibold text-ink">Note for {fmtDate(cursor, 'EEE, d MMM')}</h3>
              </div>
              <button type="button" onClick={() => setNoteDrawer(false)} className="p-1.5 rounded-full hover:bg-muted">
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              key={cursor}
              rows={12}
              autoFocus
              className="field resize-none flex-1"
              defaultValue={noteForCursor}
              onBlur={(e) => db.upsert('date_notes', { note_date: cursor, body: e.target.value })}
              placeholder="Write a personal note for this date…"
            />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-sub">Saves automatically</span>
              <button type="button" onClick={() => setNoteDrawer(false)} className="btn-primary text-xs">Done</button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- WEEKLY VIEW ---------------- */}
      {view === 'week' && (
        <div className="grid grid-cols-1 lg:grid-cols-7 gap-3">
          {rangeDays(dateRange.from, dateRange.to).map((d) => {
            const list = byDate.get(d) ?? [];
            const evs = eventsByDate.get(d) ?? [];
            const isToday = d === t;
            return (
              <div
                key={d}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => onDropDate(d)}
                className={`card p-3 flex flex-col gap-2 min-w-0 min-h-[120px] lg:min-h-[260px] ${isToday ? 'border-ink' : ''}`}
              >
                <div className="flex items-center justify-between pb-2 border-b border-line/60">
                  <button type="button" onClick={() => { setCursor(d); setView('day'); }} className="text-left">
                    <p className="text-[11px] text-sub">{WEEKDAYS_SHORT[weekdayOf(d)]}</p>
                    <p className={`text-sm font-semibold ${isToday ? 'underline' : ''}`}>{fmtDate(d, 'd MMM')}</p>
                  </button>
                  <button type="button" onClick={() => ui.openQuickAdd({ date: d })} className="p-1 rounded-full hover:bg-muted text-sub" title="Add task">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="space-y-1.5 flex-1">
                  {evs.map((ev) => (
                    <div key={ev.id} className="px-2 py-1 rounded-lg text-[11px] font-medium truncate" style={{ backgroundColor: catMeta(ev.category).bg, color: catMeta(ev.category).color }}>
                      {ev.title}
                    </div>
                  ))}
                  {list.map((item) => (
                    <div
                      key={item.key}
                      draggable={!item.isBlock}
                      onDragStart={() => setDragKey(item.key)}
                      onClick={() => ui.openItem(item.key)}
                      className={`px-2 py-1.5 rounded-xl border border-line/70 bg-canvas text-[11px] cursor-pointer hover:border-ink/30 ${
                        item.status === 'completed' ? 'line-through opacity-60' : ''
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: catMeta(item.category).color }} />
                        <span className="truncate font-medium">{item.title}</span>
                      </div>
                      {item.startTime && <p className="text-[10px] text-sub pl-3">{fmtTime(item.startTime)}</p>}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ---------------- MONTHLY VIEW ---------------- */}
      {view === 'month' && (
        <div className="space-y-4">
          {/* Mobile compact month grid (no horizontal scroll) */}
          <div className="sm:hidden space-y-4">
            <div className="card p-4">
              <div className="grid grid-cols-7 gap-1.5 mb-3 text-center text-[11px] font-semibold text-sub">
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <div key={i}>{d}</div>)}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {rangeDays(dateRange.from, dateRange.to).map((d) => {
                  const inMonth = Number(d.slice(5, 7)) === month;
                  const count = (byDate.get(d)?.length ?? 0) + (eventsByDate.get(d)?.length ?? 0);
                  const active = d === cursor;
                  const isToday = d === t;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setCursor(d)}
                      className={`h-11 rounded-xl flex flex-col items-center justify-center transition ${
                        active
                          ? 'bg-ink text-surface font-semibold'
                          : isToday
                            ? 'bg-muted text-ink font-semibold'
                            : inMonth
                              ? 'text-ink hover:bg-muted/60'
                              : 'text-faint opacity-45'
                      }`}
                    >
                      <span className="text-xs">{Number(d.slice(8, 10))}</span>
                      <span className={`w-1.5 h-1.5 rounded-full mt-0.5 ${count > 0 ? (active ? 'bg-surface' : 'bg-ink/50') : 'bg-transparent'}`} />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">{fmtDate(cursor, 'EEEE, d MMM')}</h3>
                <button type="button" onClick={() => setView('day')} className="text-xs text-sub underline">Open timeline</button>
              </div>
              {(eventsByDate.get(cursor) ?? []).map((ev) => (
                <div key={ev.id} className="card p-3 flex items-center justify-between border-l-4" style={{ borderLeftColor: catMeta(ev.category).color }}>
                  <span className="text-xs font-semibold">{ev.title}</span>
                  <span className="text-[11px] text-sub">{ev.start_time ? fmtTime(ev.start_time) : 'Event'}</span>
                </div>
              ))}
              {(byDate.get(cursor) ?? []).length === 0 ? (
                <p className="text-xs text-sub card p-5 text-center">No tasks for this day.</p>
              ) : (
                (byDate.get(cursor) ?? []).map((item) => <AgendaRow key={item.key} item={item} />)
              )}
            </div>
          </div>

          {/* Desktop 7-column rich grid */}
          <div className="hidden sm:block card p-5">
            <div className="grid grid-cols-7 gap-2.5 mb-3 text-center text-xs font-semibold text-sub">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d}>{d}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-2.5">
              {rangeDays(dateRange.from, dateRange.to).map((d) => {
                const inMonth = Number(d.slice(5, 7)) === month;
                const list = byDate.get(d) ?? [];
                const evs = eventsByDate.get(d) ?? [];
                const isToday = d === t;
                return (
                  <div
                    key={d}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => onDropDate(d)}
                    onClick={() => { setCursor(d); setView('day'); }}
                    className={`min-h-[116px] p-2.5 rounded-2xl border transition cursor-pointer ${
                      isToday ? 'border-ink bg-surface' : inMonth ? 'border-line/70 bg-canvas/50 hover:border-ink/30' : 'border-transparent opacity-45'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className={`text-xs font-medium px-1.5 py-0.5 rounded-full ${isToday ? 'bg-ink text-surface' : 'text-ink'}`}>
                        {Number(d.slice(8, 10))}
                      </span>
                      {list.length > 0 && <span className="text-[11px] text-sub">{list.length}</span>}
                    </div>
                    <div className="space-y-1.5">
                      {evs.slice(0, 1).map((ev) => (
                        <div key={ev.id} className="px-2 py-1 rounded-lg text-[11px] font-medium truncate" style={{ backgroundColor: catMeta(ev.category).bg, color: catMeta(ev.category).color }}>
                          {ev.title}
                        </div>
                      ))}
                      {list.slice(0, 2).map((item) => (
                        <div
                          key={item.key}
                          draggable
                          onDragStart={(e) => { e.stopPropagation(); setDragKey(item.key); }}
                          onClick={(e) => { e.stopPropagation(); ui.openItem(item.key); }}
                          className={`px-2 py-1 rounded-lg text-[11px] truncate bg-surface border border-line/60 ${
                            item.status === 'completed' ? 'line-through opacity-60' : ''
                          }`}
                        >
                          <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5" style={{ backgroundColor: catMeta(item.category).color }} />
                          {item.title}
                        </div>
                      ))}
                      {list.length + evs.length > 3 && (
                        <p className="text-[10px] text-sub pl-1 pt-0.5">+{list.length + evs.length - 3} more</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ---------------- QUARTERLY VIEW ---------------- */}
      {view === 'quarter' && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-3 gap-4">
            {[0, 1, 2].map((offset) => {
              const m1 = (quarter - 1) * 3 + 1 + offset;
              const mr = monthRange(year, m1);
              const mItems = items.filter((i) => i.date >= mr.from && i.date <= mr.to);
              const mEvents = data.calendar_events.filter((e) => e.event_date >= mr.from && e.event_date <= mr.to);
              return (
                <div key={m1} className="card p-4 space-y-3 min-w-0">
                  <div className="flex items-center justify-between">
                    <button type="button" onClick={() => { setCursor(mr.from); setView('month'); }} className="text-sm font-semibold hover:underline">
                      {MONTHS[m1 - 1]}
                    </button>
                    <Badge>{mItems.filter((i) => i.status === 'completed').length}/{mItems.length} done</Badge>
                  </div>
                  {mEvents.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold text-sub">Events & deadlines</p>
                      {mEvents.map((e) => (
                        <div key={e.id} className="text-xs flex justify-between">
                          <span className="truncate">{e.title}</span>
                          <span className="text-sub">{fmtDate(e.event_date, 'd MMM')}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="space-y-1 max-h-60 overflow-y-auto">
                    {data.tasks
                      .filter((x) => !x.parent_id && x.due_date && x.due_date >= mr.from && x.due_date <= mr.to)
                      .map((x) => (
                        <div key={x.id} onClick={() => ui.openItem(`t:${x.id}`)} className="text-xs p-2 rounded-xl bg-canvas border border-line/60 flex justify-between gap-2 cursor-pointer">
                          <span className={`truncate ${x.status === 'completed' ? 'line-through text-sub' : ''}`}>{x.title}</span>
                          <span className="text-sub shrink-0">{fmtDate(x.due_date, 'd MMM')}</span>
                        </div>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ---------------- ANNUAL VIEW ---------------- */}
      {view === 'year' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {MONTHS.map((name, idx) => {
            const m1 = idx + 1;
            const mr = monthRange(year, m1);
            const dim = daysInMonthOf(year, m1);
            const pad = (weekdayOf(mr.from) + 6) % 7; // Monday = 0
            return (
              <div key={name} className="card p-4">
                <button type="button" onClick={() => { setCursor(mr.from); setView('month'); }} className="text-sm font-semibold mb-2.5 hover:underline">
                  {name}
                </button>
                <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-sub mb-1">
                  {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <div key={i}>{d}</div>)}
                </div>
                <div className="grid grid-cols-7 gap-1 text-center text-[11px]">
                  {Array.from({ length: pad }).map((_, i) => <div key={`p${i}`} />)}
                  {Array.from({ length: dim }).map((_, i) => {
                    const ds = `${year}-${String(m1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
                    const count = (byDate.get(ds)?.length ?? 0) + (eventsByDate.get(ds)?.length ?? 0);
                    const isToday = ds === t;
                    return (
                      <button
                        key={ds}
                        type="button"
                        onClick={() => { setCursor(ds); setView('day'); }}
                        className={`h-6 rounded-md flex items-center justify-center relative ${
                          isToday ? 'bg-ink text-surface font-semibold' : count > 0 ? 'bg-muted text-ink font-medium' : 'text-sub hover:bg-muted/60'
                        }`}
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ---------------- ADD EVENT MODAL ---------------- */}
      <Modal open={eventModal} onClose={() => setEventModal(false)} title="New event or deadline">
        <form onSubmit={saveEvent} className="space-y-3">
          <div>
            <label className="label">Title</label>
            <input className="field" required value={evForm.title} onChange={(e) => setEvForm({ ...evForm, title: e.target.value })} placeholder="e.g. Product Clinic 001" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="label">Category</label>
              <Select value={evForm.category} onChange={(v) => setEvForm({ ...evForm, category: v })} options={getCategories(settings?.customCategories).map((c) => ({ value: c.value, label: c.label }))} />
            </div>
            <div>
              <label className="label">Date</label>
              <DateField value={evForm.event_date} onChange={(v) => setEvForm({ ...evForm, event_date: v })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="label">Start time</label>
              <TimeField value={evForm.start_time} onChange={(v) => setEvForm({ ...evForm, start_time: v })} />
            </div>
            <div>
              <label className="label">End time</label>
              <TimeField value={evForm.end_time} onChange={(v) => setEvForm({ ...evForm, end_time: v })} />
            </div>
          </div>
          <div>
            <label className="label">Location / link</label>
            <input className="field" value={evForm.location} onChange={(e) => setEvForm({ ...evForm, location: e.target.value })} />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
            <input type="checkbox" checked={evForm.is_deadline} onChange={(e) => setEvForm({ ...evForm, is_deadline: e.target.checked })} />
            Mark as deadline
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEventModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save event</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
