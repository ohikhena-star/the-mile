import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { ArrowLeftRight, BookOpen, Check, Edit3, Loader2, Plus, Target, Trash2 } from 'lucide-react';
import { Badge, CategoryPill, CheckCircle, EmptyState, Modal, PageHeader, ProgressBar, Tabs } from '@/components/ui';
import { Select } from '@/components/Select';
import { DateField } from '@/components/DateTimePickers';
import { BOOK_STATUSES, GOAL_CATEGORIES, GOAL_STATUSES, PRIORITIES, PROGRESS_MODES, catMeta, label } from '@/lib/constants';
import { fmtDate, MONTHS, today } from '@/lib/dates';
import { goalMilestones, goalProgress } from '@/lib/stats';
import { db, toast, useData, useSettings } from '@/lib/store';
import { ui } from '@/lib/ui';
import type { Row } from '@/lib/types';

export function Goals() {
  const data = useData();
  const settings = useSettings();
  const [tab, setTab] = useState<'annual' | 'quarters' | 'monthly' | 'books'>('annual');
  const [catFilter, setCatFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('open');
  const [selectedGoal, setSelectedGoal] = useState<Row | null>(null);
  const [editGoal, setEditGoal] = useState<Partial<Row> | null>(null);
  const [newMilestone, setNewMilestone] = useState('');
  const [newMilestoneQuarter, setNewMilestoneQuarter] = useState('');
  const [newMonthly, setNewMonthly] = useState({ month: Number(today().slice(5, 7)), title: '', goal_id: '' });
  const [editBook, setEditBook] = useState<Partial<Row> | null>(null);
  const [savingGoal, setSavingGoal] = useState(false);
  const [savingBook, setSavingBook] = useState(false);

  const quarters = useMemo(() => [...data.quarters].sort((a, b) => a.quarter - b.quarter), [data.quarters]);

  const goals = useMemo(() => {
    return data.goals
      .filter((g) => (catFilter === 'all' ? true : g.category === catFilter))
      .filter((g) => (statusFilter === 'all' ? true : statusFilter === 'open' ? !['archived', 'completed'].includes(g.status) : g.status === statusFilter))
      .sort((a, b) => (a.is_main ? -1 : b.is_main ? 1 : (a.sort ?? 0) - (b.sort ?? 0)));
  }, [data.goals, catFilter, statusFilter]);

  const detailGoal = selectedGoal ? data.goals.find((g) => g.id === selectedGoal.id) ?? null : null;

  useEffect(() => {
    if (tab === 'books') {
      ui.setFabAction(() => setEditBook({ status: 'reading', current_page: 0 }));
    } else if (tab === 'annual' || tab === 'quarters') {
      ui.setFabAction(() =>
        setEditGoal({ category: 'business', priority: 'medium', status: 'active', progress_mode: 'manual', progress: 0, start_date: '2027-01-01', target_date: '2027-12-31' }),
      );
    } else {
      ui.setFabAction(null);
    }
    return () => ui.setFabAction(null);
  }, [tab]);

  async function saveGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!editGoal?.title?.trim() || savingGoal) return;
    setSavingGoal(true);
    try {
      const payload = {
        title: editGoal.title.trim(),
        description: editGoal.description ?? null,
        category: editGoal.category ?? 'business',
        start_date: editGoal.start_date || '2027-01-01',
        target_date: editGoal.target_date || '2027-12-31',
        priority: editGoal.priority ?? 'medium',
        status: editGoal.status ?? 'active',
        progress_mode: editGoal.progress_mode ?? 'manual',
        progress: Number(editGoal.progress ?? 0),
        notes: editGoal.notes ?? null,
        reflection: editGoal.reflection ?? null,
        parent_id: editGoal.parent_id || null,
      };
      const ok = editGoal.id ? await db.update('goals', editGoal.id, payload) : await db.insert('goals', payload);
      if (ok) {
        toast(editGoal.id ? 'Goal updated' : 'Goal created', { tone: 'success' });
        setEditGoal(null);
      }
    } finally {
      setSavingGoal(false);
    }
  }

  async function saveBook(e: React.FormEvent) {
    e.preventDefault();
    if (!editBook?.title?.trim() || savingBook) return;
    setSavingBook(true);
    try {
      const payload = {
        title: editBook.title.trim(),
        author: editBook.author ?? null,
        total_pages: editBook.total_pages ? Number(editBook.total_pages) : null,
        current_page: Number(editBook.current_page ?? 0),
        status: editBook.status ?? 'to_read',
        notes: editBook.notes ?? null,
      };
      const ok = editBook.id ? await db.update('books', editBook.id, payload) : await db.insert('books', payload);
      if (ok) {
        setEditBook(null);
        toast('Book saved', { tone: 'success' });
      }
    } finally {
      setSavingBook(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Goals & Planning"
        subtitle="Annual objectives, quarterly milestones, monthly targets and reading"
        actions={
          tab === 'books' ? (
            <button type="button" onClick={() => setEditBook({ status: 'reading', current_page: 0 })} className="btn-primary hidden md:inline-flex">
              <Plus className="w-4 h-4" /> Add book
            </button>
          ) : tab !== 'monthly' ? (
            <button
              type="button"
              onClick={() => setEditGoal({ category: 'business', priority: 'medium', status: 'active', progress_mode: 'manual', progress: 0, start_date: '2027-01-01', target_date: '2027-12-31' })}
              className="btn-primary hidden md:inline-flex"
            >
              <Plus className="w-4 h-4" /> New goal
            </button>
          ) : undefined
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'annual', label: 'Annual goals', count: data.goals.filter((g) => g.status !== 'archived').length },
          { value: 'quarters', label: 'Quarterly plan', count: data.goal_milestones.length },
          { value: 'monthly', label: 'Monthly objectives', count: data.monthly_objectives.length },
          { value: 'books', label: 'Books & reading', count: data.books.length },
        ]}
      />

      {/* ---------------- Annual Goals ---------------- */}
      {tab === 'annual' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <Select
              value={catFilter}
              onChange={setCatFilter}
              className="text-xs sm:text-sm sm:min-w-[160px]"
              options={[{ value: 'all', label: 'All categories' }, ...GOAL_CATEGORIES.map((c) => ({ value: c.value, label: c.label }))]}
            />
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              className="text-xs sm:text-sm sm:min-w-[160px]"
              options={[{ value: 'open', label: 'Active & paused' }, { value: 'all', label: 'All statuses' }, ...GOAL_STATUSES]}
            />
          </div>

          {goals.length === 0 ? (
            <EmptyState icon={<Target className="w-5 h-5" />} title="No goals match these filters" />
          ) : (
            <div className="grid md:grid-cols-2 gap-3">
              {goals.map((g) => {
                const prog = goalProgress(data, g, settings);
                const ms = goalMilestones(data, g.id, false);
                const doneMs = ms.filter((m) => m.done).length;
                const taskCount = data.tasks.filter((t) => t.goal_id === g.id && !t.parent_id).length;
                const cat = catMeta(g.category);
                return (
                  <div
                    key={g.id}
                    onClick={() => setSelectedGoal(g)}
                    className={`card min-w-0 p-4 cursor-pointer hover:border-ink/30 transition space-y-2.5 ${
                      g.is_main ? 'md:col-span-2 border-ink/25' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <h3 className="text-sm font-semibold text-ink leading-snug mr-1">{g.title}</h3>
                        <span
                          className="px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0"
                          style={{ backgroundColor: cat.bg, color: cat.color }}
                        >
                          {cat.label}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-muted text-[11px] font-medium text-ink shrink-0">
                          {prog.pct}%
                        </span>
                      </div>
                      <Icon icon="solar:alt-arrow-right-linear" className="w-4 h-4 text-faint shrink-0 mt-0.5" />
                    </div>

                    {g.description && <p className="text-xs text-sub line-clamp-2 leading-relaxed">{g.description}</p>}

                    <div className="space-y-1.5 pt-0.5">
                      <ProgressBar value={prog.pct} color={cat.color} className="h-1" />
                      <p className="text-[11px] text-sub">
                        {ms.length > 0 ? `${doneMs}/${ms.length} milestones` : prog.detail} · {taskCount} tasks
                        {g.status !== 'active' ? ` · ${label(GOAL_STATUSES, g.status)}` : ''}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ---------------- Quarterly Plan ---------------- */}
      {tab === 'quarters' && (
        <div className="grid md:grid-cols-2 gap-4">
          {quarters.map((q) => {
            const ms = data.goal_milestones
              .filter((m) => m.quarter_id === q.id)
              .sort((a, b) => (a.done === b.done ? a.sort - b.sort : a.done ? 1 : -1));
            const doneCount = ms.filter((m) => m.done).length;
            const pct = ms.length ? Math.round((doneCount / ms.length) * 100) : 0;
            return (
              <div key={q.id} className="card min-w-0 p-4 sm:p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-ink">{q.title}</h3>
                    <p className="text-xs text-sub mt-0.5">{q.focus}</p>
                  </div>
                  <Badge tone="dark">{doneCount}/{ms.length}</Badge>
                </div>
                <ProgressBar value={pct} className="h-1.5" />
                <div className="space-y-2">
                  {ms.map((m) => {
                    const goal = data.goals.find((g) => g.id === m.goal_id);
                    return (
                      <div key={m.id} className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-canvas border border-line/60 min-w-0">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <CheckCircle
                            size="sm"
                            checked={!!m.done}
                            category={goal?.category ?? 'business'}
                            onClick={() => db.update('goal_milestones', m.id, { done: !m.done, done_at: !m.done ? new Date().toISOString() : null })}
                          />
                          <div className="min-w-0 flex-1">
                            <p className={`text-xs font-medium leading-snug break-words ${m.done ? 'line-through text-sub' : 'text-ink'}`}>{m.title}</p>
                            {goal && <p className="text-[11px] text-sub truncate">{goal.title}</p>}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Select
                            compact
                            ariaLabel="Move milestone to quarter"
                            value={m.quarter_id ?? ''}
                            onChange={(v) => {
                              db.update('goal_milestones', m.id, { quarter_id: v || null });
                              toast('Milestone moved', { tone: 'success' });
                            }}
                            options={quarters.map((qq) => ({ value: qq.id, label: `Q${qq.quarter}` }))}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ---------------- Monthly Objectives ---------------- */}
      {tab === 'monthly' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newMonthly.title.trim()) return;
              await db.insert('monthly_objectives', {
                year: 2027,
                month: newMonthly.month,
                title: newMonthly.title.trim(),
                goal_id: newMonthly.goal_id || null,
              });
              setNewMonthly((s) => ({ ...s, title: '' }));
            }}
            className="card p-4 space-y-2.5"
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="label">Month</label>
                <Select
                  value={String(newMonthly.month)}
                  onChange={(v) => setNewMonthly({ ...newMonthly, month: Number(v) })}
                  options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))}
                />
              </div>
              <div className="sm:col-span-3">
                <label className="label">Link to goal (optional)</label>
                <Select
                  value={newMonthly.goal_id}
                  onChange={(v) => setNewMonthly({ ...newMonthly, goal_id: v })}
                  options={[{ value: '', label: 'None' }, ...data.goals.map((g) => ({ value: g.id, label: g.title }))]}
                />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                className="field w-full sm:flex-1"
                value={newMonthly.title}
                onChange={(e) => setNewMonthly({ ...newMonthly, title: e.target.value })}
                placeholder="Add a monthly objective…"
              />
              <button type="submit" className="btn-primary sm:w-auto w-full shrink-0">Add objective</button>
            </div>
          </form>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {MONTHS.map((name, idx) => {
              const mNum = idx + 1;
              const items = data.monthly_objectives.filter((o) => o.month === mNum);
              return (
                <div key={name} className="card min-w-0 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-ink">{name}</h3>
                    <span className="text-xs text-sub font-medium">{items.filter((i) => i.done).length}/{items.length}</span>
                  </div>
                  {items.length === 0 ? (
                    <p className="text-xs text-faint">No objectives yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {items.map((o) => (
                        <div key={o.id} className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CheckCircle
                              size="sm"
                              checked={!!o.done}
                              category="business"
                              onClick={() => db.update('monthly_objectives', o.id, { done: !o.done })}
                            />
                            <span className={`text-sm truncate ${o.done ? 'line-through text-sub' : 'text-ink'}`}>{o.title}</span>
                          </div>
                          <button type="button" onClick={() => db.remove('monthly_objectives', o.id)} className="text-faint hover:text-rose-600 text-sm px-1">×</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ---------------- Books & Reading ---------------- */}
      {tab === 'books' && (
        <div className="space-y-4">
          {data.books.length === 0 ? (
            <EmptyState icon={<BookOpen className="w-5 h-5" />} title="No books tracked yet" hint="Add the books you’re reading in 2027 to track pages and notes." />
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.books.map((b) => {
                const pct = b.total_pages ? Math.min(100, Math.round((b.current_page / b.total_pages) * 100)) : 0;
                return (
                  <div key={b.id} className="card min-w-0 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-ink">{b.title}</h3>
                        {b.author && <p className="text-xs text-sub">{b.author}</p>}
                      </div>
                      <Badge>{label(BOOK_STATUSES, b.status)}</Badge>
                    </div>
                    {b.total_pages && (
                      <div>
                        <ProgressBar value={pct} className="h-1.5" />
                        <p className="text-[11px] text-sub mt-1">{b.current_page}/{b.total_pages} pages ({pct}%)</p>
                      </div>
                    )}
                    <div className="flex items-center justify-end gap-2">
                      <button type="button" onClick={() => setEditBook(b)} className="btn-ghost text-xs">Edit</button>
                      <button type="button" onClick={() => db.remove('books', b.id)} className="btn-ghost text-xs text-rose-600">Delete</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ---------------- Goal Detail Modal ---------------- */}
      <Modal open={!!detailGoal} onClose={() => setSelectedGoal(null)} title={detailGoal?.title} subtitle={detailGoal ? label(GOAL_STATUSES, detailGoal.status) : ''} wide>
        {detailGoal && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <CategoryPill category={detailGoal.category} />
              <Badge>{label(PRIORITIES, detailGoal.priority)} priority</Badge>
              <Badge>{fmtDate(detailGoal.start_date, 'd MMM')} – {fmtDate(detailGoal.target_date, 'd MMM yyyy')}</Badge>
            </div>
            {detailGoal.description && <p className="text-sm text-sub">{detailGoal.description}</p>}

            {detailGoal.progress_mode === 'manual' && (
              <div className="p-3 rounded-2xl bg-canvas border border-line/60">
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium">Manual progress</span>
                  <span>{detailGoal.progress ?? 0}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={detailGoal.progress ?? 0}
                  onChange={(e) => db.update('goals', detailGoal.id, { progress: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
            )}

            {/* Milestones */}
            <div>
              <p className="label">Milestones</p>
              <div className="space-y-1.5 mb-2.5">
                {goalMilestones(data, detailGoal.id, false).map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-canvas border border-line/60">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle size="sm" checked={!!m.done} category={detailGoal.category} onClick={() => db.update('goal_milestones', m.id, { done: !m.done })} />
                      <span className={`text-xs truncate ${m.done ? 'line-through text-sub' : 'text-ink'}`}>{m.title}</span>
                    </div>
                    <button type="button" onClick={() => db.remove('goal_milestones', m.id)} className="text-faint hover:text-rose-600 text-xs">×</button>
                  </div>
                ))}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newMilestone.trim()) return;
                  await db.insert('goal_milestones', {
                    goal_id: detailGoal.id,
                    quarter_id: newMilestoneQuarter || quarters[0]?.id || null,
                    title: newMilestone.trim(),
                  });
                  setNewMilestone('');
                }}
                className="flex flex-wrap gap-2"
              >
                <input className="field flex-1 min-w-[180px]" value={newMilestone} onChange={(e) => setNewMilestone(e.target.value)} placeholder="Add milestone…" />
                <Select
                  value={newMilestoneQuarter}
                  onChange={setNewMilestoneQuarter}
                  className="w-24"
                  options={quarters.map((q) => ({ value: q.id, label: `Q${q.quarter}` }))}
                />
                <button type="submit" className="btn-secondary">Add</button>
              </form>
            </div>

            {/* Linked Tasks */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <p className="label mb-0">Associated tasks</p>
                <button type="button" onClick={() => ui.openQuickAdd({ goal_id: detailGoal.id, category: detailGoal.category })} className="btn-ghost text-xs">
                  <Plus className="w-3.5 h-3.5" /> Add task
                </button>
              </div>
              <div className="space-y-1">
                {data.tasks.filter((t) => t.goal_id === detailGoal.id && !t.parent_id).map((t) => (
                  <div key={t.id} onClick={() => ui.openItem(`t:${t.id}`)} className="flex items-center justify-between px-3 py-2 rounded-xl bg-canvas border border-line/60 text-xs cursor-pointer hover:border-ink/30">
                    <span className={t.status === 'completed' ? 'line-through text-sub' : 'text-ink'}>{t.title}</span>
                    <span className="text-sub">{t.due_date ?? 'Unscheduled'}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Notes & Reflection */}
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Notes</label>
                <textarea
                  rows={3}
                  className="field resize-none"
                  defaultValue={detailGoal.notes ?? ''}
                  onBlur={(e) => db.update('goals', detailGoal.id, { notes: e.target.value })}
                  placeholder="Notes for this goal…"
                />
              </div>
              <div>
                <label className="label">Reflection</label>
                <textarea
                  rows={3}
                  className="field resize-none"
                  defaultValue={detailGoal.reflection ?? ''}
                  onBlur={(e) => db.update('goals', detailGoal.id, { reflection: e.target.value })}
                  placeholder="How is this goal progressing?"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-line/60">
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => { setEditGoal(detailGoal); setSelectedGoal(null); }} className="btn-secondary text-xs">
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
                <button type="button" onClick={() => db.update('goals', detailGoal.id, { status: detailGoal.status === 'paused' ? 'active' : 'paused' })} className="btn-secondary text-xs">
                  {detailGoal.status === 'paused' ? 'Resume' : 'Pause'}
                </button>
                <button type="button" onClick={() => db.update('goals', detailGoal.id, { status: 'archived' })} className="btn-ghost text-xs">
                  Archive
                </button>
                {!detailGoal.is_main && (
                  <button type="button" onClick={async () => { await db.remove('goals', detailGoal.id); setSelectedGoal(null); }} className="btn-ghost text-xs text-rose-600">
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                )}
              </div>
              {detailGoal.status !== 'completed' && (
                <button type="button" onClick={() => db.update('goals', detailGoal.id, { status: 'completed', progress: 100 })} className="btn-primary text-xs">
                  <Check className="w-3.5 h-3.5" /> Mark completed
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* ---------------- Create / Edit Goal Modal ---------------- */}
      <Modal open={!!editGoal} onClose={() => setEditGoal(null)} title={editGoal?.id ? 'Edit goal' : 'New goal'} wide>
        {editGoal && (
          <form onSubmit={saveGoal} className="space-y-3.5">
            <div>
              <label className="label">Title</label>
              <input className="field font-medium" required value={editGoal.title ?? ''} onChange={(e) => setEditGoal({ ...editGoal, title: e.target.value })} />
            </div>
            <div>
              <label className="label">Description</label>
              <textarea rows={2} className="field resize-none" value={editGoal.description ?? ''} onChange={(e) => setEditGoal({ ...editGoal, description: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="label">Category</label>
                <Select value={editGoal.category ?? 'business'} onChange={(v) => setEditGoal({ ...editGoal, category: v })} options={GOAL_CATEGORIES.map((c) => ({ value: c.value, label: c.label }))} />
              </div>
              <div>
                <label className="label">Priority</label>
                <Select value={editGoal.priority ?? 'medium'} onChange={(v) => setEditGoal({ ...editGoal, priority: v })} options={PRIORITIES} />
              </div>
              <div>
                <label className="label">Status</label>
                <Select value={editGoal.status ?? 'active'} onChange={(v) => setEditGoal({ ...editGoal, status: v })} options={GOAL_STATUSES} />
              </div>
              <div>
                <label className="label">Progress tracking</label>
                <Select value={editGoal.progress_mode ?? 'manual'} onChange={(v) => setEditGoal({ ...editGoal, progress_mode: v })} options={PROGRESS_MODES} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="label">Start date</label>
                <DateField value={editGoal.start_date ?? ''} onChange={(v) => setEditGoal({ ...editGoal, start_date: v })} />
              </div>
              <div>
                <label className="label">Target date</label>
                <DateField value={editGoal.target_date ?? ''} onChange={(v) => setEditGoal({ ...editGoal, target_date: v })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-line/60">
              <button type="button" onClick={() => setEditGoal(null)} className="btn-secondary" disabled={savingGoal}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={savingGoal}>
                {savingGoal && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {savingGoal ? 'Saving…' : 'Save goal'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* ---------------- Book Modal ---------------- */}
      <Modal open={!!editBook} onClose={() => setEditBook(null)} title={editBook?.id ? 'Edit book' : 'Add book'}>
        {editBook && (
          <form onSubmit={saveBook} className="space-y-3">
            <div>
              <label className="label">Title</label>
              <input className="field" required value={editBook.title ?? ''} onChange={(e) => setEditBook({ ...editBook, title: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="label">Author</label>
                <input className="field" value={editBook.author ?? ''} onChange={(e) => setEditBook({ ...editBook, author: e.target.value })} />
              </div>
              <div>
                <label className="label">Status</label>
                <Select
                  value={editBook.status ?? 'to_read'}
                  onChange={(v) => setEditBook({ ...editBook, status: v })}
                  options={BOOK_STATUSES}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="label">Current page</label>
                <input type="number" min={0} className="field" value={editBook.current_page ?? 0} onChange={(e) => setEditBook({ ...editBook, current_page: Number(e.target.value) })} />
              </div>
              <div>
                <label className="label">Total pages</label>
                <input type="number" min={1} className="field" value={editBook.total_pages ?? ''} onChange={(e) => setEditBook({ ...editBook, total_pages: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="label">Notes / takeaways</label>
              <textarea rows={3} className="field resize-none" value={editBook.notes ?? ''} onChange={(e) => setEditBook({ ...editBook, notes: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditBook(null)} className="btn-secondary" disabled={savingBook}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={savingBook}>
                {savingBook && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {savingBook ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
