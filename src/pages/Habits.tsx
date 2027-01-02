import React, { useEffect, useMemo, useState } from 'react';
import { Flame, Loader2, Plus, Share2, Trash2 } from 'lucide-react';
import { Badge, CheckCircle, Modal, PageHeader, ProgressBar } from '@/components/ui';
import { ShareCardModal } from '@/components/ShareCardModal';
import { Select } from '@/components/Select';
import { DateField } from '@/components/DateTimePickers';
import { getCategories, catMeta } from '@/lib/constants';
import { MONTHS, addDaysStr, daysInMonthOf, fmtDate, monthRange, rangeDays, today, weekStart } from '@/lib/dates';
import type { ShareCardPayload } from '@/lib/shareCard';
import { habitLogMap, habitScheduled, habitStreaks, habitStats } from '@/lib/stats';
import { db, toast, useData, useSettings } from '@/lib/store';
import { ui } from '@/lib/ui';
import type { Row } from '@/lib/types';

export function Habits() {
  const data = useData();
  const settings = useSettings();
  const t = today();
  const [selectedId, setSelectedId] = useState<string>('');
  const [monthCursor, setMonthCursor] = useState(Number(t.slice(5, 7)));
  const [modal, setModal] = useState(false);
  const [savingHabit, setSavingHabit] = useState(false);
  const [sharePayload, setSharePayload] = useState<ShareCardPayload | null>(null);
  const [form, setForm] = useState({ name: '', icon: '✨', category: 'personal', start_date: t, target_days: [0, 1, 2, 3, 4, 5, 6] as number[] });

  const habits = useMemo(() => data.habits.filter((h) => !h.archived).sort((a, b) => a.sort - b.sort), [data.habits]);
  const activeHabit = habits.find((h) => h.id === selectedId) ?? habits[0] ?? null;

  const wStart = weekStart(t);
  const weekDays = rangeDays(wStart, addDaysStr(wStart, 6));
  const mRange = monthRange(2027, monthCursor);

  useEffect(() => {
    ui.setFabAction(() => setModal(true));
    return () => ui.setFabAction(null);
  }, []);

  function toggleDay(h: Row, date: string) {
    const done = habitLogMap(data, h.id).has(date);
    db.upsert('habit_logs', { habit_id: h.id, log_date: date, done: !done });
  }

  async function createHabit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || savingHabit) return;
    setSavingHabit(true);
    try {
      const row = await db.insert('habits', {
        name: form.name.trim(),
        icon: form.icon || '•',
        category: form.category,
        start_date: form.start_date || t,
        target_days: form.target_days,
      });
      if (row) {
        setSelectedId(row.id);
        setForm({ name: '', icon: '✨', category: 'personal', start_date: t, target_days: [0, 1, 2, 3, 4, 5, 6] });
        toast('Habit created', { tone: 'success' });
        setModal(false);
      }
    } finally {
      setSavingHabit(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Habits"
        subtitle="Daily consistency, streaks and history — missed days never erase your progress"
        actions={
          <button type="button" onClick={() => setModal(true)} className="btn-primary hidden md:inline-flex">
            <Plus className="w-4 h-4" /> Add habit
          </button>
        }
      />

      {/* Weekly Check-In: Mobile Cards + Desktop Table */}
      <section className="card p-4 sm:p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold">This week</h2>
          <span className="text-xs text-sub">{fmtDate(wStart, 'd MMM')} – {fmtDate(addDaysStr(wStart, 6), 'd MMM')}</span>
        </div>

        {/* Mobile habit cards */}
        <div className="sm:hidden space-y-3">
          {habits.map((h) => {
            const logs = habitLogMap(data, h.id);
            const wStat = habitStats(data, h, wStart, addDaysStr(wStart, 6));
            const streaks = habitStreaks(data, h);
            return (
              <div
                key={h.id}
                onClick={() => setSelectedId(h.id)}
                className={`p-3.5 rounded-2xl border transition space-y-3 ${activeHabit?.id === h.id ? 'border-ink bg-canvas/80' : 'border-line/70 bg-canvas/40'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span>{h.icon || '•'}</span>
                    <span className="text-sm font-semibold truncate">{h.name}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs shrink-0">
                    <span className="text-sub">{wStat.pct}%</span>
                    <span className="inline-flex items-center gap-0.5 font-semibold">
                      <Flame className="w-3.5 h-3.5 text-amber-600" /> {streaks.current}d
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {weekDays.map((d) => {
                    const scheduled = habitScheduled(h, d);
                    const done = logs.has(d);
                    const color = catMeta(h.category).color;
                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={!scheduled}
                        onClick={(e) => { e.stopPropagation(); if (scheduled) toggleDay(h, d); }}
                        className={`py-1.5 rounded-xl text-[11px] font-medium border flex flex-col items-center ${
                          !scheduled
                            ? 'opacity-30 border-transparent'
                            : done
                              ? 'text-white border-transparent'
                              : d === t
                                ? 'border-ink bg-surface text-ink'
                                : 'border-line bg-surface text-sub'
                        }`}
                        style={done ? { backgroundColor: color } : undefined}
                      >
                        <span>{fmtDate(d, 'EEEEE')}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop table */}
        <div className="hidden sm:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-sub border-b border-line/70">
              <th className="text-left pb-2.5 font-medium">Habit</th>
              {weekDays.map((d) => (
                <th key={d} className={`pb-2.5 text-center font-medium ${d === t ? 'text-ink font-semibold' : ''}`}>
                  <div>{fmtDate(d, 'EEE')}</div>
                  <div className="text-[11px]">{d.slice(8, 10)}</div>
                </th>
              ))}
              <th className="text-right pb-2.5 font-medium">Week</th>
              <th className="text-right pb-2.5 font-medium">Streak</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/50">
            {habits.map((h) => {
              const logs = habitLogMap(data, h.id);
              const wStat = habitStats(data, h, wStart, addDaysStr(wStart, 6));
              const streaks = habitStreaks(data, h);
              const notStartedYet = h.start_date && h.start_date > t;
              return (
                <tr key={h.id} onClick={() => setSelectedId(h.id)} className={`cursor-pointer hover:bg-canvas/70 ${activeHabit?.id === h.id ? 'bg-canvas/80' : ''}`}>
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-2">
                      <span>{h.icon || '•'}</span>
                      <div>
                        <p className="font-medium text-ink">{h.name}</p>
                        {notStartedYet && <p className="text-[11px] text-sub">Starts {fmtDate(h.start_date, 'd MMM yyyy')}</p>}
                      </div>
                    </div>
                  </td>
                  {weekDays.map((d) => {
                    const scheduled = habitScheduled(h, d);
                    const done = logs.has(d);
                    return (
                      <td key={d} className="py-3 text-center">
                        {scheduled ? (
                          <div className="flex justify-center">
                            <CheckCircle
                              checked={done}
                              category={h.category}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleDay(h, d);
                              }}
                            />
                          </div>
                        ) : (
                          <span className="text-faint text-xs">—</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="py-3 text-right text-xs font-medium">{wStat.pct}%</td>
                  <td className="py-3 text-right">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold">
                      <Flame className="w-3.5 h-3.5 text-amber-600" /> {streaks.current}d
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      </section>

      {/* Selected Habit Details & Calendar Heatmap */}
      {activeHabit && (() => {
        const logs = habitLogMap(data, activeHabit.id);
        const streaks = habitStreaks(data, activeHabit);
        const mStat = habitStats(data, activeHabit, mRange.from, mRange.to);
        const dim = daysInMonthOf(2027, monthCursor);
        const color = catMeta(activeHabit.category).color;
        return (
          <section className="card p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <span>{activeHabit.icon}</span>
                  <span>{activeHabit.name}</span>
                </h2>
                <p className="text-xs text-sub mt-0.5">
                  {MONTHS[monthCursor - 1]}: {mStat.pct}% ({mStat.done}/{mStat.scheduled}) · Streak: {streaks.current}d · Best: {streaks.best}d · Total: {streaks.total}d
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const ws = weekStart(t);
                    const habitLogs = habitLogMap(data, activeHabit.id);
                    const weekDays = rangeDays(ws, addDaysStr(ws, 6)).map((d) => ({
                      label: fmtDate(d, 'EEE'),
                      dayNum: Number(d.slice(8, 10)),
                      done: d <= t && habitLogs.has(d),
                      isToday: d === t,
                    }));
                    setSharePayload({
                      kind: 'streak',
                      badge: 'Habit streak',
                      title: `${activeHabit.icon || '🔥'} ${activeHabit.name}`,
                      subtitle: `${MONTHS[monthCursor - 1]} consistency: ${mStat.pct}% (${mStat.done}/${mStat.scheduled})`,
                      stats: [
                        { label: 'Streak', value: `${streaks.current}d` },
                        { label: 'Best', value: `${streaks.best}d` },
                        { label: 'Check-ins', value: `${streaks.total}` },
                      ],
                      weekDays,
                      textFallback: `${activeHabit.icon || '🔥'} ${activeHabit.name} — ${streaks.current}-day streak (Best: ${streaks.best}d, Total: ${streaks.total}) on The Mile.`,
                    });
                  }}
                  className="btn-secondary text-xs shrink-0"
                  title="Share streak"
                >
                  <Share2 className="w-3.5 h-3.5" /> Share
                </button>
                <Select
                  value={String(monthCursor)}
                  onChange={(v) => setMonthCursor(Number(v))}
                  className="w-36 text-xs"
                  options={MONTHS.map((m, i) => ({ value: String(i + 1), label: `${m} 2027` }))}
                />
                <button
                  type="button"
                  onClick={() =>
                    ui.askConfirm({
                      title: 'Delete habit?',
                      message: `Are you sure you want to delete "${activeHabit.name}" and its streak history?`,
                      onConfirm: async () => {
                        await db.remove('habits', activeHabit.id);
                        toast('Habit removed');
                      },
                    })
                  }
                  className="btn-ghost text-xs text-rose-600"
                  title="Delete habit"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-2xl bg-canvas border border-line/70 text-center">
                <p className="text-[11px] text-sub">Current streak</p>
                <p className="text-lg font-bold text-ink mt-0.5 inline-flex items-center gap-1 justify-center">
                  <Flame className="w-4 h-4 text-amber-500" /> {streaks.current}d
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-canvas border border-line/70 text-center">
                <p className="text-[11px] text-sub">Best streak</p>
                <p className="text-lg font-bold text-ink mt-0.5">{streaks.best}d</p>
              </div>
              <div className="p-3 rounded-2xl bg-canvas border border-line/70 text-center">
                <p className="text-[11px] text-sub">Total check-ins</p>
                <p className="text-lg font-bold text-ink mt-0.5">{streaks.total}</p>
              </div>
            </div>

            <ProgressBar value={mStat.pct} color={color} className="h-1.5" />

            {/* Monthly Calendar Heatmap */}
            <div>
              <p className="label mb-2">{MONTHS[monthCursor - 1]} 2027 — tap any day to toggle</p>
              <div className="grid grid-cols-7 sm:grid-cols-11 md:grid-cols-16 gap-1.5">
                {Array.from({ length: dim }).map((_, i) => {
                  const ds = `2027-${String(monthCursor).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
                  const done = logs.has(ds);
                  const scheduled = habitScheduled(activeHabit, ds);
                  return (
                    <button
                      key={ds}
                      type="button"
                      onClick={() => toggleDay(activeHabit, ds)}
                      title={`${fmtDate(ds, 'EEE, d MMM')}${done ? ' · Completed' : ''}`}
                      className={`h-9 rounded-xl text-xs font-medium border transition ${
                        done
                          ? 'text-white border-transparent'
                          : scheduled
                            ? 'bg-canvas text-ink border-line hover:border-ink/40'
                            : 'bg-muted/40 text-faint border-transparent'
                      }`}
                      style={done ? { backgroundColor: color } : undefined}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        );
      })()}

      {/* Add Habit Modal */}
      <Modal open={modal} onClose={() => setModal(false)} title="New habit">
        <form onSubmit={createHabit} className="space-y-3.5">
          <div className="grid grid-cols-4 gap-2.5">
            <div>
              <label className="label">Icon</label>
              <input className="field text-center" value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} />
            </div>
            <div className="col-span-3">
              <label className="label">Name</label>
              <input className="field" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Evening walk" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="label">Category</label>
              <Select value={form.category} onChange={(v) => setForm({ ...form, category: v })} options={getCategories(settings?.customCategories).map((c) => ({ value: c.value, label: c.label }))} />
            </div>
            <div>
              <label className="label">Start date</label>
              <DateField value={form.start_date} onChange={(v) => setForm({ ...form, start_date: v })} />
            </div>
          </div>
          <div>
            <label className="label">Target days</label>
            <div className="flex flex-wrap gap-1.5">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => {
                const active = form.target_days.includes(i);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setForm({ ...form, target_days: active ? form.target_days.filter((x) => x !== i) : [...form.target_days, i] })}
                    className={`px-3 py-1 rounded-full text-xs border ${active ? 'bg-ink text-surface border-ink' : 'bg-canvas text-sub border-line'}`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModal(false)} className="btn-secondary" disabled={savingHabit}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={savingHabit}>
              {savingHabit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {savingHabit ? 'Creating…' : 'Create habit'}
            </button>
          </div>
        </form>
      </Modal>

      <ShareCardModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  );
}
