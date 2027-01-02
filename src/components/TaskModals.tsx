import React, { useEffect, useRef, useState } from 'react';
import { Calendar, Check, ChevronDown, Edit3, ExternalLink, Loader2, MessageSquarePlus, Plus, Repeat, Share2, Sparkles, Target, Trash2 } from 'lucide-react';
import { Badge, CategoryPill, CheckCircle, Modal, PriorityFlag } from './ui';
import { ShareCardModal } from './ShareCardModal';
import { Select } from './Select';
import { DateField, TimeField } from './DateTimePickers';
import { catMeta, getCategories, label, PRIORITIES, TASK_STATUSES } from '@/lib/constants';
import { addDaysStr, fmtDate, fmtTime, hhmm, today, uid, weekdayOf } from '@/lib/dates';
import { suggestSubtasks } from '@/lib/goalPlan';
import type { ShareCardPayload } from '@/lib/shareCard';
import { findItem, subtasksOf } from '@/lib/items';
import { occurrenceUpsert, reflectionsFor, reschedule, setStatus } from '@/lib/actions';
import { REFLECTION_KINDS, reflectionKind } from '@/lib/prompts';
import { describeRule, FREQ_LABEL, type Freq } from '@/lib/recurrence';
import { api } from '@/lib/api';
import { commit, db, refresh, toast, useData, useSettings } from '@/lib/store';
import { ui, useUi } from '@/lib/ui';
import type { BatchOp, Row, TaskStatus } from '@/lib/types';

function alignToWeekdays(baseDate: string, days: number[]): string {
  if (!baseDate || days.length === 0) return baseDate;
  for (let offset = 0; offset < 7; offset++) {
    const candidate = addDaysStr(baseDate, offset);
    if (days.includes(weekdayOf(candidate))) return candidate;
  }
  return baseDate;
}

