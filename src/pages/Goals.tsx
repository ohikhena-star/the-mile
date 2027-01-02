import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { ArrowLeftRight, BookOpen, Check, Edit3, Loader2, Plus, Sparkles, Target, Trash2, X } from 'lucide-react';
import { Badge, CategoryPill, CheckCircle, EmptyState, Modal, PageHeader, PriorityFlag, ProgressBar, Tabs } from '@/components/ui';
import { Select } from '@/components/Select';
import { DateField } from '@/components/DateTimePickers';
import { BOOK_STATUSES, CATEGORIES, CATEGORY_SWATCHES, GOAL_STATUSES, PRIORITIES, PROGRESS_MODES, catMeta, getGoalCategories, label, type CategoryDef } from '@/lib/constants';
import { fmtDate, MONTHS, today, uid, weekdayOf, WEEKDAYS_SHORT } from '@/lib/dates';
import { api } from '@/lib/api';
import { buildGoalPlan, nextMondayFrom, type DraftMilestone, type DraftTask } from '@/lib/goalPlan';
import { goalMilestones, goalProgress } from '@/lib/stats';
import { db, refresh, saveSettings, toast, useData, useSettings } from '@/lib/store';
import { ui } from '@/lib/ui';
import type { BatchOp, Row } from '@/lib/types';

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
  const [catModal, setCatModal] = useState(false);
  const [catDraft, setCatDraft] = useState<{ value?: string; label: string; color: string; bg: string; isGoal: boolean }>({
    label: '',
    color: CATEGORY_SWATCHES[0].color,
    bg: CATEGORY_SWATCHES[0].bg,
    isGoal: true,
  });
  const [savingCat, setSavingCat] = useState(false);
  const [planModal, setPlanModal] = useState<{
    goal: Row;
    startDate: string;
    weeks: number;
    weekdays: number[];
    dailyFocus: string;
    createMilestones: boolean;
    draftMilestones: DraftMilestone[];
    draftTasks: DraftTask[];
  } | null>(null);
  const [savingPlan, setSavingPlan] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);

  function updatePlanDraft(
    patch: Partial<{
      startDate: string;
      weeks: number;
      weekdays: number[];
      dailyFocus: string;
      createMilestones: boolean;
      aiWeekly?: string[];
      aiDaily?: string[];
    }>,
  ) {
    setPlanModal((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      const built = buildGoalPlan({
        goal: next.goal,
        milestones: goalMilestones(data, next.goal.id, false),
        quarters,
        startDate: next.startDate,
        weeks: next.weeks,
        weekdays: next.weekdays,
        dailyFocus: next.dailyFocus,
        createMilestones: next.createMilestones,
        aiWeekly: patch.aiWeekly,
        aiDaily: patch.aiDaily,
      });
      return {
        ...next,
        draftMilestones: built.weeklyMilestones,
        draftTasks: built.dailyTasks,
      };
    });
  }

  const goalCategories = useMemo(() => getGoalCategories(settings?.customCategories), [settings?.customCategories]);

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
          { value: 'annual', label: 'Annual', count: data.goals.filter((g) => g.status !== 'archived').length },
          { value: 'quarters', label: 'Quarters', count: data.goal_milestones.length },
          { value: 'monthly', label: 'Monthly', count: data.monthly_objectives.length },
          { value: 'books', label: 'Books', count: data.books.length },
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
              options={[{ value: 'all', label: 'All categories' }, ...goalCategories.map((c) => ({ value: c.value, label: c.label }))]}
            />
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              className="text-xs sm:text-sm sm:min-w-[160px]"
              options={[{ value: 'open', label: 'Active & paused' }, { value: 'all', label: 'All statuses' }, ...GOAL_STATUSES]}
            />
            <button
              type="button"
              onClick={() => {
                setCatDraft({ label: '', color: CATEGORY_SWATCHES[0].color, bg: CATEGORY_SWATCHES[0].bg, isGoal: true });
                setCatModal(true);
              }}
              className="btn-secondary text-xs sm:text-sm col-span-2 sm:col-span-1 sm:ml-auto"
            >
              <Plus className="w-3.5 h-3.5" /> Categories
            </button>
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
                          <button
                            type="button"
                            onClick={() =>
                              ui.askConfirm({
                                title: 'Delete monthly objective?',
                                message: `Are you sure you want to delete "${o.title}"?`,
                                onConfirm: async () => {
                                  await db.remove('monthly_objectives', o.id);
                                },
                              })
                            }
                            className="text-faint hover:text-rose-600 text-sm px-1"
                          >
                            ×
                          </button>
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
                      <button
                        type="button"
                        onClick={() =>
                          ui.askConfirm({
                            title: 'Delete book?',
                            message: `Are you sure you want to delete "${b.title}"?`,
                            onConfirm: async () => {
                              await db.remove('books', b.id);
                              toast('Book removed');
                            },
                          })
                        }
                        className="btn-ghost text-xs text-rose-600"
                      >
                        Delete
                      </button>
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
              <PriorityFlag priority={detailGoal.priority} showLabel />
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
                    <button
                      type="button"
                      onClick={() =>
                        ui.askConfirm({
                          title: 'Delete milestone?',
                          message: `Are you sure you want to delete "${m.title}"?`,
                          onConfirm: async () => {
                            await db.remove('goal_milestones', m.id);
                          },
                        })
                      }
                      className="text-faint hover:text-rose-600 text-xs"
                    >
                      ×
                    </button>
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
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const init = {
                        goal: detailGoal,
                        startDate: today(),
                        weeks: 4,
                        weekdays: [1, 2, 3, 4, 5],
                        dailyFocus: '',
                        createMilestones: true,
                      };
                      const built = buildGoalPlan({
                        ...init,
                        milestones: goalMilestones(data, detailGoal.id, false),
                        quarters,
                      });
                      setPlanModal({
                        ...init,
                        draftMilestones: built.weeklyMilestones,
                        draftTasks: built.dailyTasks,
                      });
                    }}
                    className="btn-ghost text-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Auto-plan
                  </button>
                  <button type="button" onClick={() => ui.openQuickAdd({ goal_id: detailGoal.id, category: detailGoal.category })} className="btn-ghost text-xs">
                    <Plus className="w-3.5 h-3.5" /> Add task
                  </button>
                </div>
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
                  <button
                    type="button"
                    onClick={() =>
                      ui.askConfirm({
                        title: 'Delete goal?',
                        message: `Are you sure you want to delete "${detailGoal.title}" and its milestones?`,
                        onConfirm: async () => {
                          await db.remove('goals', detailGoal.id);
                          setSelectedGoal(null);
                          toast('Goal deleted');
                        },
                      })
                    }
                    className="btn-ghost text-xs text-rose-600"
                  >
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
                <Select value={editGoal.category ?? 'business'} onChange={(v) => setEditGoal({ ...editGoal, category: v })} options={goalCategories.map((c) => ({ value: c.value, label: c.label }))} />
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

      {/* ---------------- Auto-Plan (Yearly -> Weekly -> Daily) Modal ---------------- */}
      <Modal
        open={!!planModal}
        onClose={() => !savingPlan && setPlanModal(null)}
        title="Auto-plan: Weekly → Daily"
        subtitle={planModal?.goal.title}
        wide
      >
        {planModal && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingPlan || (planModal.draftMilestones.length === 0 && planModal.draftTasks.length === 0)) return;
              setSavingPlan(true);
              try {
                const ops: BatchOp[] = [
                  ...planModal.draftMilestones.map((m) => ({
                    op: 'insert' as const,
                    table: 'goal_milestones' as const,
                    data: {
                      id: uid(),
                      goal_id: planModal.goal.id,
                      quarter_id: m.quarter_id,
                      title: m.title.trim() || planModal.goal.title,
                      due_date: m.due_date,
                      done: false,
                    },
                  })),
                  ...planModal.draftTasks.map((tk) => ({
                    op: 'insert' as const,
                    table: 'tasks' as const,
                    data: {
                      id: uid(),
                      goal_id: tk.goal_id,
                      title: tk.title.trim() || planModal.goal.title,
                      category: tk.category,
                      priority: tk.priority,
                      status: 'not_started',
                      due_date: tk.due_date,
                    },
                  })),
                ];
                if (ops.length > 0) {
                  await api.batch(ops);
                  await refresh();
                }
                setPlanModal(null);
                toast(`Created ${planModal.draftMilestones.length} weekly milestones & ${planModal.draftTasks.length} daily tasks`, { tone: 'success' });
              } catch (err) {
                toast((err as Error).message || 'Could not generate plan', { tone: 'error' });
              } finally {
                setSavingPlan(false);
              }
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <label className="label mb-0">Start date</label>
                  {weekdayOf(planModal.startDate) !== 1 && (
                    <button
                      type="button"
                      onClick={() => updatePlanDraft({ startDate: nextMondayFrom(planModal.startDate) })}
                      className="text-[11px] text-sub hover:text-ink underline"
                    >
                      Start next Mon
                    </button>
                  )}
                </div>
                <DateField value={planModal.startDate} onChange={(v) => updatePlanDraft({ startDate: v })} />
              </div>
              <div>
                <label className="label">Duration (weeks)</label>
                <Select
                  value={String(planModal.weeks)}
                  onChange={(v) => updatePlanDraft({ weeks: Number(v) })}
                  options={[
                    { value: '1', label: '1 week' },
                    { value: '2', label: '2 weeks' },
                    { value: '4', label: '4 weeks (1 month)' },
                    { value: '8', label: '8 weeks' },
                    { value: '12', label: '12 weeks (1 quarter)' },
                  ]}
                />
              </div>
            </div>

            <div>
              <label className="label">Active days each week</label>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS_SHORT.map((d, i) => {
                  const active = planModal.weekdays.includes(i);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        const next = active ? planModal.weekdays.filter((x) => x !== i) : [...planModal.weekdays, i].sort();
                        updatePlanDraft({ weekdays: next });
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs border transition ${active ? 'bg-ink text-surface border-ink' : 'bg-canvas text-sub border-line'}`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="label">Daily task focus (optional)</label>
              <input
                className="field"
                value={planModal.dailyFocus}
                onChange={(e) => updatePlanDraft({ dailyFocus: e.target.value })}
                placeholder={`e.g. ${planModal.goal.title}`}
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={planModal.createMilestones}
                onChange={(e) => updatePlanDraft({ createMilestones: e.target.checked })}
              />
              Also create weekly milestone checkpoints ({planModal.weeks})
            </label>

            <div className="p-3 rounded-2xl bg-canvas border border-line/70 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-ink">
                  Preview: {planModal.draftMilestones.length} weekly milestones · {planModal.draftTasks.length} daily tasks
                </p>
                <button
                  type="button"
                  disabled={generatingAi || savingPlan || planModal.weekdays.length === 0}
                  onClick={async () => {
                    setGeneratingAi(true);
                    try {
                      const ms = goalMilestones(data, planModal.goal.id, false);
                      const res = await api.aiGoalPlan({
                        title: planModal.goal.title,
                        description: planModal.goal.description,
                        milestones: ms.filter((m) => !m.done).map((m) => m.title),
                        weeks: planModal.weeks,
                        daysPerWeek: planModal.weekdays.length,
                        dailyFocus: planModal.dailyFocus,
                      });
                      if (res.ok && (res.weekly?.length || res.daily?.length)) {
                        updatePlanDraft({ aiWeekly: res.weekly, aiDaily: res.daily });
                        toast('Smart steps generated', { tone: 'success' });
                      } else {
                        toast(res.error || 'Using standard breakdown', { tone: 'default' });
                      }
                    } catch (err) {
                      toast((err as Error).message || 'AI generation failed', { tone: 'error' });
                    } finally {
                      setGeneratingAi(false);
                    }
                  }}
                  className="btn-secondary text-[11px] py-1 px-2.5"
                >
                  {generatingAi ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                  {generatingAi ? 'Generating…' : 'AI smart steps'}
                </button>
              </div>
              <p className="text-[10px] text-faint">Tap any row to rename it or × to remove before saving.</p>
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
                {planModal.draftTasks.map((tk) => (
                  <div key={tk.id} className="flex items-center gap-1.5 rounded-xl bg-surface border border-line/60 px-2 py-1">
                    <span className="px-1.5 py-0.5 rounded-md bg-muted text-[10px] font-semibold text-sub shrink-0">
                      W{tk.week}
                    </span>
                    <input
                      className="flex-1 min-w-0 bg-transparent text-xs text-ink focus:outline-none"
                      value={tk.title}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPlanModal((p) =>
                          p ? { ...p, draftTasks: p.draftTasks.map((item) => (item.id === tk.id ? { ...item, title: val } : item)) } : p,
                        );
                      }}
                    />
                    <span className="text-[10px] text-sub shrink-0">{fmtDate(tk.due_date, 'EEE, d MMM')}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setPlanModal((p) => (p ? { ...p, draftTasks: p.draftTasks.filter((item) => item.id !== tk.id) } : p))
                      }
                      className="p-0.5 text-faint hover:text-rose-500 shrink-0"
                      aria-label="Remove task from draft"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPlanModal(null)} className="btn-secondary" disabled={savingPlan}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary"
                disabled={savingPlan || (planModal.draftMilestones.length === 0 && planModal.draftTasks.length === 0)}
              >
                {savingPlan && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {savingPlan ? 'Creating plan…' : 'Create plan'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* ---------------- Manage Categories Modal ---------------- */}
      <Modal open={catModal} onClose={() => setCatModal(false)} title="Goal categories" wide>
        <div className="space-y-4">
          <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
            {goalCategories.map((c) => {
              const isBuiltIn = CATEGORIES.some((b) => b.value === c.value);
              const isCustomized = (settings?.customCategories ?? []).some((x) => x.value === c.value);
              return (
                <div key={c.value} className="flex items-center justify-between gap-2 rounded-xl border border-line/80 bg-panel/60 px-3 py-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                    <span className="text-sm text-ink truncate">{c.label}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setCatDraft({ value: c.value, label: c.label, color: c.color, bg: c.bg, isGoal: c.isGoal !== false })}
                      className="btn-ghost p-1.5 text-xs"
                      title="Edit category"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {(!isBuiltIn || isCustomized) && (
                      <button
                        type="button"
                        disabled={savingCat}
                        onClick={async () => {
                          setSavingCat(true);
                          try {
                            const next = (settings?.customCategories ?? []).filter((x) => x.value !== c.value);
                            await saveSettings({ customCategories: next });
                            if (catFilter === c.value && !isBuiltIn) setCatFilter('all');
                            toast(isBuiltIn ? 'Reset to default' : 'Category removed');
                          } catch {
                            toast('Could not update categories', { tone: 'error' });
                          } finally {
                            setSavingCat(false);
                          }
                        }}
                        className="btn-ghost p-1.5 text-xs text-muted hover:text-rose-400"
                        title={isBuiltIn ? 'Reset to default' : 'Delete category'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const trimmed = catDraft.label.trim();
              if (!trimmed || savingCat) return;
              setSavingCat(true);
              try {
                const existing = settings?.customCategories ?? [];
                const value =
                  catDraft.value ||
                  `${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'cat'}_${Date.now().toString(36).slice(-4)}`;
                const entry: CategoryDef = { value, label: trimmed, color: catDraft.color, bg: catDraft.bg, isGoal: true };
                const next = [...existing.filter((x) => x.value !== value), entry];
                await saveSettings({ customCategories: next });
                toast(catDraft.value ? 'Category updated' : 'Category added');
                setCatDraft({ label: '', color: CATEGORY_SWATCHES[0].color, bg: CATEGORY_SWATCHES[0].bg, isGoal: true });
              } catch {
                toast('Could not save category', { tone: 'error' });
              } finally {
                setSavingCat(false);
              }
            }}
            className="space-y-3 pt-2 border-t border-line/70"
          >
            <div className="text-xs font-medium text-muted">
              {catDraft.value ? 'Edit category' : 'New category'}
            </div>
            <div>
              <label className="label">Name</label>
              <input
                className="field"
                required
                value={catDraft.label}
                onChange={(e) => setCatDraft({ ...catDraft, label: e.target.value })}
                placeholder="e.g. Relationships, Travel, Faith"
              />
            </div>
            <div>
              <label className="label">Color</label>
              <div className="flex flex-wrap gap-2">
                {CATEGORY_SWATCHES.map((s) => {
                  const selected = catDraft.color === s.color;
                  return (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => setCatDraft({ ...catDraft, color: s.color, bg: s.bg })}
                      className={`w-7 h-7 rounded-full border-2 transition ${selected ? 'border-ink scale-110' : 'border-transparent opacity-80 hover:opacity-100'}`}
                      style={{ backgroundColor: s.color }}
                      title={s.label}
                    />
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              {catDraft.value && (
                <button
                  type="button"
                  onClick={() => setCatDraft({ label: '', color: CATEGORY_SWATCHES[0].color, bg: CATEGORY_SWATCHES[0].bg, isGoal: true })}
                  className="btn-secondary"
                  disabled={savingCat}
                >
                  Cancel edit
                </button>
              )}
              <button type="submit" className="btn-primary" disabled={savingCat}>
                {savingCat && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {savingCat ? 'Saving…' : catDraft.value ? 'Update category' : 'Add category'}
              </button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}