/* ------------------------------------------------------------------ */
/* 1. Fast Quick Add                                                   */
/* ------------------------------------------------------------------ */
export function QuickAddModal() {
  const defaults = useUi((s) => s.quickAdd);
  const data = useData();
  const settings = useSettings();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('personal');
  const [priority, setPriority] = useState('medium');
  const [dueDate, setDueDate] = useState(today());
  const [endDate, setEndDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [goalId, setGoalId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [isRec, setIsRec] = useState(false);
  const [freq, setFreq] = useState<Freq>('daily');
  const [weekdays, setWeekdays] = useState<number[]>([1, 3, 5]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!defaults) return;
    setTitle('');
    setCategory(defaults.category ?? 'personal');
    setPriority('medium');
    setDueDate(defaults.date ?? today());
    setEndDate('');
    setStartTime(defaults.start_time ?? '');
    setEndTime('');
    setGoalId(defaults.goal_id ?? '');
    setProjectId(defaults.project_id ?? '');
    setIsRec(false);
    setFreq('daily');
  }, [defaults]);

  if (!defaults) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      if (isRec && !defaults?.parent_id) {
        const activeDays = freq === 'weekly' || freq === 'custom' ? weekdays : freq === 'weekdays' ? [1, 2, 3, 4, 5] : [];
        const alignedStart = activeDays.length > 0 ? alignToWeekdays(dueDate || today(), activeDays) : dueDate || today();
        const row = await db.insert('recurring_tasks', {
          title: title.trim(),
          category,
          priority,
          start_date: alignedStart,
          end_date: endDate || null,
          start_time: startTime || null,
          end_time: endTime || null,
          freq,
          interval: 1,
          weekdays: activeDays,
          goal_id: goalId || null,
          project_id: projectId || null,
          active: true,
        });
        if (row) {
          toast('Recurring task created', { tone: 'success' });
          ui.closeQuickAdd();
        }
      } else {
        const row = await db.insert('tasks', {
          parent_id: defaults?.parent_id || null,
          title: title.trim(),
          category,
          priority,
          due_date: dueDate || null,
          start_time: startTime || null,
          end_time: endTime || null,
          goal_id: goalId || null,
          project_id: projectId || null,
          status: 'not_started',
        });
        if (row) {
          toast('Task added', { tone: 'success' });
          ui.closeQuickAdd();
        }
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={!!defaults} onClose={() => ui.closeQuickAdd()} title={defaults.parent_id ? 'New subtask' : 'Quick add task'}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <input
            className="field font-medium"
            required
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What needs to get done?"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Category</label>
            <Select value={category} onChange={setCategory} options={getCategories(settings?.customCategories).map((c) => ({ value: c.value, label: c.label }))} />
          </div>
          <div>
            <label className="label">Priority</label>
            <Select value={priority} onChange={setPriority} options={PRIORITIES} />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="label">{isRec ? 'Starts' : 'Due date'}</label>
            <DateField value={dueDate} onChange={setDueDate} />
          </div>
          <div className="grid grid-cols-2 sm:contents gap-3">
            <div>
              <label className="label">Start time</label>
              <TimeField value={startTime} onChange={setStartTime} />
            </div>
            <div>
              <label className="label">End time</label>
              <TimeField value={endTime} onChange={setEndTime} />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Goal</label>
            <Select
              value={goalId}
              onChange={setGoalId}
              options={[{ value: '', label: 'None' }, ...data.goals.filter((g) => g.status !== 'archived').map((g) => ({ value: g.id, label: g.title }))]}
            />
          </div>
          <div>
            <label className="label">Project</label>
            <Select
              value={projectId}
              onChange={setProjectId}
              options={[{ value: '', label: 'None' }, ...data.projects.map((p) => ({ value: p.id, label: p.name }))]}
            />
          </div>
        </div>

        {!defaults.parent_id && (
          <div className="pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={isRec}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsRec(checked);
                  if (checked && (freq === 'weekly' || freq === 'custom')) {
                    setDueDate((d) => alignToWeekdays(d, weekdays));
                  }
                }}
                className="rounded"
              />
              Repeat on a schedule
            </label>
            {isRec && (
              <div className="mt-2.5 p-3 rounded-xl bg-canvas border border-line space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="label">Frequency</label>
                    <Select
                      value={freq}
                      onChange={(v) => {
                        const next = v as Freq;
                        setFreq(next);
                        if (next === 'weekdays') setDueDate((d) => alignToWeekdays(d, [1, 2, 3, 4, 5]));
                        else if (next === 'weekly' || next === 'custom') setDueDate((d) => alignToWeekdays(d, weekdays));
                      }}
                      options={(Object.keys(FREQ_LABEL) as Freq[]).map((f) => ({ value: f, label: FREQ_LABEL[f] }))}
                    />
                  </div>
                  <div>
                    <label className="label">End date (optional)</label>
                    <DateField value={endDate} onChange={setEndDate} />
                  </div>
                </div>
                {(freq === 'weekly' || freq === 'custom') && (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap gap-1.5">
                      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => {
                            const nextDays = weekdays.includes(i) ? weekdays.filter((x) => x !== i) : [...weekdays, i];
                            setWeekdays(nextDays);
                            if (nextDays.length > 0) setDueDate((cur) => alignToWeekdays(cur, nextDays));
                          }}
                          className={`px-2.5 py-1 rounded-full text-xs border ${weekdays.includes(i) ? 'bg-ink text-surface border-ink' : 'bg-surface text-sub border-line'}`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-sub">Starts on {fmtDate(dueDate, 'EEE, d MMM yyyy')}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-line/60">
          <button type="button" onClick={() => ui.closeQuickAdd()} className="btn-secondary">Cancel</button>
          <button type="submit" disabled={busy} className="btn-primary">
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {busy ? 'Saving…' : 'Create task'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Full Task Editor                                                 */
/* ------------------------------------------------------------------ */
export function TaskEditorModal() {
  const task = useUi((s) => s.editTask);
  const data = useData();
  const settings = useSettings();
  const [form, setForm] = useState<Record<string, any>>({});
  const [linkInput, setLinkInput] = useState('');
  const [isRec, setIsRec] = useState(false);
  const [freq, setFreq] = useState<Freq>('daily');
  const [weekdays, setWeekdays] = useState<number[]>([1, 3, 5]);
  const [recEndDate, setRecEndDate] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!task) return;
    setForm({
      title: task.title ?? '',
      description: task.description ?? '',
      category: task.category ?? 'personal',
      priority: task.priority ?? 'medium',
      status: task.status ?? 'not_started',
      start_date: task.start_date ?? '',
      due_date: task.due_date ?? '',
      start_time: hhmm(task.start_time),
      end_time: hhmm(task.end_time),
      goal_id: task.goal_id ?? '',
      project_id: task.project_id ?? '',
      reminder_minutes: task.reminder_minutes ?? '',
      reflection_kind: task.reflection_kind ?? '',
      notes: task.notes ?? '',
      links: Array.isArray(task.links) ? task.links : [],
    });
    setLinkInput('');
    setIsRec(false);
    setFreq('daily');
    setWeekdays([1, 3, 5]);
    setRecEndDate('');
  }, [task]);

  if (!task) return null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!task) return;
    setBusy(true);
    try {
      if (isRec && !task.parent_id) {
        const activeDays = freq === 'weekly' || freq === 'custom' ? weekdays : freq === 'weekdays' ? [1, 2, 3, 4, 5] : [];
        const baseStart = form.start_date || form.due_date || today();
        const alignedStart = activeDays.length > 0 ? alignToWeekdays(baseStart, activeDays) : baseStart;
        const ok = await commit([
          {
            op: 'insert',
            table: 'recurring_tasks',
            data: {
              id: uid(),
              title: (form.title ?? '').trim(),
              description: form.description || null,
              category: form.category || 'personal',
              priority: form.priority || 'medium',
              start_date: alignedStart,
              end_date: recEndDate || null,
              start_time: form.start_time || null,
              end_time: form.end_time || null,
              freq,
              interval: 1,
              weekdays: activeDays,
              goal_id: form.goal_id || null,
              project_id: form.project_id || null,
              reflection_kind: form.reflection_kind || null,
              active: true,
            },
          },
          { op: 'delete', table: 'tasks', id: task.id },
        ]);
        if (ok) {
          toast('Converted to recurring task', { tone: 'success' });
          ui.closeTaskEditor();
        }
        return;
      }

      const ok = await db.update('tasks', task.id, {
        ...form,
        start_date: form.start_date || null,
        due_date: form.due_date || null,
        start_time: form.start_time || null,
        end_time: form.end_time || null,
        goal_id: form.goal_id || null,
        project_id: form.project_id || null,
        reminder_minutes: form.reminder_minutes === '' ? null : Number(form.reminder_minutes),
        reflection_kind: form.reflection_kind || null,
      });
      if (ok) {
        toast('Task updated', { tone: 'success' });
        ui.closeTaskEditor();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={!!task} onClose={() => ui.closeTaskEditor()} title="Edit task" wide>
      <form onSubmit={save} className="space-y-3.5">
        <div>
          <label className="label">Title</label>
          <input className="field font-medium" required value={form.title ?? ''} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </div>
        <div>
          <label className="label">Description</label>
          <textarea rows={2} className="field resize-none" value={form.description ?? ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="label">Category</label>
            <Select value={form.category ?? 'personal'} onChange={(v) => setForm({ ...form, category: v })} options={getCategories(settings?.customCategories).map((c) => ({ value: c.value, label: c.label }))} />
          </div>
          <div>
            <label className="label">Priority</label>
            <Select value={form.priority ?? 'medium'} onChange={(v) => setForm({ ...form, priority: v })} options={PRIORITIES} />
          </div>
          <div>
            <label className="label">Status</label>
            <Select value={form.status ?? 'not_started'} onChange={(v) => setForm({ ...form, status: v })} options={TASK_STATUSES} />
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div>
            <label className="label">Start date</label>
            <DateField value={form.start_date ?? ''} onChange={(v) => setForm({ ...form, start_date: v })} />
          </div>
          <div>
            <label className="label">Due date</label>
            <DateField value={form.due_date ?? ''} onChange={(v) => setForm({ ...form, due_date: v })} />
          </div>
          <div>
            <label className="label">Start time</label>
            <TimeField value={form.start_time ?? ''} onChange={(v) => setForm({ ...form, start_time: v })} />
          </div>
          <div>
            <label className="label">End time</label>
            <TimeField value={form.end_time ?? ''} onChange={(v) => setForm({ ...form, end_time: v })} />
          </div>
        </div>
        {!task.parent_id && (
          <div className="pt-0.5">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={isRec}
                onChange={(e) => setIsRec(e.target.checked)}
                className="rounded"
              />
              Repeat on a schedule
            </label>
            {isRec && (
              <div className="mt-2.5 p-3 rounded-xl bg-canvas border border-line space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="label">Frequency</label>
                    <Select
                      value={freq}
                      onChange={(v) => setFreq(v as Freq)}
                      options={(Object.keys(FREQ_LABEL) as Freq[]).map((f) => ({ value: f, label: FREQ_LABEL[f] }))}
                    />
                  </div>
                  <div>
                    <label className="label">End date (optional)</label>
                    <DateField value={recEndDate} onChange={setRecEndDate} />
                  </div>
                </div>
                {(freq === 'weekly' || freq === 'custom') && (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap gap-1.5">
                      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setWeekdays((w) => (w.includes(i) ? w.filter((x) => x !== i) : [...w, i]))}
                          className={`px-2.5 py-1 rounded-full text-xs border ${weekdays.includes(i) ? 'bg-ink text-surface border-ink' : 'bg-surface text-sub border-line'}`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-sub">
                      Starts on {fmtDate(alignToWeekdays(form.start_date || form.due_date || today(), weekdays), 'EEE, d MMM yyyy')}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="label">Associated goal</label>
            <Select value={form.goal_id ?? ''} onChange={(v) => setForm({ ...form, goal_id: v })} options={[{ value: '', label: 'None' }, ...data.goals.map((g) => ({ value: g.id, label: g.title }))]} />
          </div>
          <div>
            <label className="label">Associated project</label>
            <Select value={form.project_id ?? ''} onChange={(v) => setForm({ ...form, project_id: v })} options={[{ value: '', label: 'None' }, ...data.projects.map((p) => ({ value: p.id, label: p.name }))]} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="label">Reminder (mins before)</label>
            <input type="number" min={0} className="field" value={form.reminder_minutes ?? ''} onChange={(e) => setForm({ ...form, reminder_minutes: e.target.value })} placeholder="Default" />
          </div>
          <div>
            <label className="label">Reflection template</label>
            <Select value={form.reflection_kind ?? ''} onChange={(v) => setForm({ ...form, reflection_kind: v })} options={[{ value: '', label: 'Auto (from category)' }, ...REFLECTION_KINDS.map((k) => ({ value: k.value, label: k.label }))]} />
          </div>
        </div>
        <div>
          <label className="label">Links / attachments</label>
          <div className="flex gap-2 mb-2">
            <input className="field" value={linkInput} onChange={(e) => setLinkInput(e.target.value)} placeholder="https://…" />
            <button
              type="button"
              className="btn-secondary shrink-0"
              onClick={() => {
                if (!linkInput.trim()) return;
                setForm({ ...form, links: [...(form.links ?? []), linkInput.trim()] });
                setLinkInput('');
              }}
            >
              Add
            </button>
          </div>
          {(form.links ?? []).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {form.links.map((l: string, i: number) => (
                <span key={i} className="inline-flex items-center gap-1.5 text-xs bg-muted px-2.5 py-1 rounded-full">
                  <span className="truncate max-w-[200px]">{l}</span>
                  <button type="button" onClick={() => setForm({ ...form, links: form.links.filter((_: string, j: number) => j !== i) })} className="text-sub hover:text-ink">×</button>
                </span>
              ))}
            </div>
          )}
        </div>
        <div>
          <label className="label">Notes</label>
          <textarea rows={3} className="field resize-none" value={form.notes ?? ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-line/60">
          <button type="button" onClick={() => ui.closeTaskEditor()} className="btn-secondary">Cancel</button>
          <button type="submit" disabled={busy} className="btn-primary">
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Recurring Rule Editor                                            */
/* ------------------------------------------------------------------ */
export function RecurringEditorModal() {
  const rec = useUi((s) => s.editRecurring);
  const data = useData();
  const settings = useSettings();
  const [form, setForm] = useState<Record<string, any>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!rec) return;
    setForm({
      title: rec.title ?? '',
      description: rec.description ?? '',
      category: rec.category ?? 'personal',
      priority: rec.priority ?? 'medium',
      freq: rec.freq ?? 'daily',
      interval: rec.interval ?? 1,
      weekdays: Array.isArray(rec.weekdays) ? rec.weekdays : [],
      month_day: rec.month_day ?? '',
      start_date: rec.start_date ?? today(),
      end_date: rec.end_date ?? '',
      start_time: hhmm(rec.start_time),
      end_time: hhmm(rec.end_time),
      goal_id: rec.goal_id ?? '',
      active: rec.active !== false,
    });
  }, [rec]);

  if (!rec) return null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!rec) return;
    setBusy(true);
    try {
      const ok = await db.update('recurring_tasks', rec.id, {
        ...form,
        interval: Math.max(1, Number(form.interval) || 1),
        month_day: form.month_day === '' ? null : Number(form.month_day),
        end_date: form.end_date || null,
        start_time: form.start_time || null,
        end_time: form.end_time || null,
        goal_id: form.goal_id || null,
      });
      if (ok) {
        toast('Schedule updated', { tone: 'success' });
        ui.closeRecurringEditor();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={!!rec} onClose={() => ui.closeRecurringEditor()} title="Edit recurring schedule" wide>
      <form onSubmit={save} className="space-y-3.5">
        <div>
          <label className="label">Title</label>
          <input className="field font-medium" required value={form.title ?? ''} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </div>
        <div>
          <label className="label">Description</label>
          <textarea rows={2} className="field resize-none" value={form.description ?? ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="label">Category</label>
            <Select value={form.category ?? 'personal'} onChange={(v) => setForm({ ...form, category: v })} options={getCategories(settings?.customCategories).map((c) => ({ value: c.value, label: c.label }))} />
          </div>
          <div>
            <label className="label">Frequency</label>
            <Select value={form.freq ?? 'daily'} onChange={(v) => setForm({ ...form, freq: v })} options={(Object.keys(FREQ_LABEL) as Freq[]).map((f) => ({ value: f, label: FREQ_LABEL[f] }))} />
          </div>
          <div>
            <label className="label">Priority</label>
            <Select value={form.priority ?? 'medium'} onChange={(v) => setForm({ ...form, priority: v })} options={PRIORITIES} />
          </div>
        </div>
        {(form.freq === 'weekly' || form.freq === 'custom') && (
          <div>
            <label className="label">Days of week</label>
            <div className="flex flex-wrap gap-1.5">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => {
                const days: number[] = form.weekdays ?? [];
                const active = days.includes(i);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setForm({ ...form, weekdays: active ? days.filter((x) => x !== i) : [...days, i] })}
                    className={`px-3 py-1 rounded-full text-xs border transition ${active ? 'bg-ink text-surface border-ink' : 'bg-canvas text-sub border-line hover:text-ink'}`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div>
            <label className="label">Start date</label>
            <DateField value={form.start_date ?? ''} onChange={(v) => setForm({ ...form, start_date: v })} />
          </div>
          <div>
            <label className="label">End date</label>
            <DateField value={form.end_date ?? ''} onChange={(v) => setForm({ ...form, end_date: v })} />
          </div>
          <div>
            <label className="label">Start time</label>
            <TimeField value={form.start_time ?? ''} onChange={(v) => setForm({ ...form, start_time: v })} />
          </div>
          <div>
            <label className="label">End time</label>
            <TimeField value={form.end_time ?? ''} onChange={(v) => setForm({ ...form, end_time: v })} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="label">Goal</label>
            <Select value={form.goal_id ?? ''} onChange={(v) => setForm({ ...form, goal_id: v })} options={[{ value: '', label: 'None' }, ...data.goals.map((g) => ({ value: g.id, label: g.title }))]} />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
              <input type="checkbox" checked={!!form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
              Active schedule
            </label>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-line/60">
          <button type="button" onClick={() => ui.closeRecurringEditor()} className="btn-secondary">Cancel</button>
          <button type="submit" disabled={busy} className="btn-primary">
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {busy ? 'Saving…' : 'Save schedule'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Item Detail Sheet (Task or Occurrence)                           */
/* ------------------------------------------------------------------ */
export function ItemDetailModal() {
  const key = useUi((s) => s.itemKey);
  const data = useData();
  const item = key ? findItem(data, key) : null;
  const [reschedDate, setReschedDate] = useState('');
  const [moving, setMoving] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [subTitle, setSubTitle] = useState('');
  const [addingSub, setAddingSub] = useState(false);
  const [breaking, setBreaking] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsRef = useRef<HTMLDivElement>(null);
  const [sharePayload, setSharePayload] = useState<ShareCardPayload | null>(null);

  useEffect(() => {
    if (item) setReschedDate(item.date);
    setSubTitle('');
    setMoving(false);
    setStatusBusy(false);
    setAddingSub(false);
    setActionsOpen(false);
  }, [key]);

  useEffect(() => {
    if (!actionsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (actionsRef.current && !actionsRef.current.contains(e.target as Node)) setActionsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setActionsOpen(false);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [actionsOpen]);

  if (!key || !item) return null;

  const goal = item.goalId ? data.goals.find((g) => g.id === item.goalId) : null;
  const project = item.projectId ? data.projects.find((p) => p.id === item.projectId) : null;
  const subs = item.kind === 'task' ? subtasksOf(data, item.task!.id) : [];
  const refls = reflectionsFor(item);
  const links: string[] = item.kind === 'task' && Array.isArray(item.task?.links) ? item.task!.links : [];

  async function addSub(e: React.FormEvent) {
    e.preventDefault();
    if (!subTitle.trim() || item?.kind !== 'task' || addingSub) return;
    setAddingSub(true);
    try {
      const ok = await db.insert('tasks', {
        parent_id: item.task!.id,
        title: subTitle.trim(),
        category: item.category,
        priority: 'medium',
        status: 'not_started',
      });
      if (ok) setSubTitle('');
    } finally {
      setAddingSub(false);
    }
  }

  return (
    <Modal open={!!key} onClose={() => ui.closeItem()} title={item.title} subtitle={item.kind === 'occurrence' ? `Recurring · ${describeRule(item.rec!)}` : 'Task'} wide>
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <CategoryPill category={item.category} />
            <PriorityFlag priority={item.priority} showLabel />
            {goal && goal.title.trim().toLowerCase() !== catMeta(item.category).label.toLowerCase() && (
              <Badge tone="dark">
                <Target className="w-3 h-3" /> {goal.title}
              </Badge>
            )}
            {project && <Badge>{project.name}</Badge>}
          </div>
          {(item.date || item.startTime) && (
            <div className="flex items-center gap-1.5 text-xs text-sub sm:ml-auto shrink-0">
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span>
                {item.date ? fmtDate(item.date, 'EEE, d MMM yyyy') : ''}
                {item.date && item.startTime ? ' · ' : ''}
                {item.startTime ? `${fmtTime(item.startTime)}${item.endTime ? ` – ${fmtTime(item.endTime)}` : ''}` : ''}
              </span>
            </div>
          )}
        </div>

        {(item.task?.description || item.rec?.description) && (
          <p className="text-sm text-sub bg-canvas rounded-2xl p-3 border border-line/60">
            {item.task?.description || item.rec?.description}
          </p>
        )}

        {/* Status & Reschedule */}
        <div className="grid sm:grid-cols-2 gap-3 p-3 rounded-2xl bg-canvas border border-line/60">
          <div>
            <label className="label">Status</label>
            <Select
              value={item.status}
              onChange={async (v) => {
                if (statusBusy) return;
                const next = v as TaskStatus;
                if (next === 'completed') {
                  ui.openReflection(item.key, { completing: true });
                } else {
                  setStatusBusy(true);
                  try {
                    await setStatus(item, next);
                  } finally {
                    setStatusBusy(false);
                  }
                }
              }}
              options={TASK_STATUSES}
            />
          </div>
          <div>
            <label className="label">Reschedule date</label>
            <div className="flex gap-2">
              <DateField value={reschedDate} onChange={setReschedDate} />
              <button
                type="button"
                disabled={moving || !reschedDate || reschedDate === item.date}
                className="btn-secondary shrink-0"
                onClick={async () => {
                  if (!reschedDate || reschedDate === item.date || moving) return;
                  setMoving(true);
                  try {
                    const ok = await reschedule(item, reschedDate);
                    if (ok) toast('Rescheduled', { tone: 'success' });
                  } finally {
                    setMoving(false);
                  }
                }}
              >
                {moving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {moving ? 'Moving…' : 'Move'}
              </button>
            </div>
          </div>
        </div>

        {/* Subtasks (one-off tasks) */}
        {item.kind === 'task' && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <p className="label mb-0">Subtasks ({subs.filter((s) => s.status === 'completed').length}/{subs.length})</p>
              <button
                type="button"
                disabled={breaking}
                onClick={async () => {
                  if (breaking) return;
                  setBreaking(true);
                  try {
                    const steps = suggestSubtasks(item.title, item.category);
                    const ops: BatchOp[] = steps.map((title) => ({
                      op: 'insert',
                      table: 'tasks',
                      data: {
                        id: uid(),
                        parent_id: item.task!.id,
                        title,
                        category: item.category,
                        priority: 'medium',
                        status: 'not_started',
                      },
                    }));
                    await api.batch(ops);
                    await refresh();
                    toast(`Added ${steps.length} subtasks`, { tone: 'success' });
                  } finally {
                    setBreaking(false);
                  }
                }}
                className="btn-ghost text-xs"
              >
                {breaking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Auto-break
              </button>
            </div>
            <div className="space-y-1.5 mb-2">
              {subs.map((st) => {
                const done = st.status === 'completed';
                return (
                  <div key={st.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-canvas border border-line/60">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle
                        size="sm"
                        checked={done}
                        category={item.category}
                        onClick={() => db.update('tasks', st.id, { status: done ? 'not_started' : 'completed' })}
                      />
                      <span className={`text-xs truncate ${done ? 'line-through text-sub' : 'text-ink'}`}>{st.title}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        ui.askConfirm({
                          title: 'Delete subtask?',
                          message: `Are you sure you want to remove "${st.title}"?`,
                          onConfirm: async () => {
                            await db.remove('tasks', st.id);
                          },
                        })
                      }
                      className="text-faint hover:text-rose-600 text-xs"
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
            <form onSubmit={addSub} className="flex gap-2">
              <input className="field" value={subTitle} onChange={(e) => setSubTitle(e.target.value)} placeholder="Add a subtask…" />
              <button type="submit" disabled={addingSub || !subTitle.trim()} className="btn-secondary shrink-0">
                {addingSub ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                {addingSub ? 'Adding…' : 'Add'}
              </button>
            </form>
          </div>
        )}

        {/* Links & Notes */}
        {links.length > 0 && (
          <div>
            <p className="label">Links</p>
            <div className="flex flex-wrap gap-2">
              {links.map((l, i) => (
                <a key={i} href={l} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-ink underline bg-muted px-2.5 py-1 rounded-full">
                  <ExternalLink className="w-3 h-3" /> {l}
                </a>
              ))}
            </div>
          </div>
        )}
        {item.task?.notes && (
          <div>
            <p className="label">Notes</p>
            <p className="text-xs text-ink whitespace-pre-wrap bg-canvas rounded-xl p-3 border border-line/60">{item.task.notes}</p>
          </div>
        )}

        {/* Reflections */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="label mb-0">Reflections ({refls.length})</p>
            <button type="button" onClick={() => ui.openReflection(item.key)} className="btn-ghost text-xs">
              <MessageSquarePlus className="w-3.5 h-3.5" /> Add reflection
            </button>
          </div>
          {refls.length === 0 ? (
            <p className="text-xs text-sub">No reflections recorded for this item yet.</p>
          ) : (
            <div className="space-y-2">
              {refls.map((r: Row) => {
                const meta = reflectionKind(r.kind);
                return (
                  <div key={r.id} className="p-3 rounded-2xl bg-canvas border border-line/60 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-ink">{meta.label} · {fmtDate(r.entry_date, 'd MMM yyyy')}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button type="button" onClick={() => ui.openReflection(item.key, { reflectionId: r.id })} className="text-xs text-sub hover:text-ink underline">
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            ui.askConfirm({
                              title: 'Delete reflection?',
                              message: `Are you sure you want to delete "${r.title || 'this reflection'}"?`,
                              onConfirm: async () => {
                                await db.remove('reflections', r.id);
                                toast('Reflection deleted');
                              },
                            })
                          }
                          className="text-xs text-rose-600 hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    {meta.prompts.map((p) =>
                      r.answers?.[p.key] ? (
                        <div key={p.key} className="text-xs">
                          <span className="text-sub">{p.label}: </span>
                          <span className="text-ink">{String(r.answers[p.key])}</span>
                        </div>
                      ) : null,
                    )}
                    {r.note && <p className="text-xs text-sub pt-1 border-t border-line/50">{r.note.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}</p>}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between gap-2 pt-3 border-t border-line/60">
          <div ref={actionsRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setActionsOpen((o) => !o)}
              className="btn-secondary text-xs"
              aria-expanded={actionsOpen}
            >
              Actions <ChevronDown className={`w-3.5 h-3.5 transition-transform ${actionsOpen ? 'rotate-180' : ''}`} />
            </button>
            {actionsOpen && (
              <div className="absolute left-0 bottom-11 z-40 w-44 rounded-2xl bg-surface border border-line shadow-float p-1.5 space-y-0.5">
                {item.kind === 'task' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActionsOpen(false);
                      ui.closeItem();
                      ui.openTaskEditor(item.task!);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-ink hover:bg-muted transition text-left"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActionsOpen(false);
                      ui.closeItem();
                      ui.openRecurringEditor(item.rec!);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-ink hover:bg-muted transition text-left"
                  >
                    <Repeat className="w-3.5 h-3.5" /> Edit rule
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActionsOpen(false);
                    setSharePayload({
                      kind: 'task',
                      badge: item.status === 'completed' ? 'Task completed' : 'Task',
                      title: item.title,
                      subtitle: item.date ? `Scheduled: ${fmtDate(item.date, 'EEE, d MMM yyyy')}` : 'Unscheduled',
                      stats: [
                        { label: 'Category', value: item.category },
                        { label: 'Priority', value: label(PRIORITIES, item.priority) },
                        ...(subs.length > 0
                          ? [{ label: 'Subtasks', value: `${subs.filter((s) => s.status === 'completed').length}/${subs.length}` }]
                          : []),
                      ],
                      bullets: subs.map((s) => `${s.status === 'completed' ? '✓' : '○'} ${s.title}`),
                      textFallback: `${item.title}${item.date ? ` · Due ${fmtDate(item.date, 'EEE, d MMM yyyy')}` : ''}${subs.length ? `\nSubtasks:\n${subs.map((s) => `- [${s.status === 'completed' ? 'x' : ' '}] ${s.title}`).join('\n')}` : ''}`,
                    });
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-ink hover:bg-muted transition text-left"
                >
                  <Share2 className="w-3.5 h-3.5" /> Share
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionsOpen(false);
                    if (item.kind === 'task') {
                      ui.askConfirm({
                        title: 'Delete task?',
                        message: `Are you sure you want to delete "${item.title}"?`,
                        onConfirm: async () => {
                          await db.remove('tasks', item.task!.id);
                          ui.closeItem();
                          toast('Task deleted');
                        },
                      });
                    } else {
                      const dayLabel = item.date ? fmtDate(item.date, 'EEE, d MMM') : 'this day';
                      ui.askConfirm({
                        title: 'Delete recurring task?',
                        message: `Delete "${item.title}" for ${dayLabel} only, or delete the entire recurring series?`,
                        altLabel: 'This day only',
                        onAlt: async () => {
                          await commit([occurrenceUpsert(item, { status: 'cancelled' }).op]);
                          ui.closeItem();
                          toast('Removed for this day');
                        },
                        confirmLabel: 'Delete all',
                        onConfirm: async () => {
                          await db.remove('recurring_tasks', item.rec!.id);
                          ui.closeItem();
                          toast('Recurring rule deleted');
                        },
                      });
                    }
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-rose-600 hover:bg-muted transition text-left"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            )}
          </div>
          {item.status !== 'completed' && (
            <button type="button" onClick={() => ui.openReflection(item.key, { completing: true })} className="btn-primary flex-1 sm:flex-initial justify-center text-xs">
              <Check className="w-3.5 h-3.5" /> Complete & reflect
            </button>
          )}
        </div>
      </div>
      <ShareCardModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </Modal>
  );
}
