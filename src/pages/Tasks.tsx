import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowUp, CalendarClock, CheckSquare, Loader2, Plus, Repeat, Search, Share2 } from 'lucide-react';
import { AgendaRow } from '@/components/AgendaRow';
import { TimeGroupedAgenda } from '@/components/TimeGroupedAgenda';
import { Select } from '@/components/Select';
import { Badge, CategoryPill, EmptyState, PageHeader, Tabs } from '@/components/ui';
import { getCategories, PRIORITIES, TASK_STATUSES } from '@/lib/constants';
import { addDaysStr, fmtDate, fmtTime, today } from '@/lib/dates';
import { agenda, fromTask, isOpen, missedRecurring, overdueTasks, unscheduledTasks } from '@/lib/items';
import { rollOver } from '@/lib/actions';
import { describeRule } from '@/lib/recurrence';
import { db, toast, useData, useSettings } from '@/lib/store';
import { ui } from '@/lib/ui';

export function Tasks() {
  const data = useData();
  const settings = useSettings();
  const [params, setParams] = useSearchParams();
  const initialTab = (params.get('tab') as 'today' | 'upcoming' | 'overdue' | 'all' | 'recurring') || 'today';
  const [tab, setTab] = useState<'today' | 'upcoming' | 'overdue' | 'all' | 'recurring'>(initialTab);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [prio, setPrio] = useState('all');
  const [status, setStatus] = useState('all');
  const [quickTitle, setQuickTitle] = useState('');
  const [addingQuick, setAddingQuick] = useState(false);

  const t = today();

  async function addQuick(e: React.FormEvent) {
    e.preventDefault();
    if (!quickTitle.trim() || addingQuick) return;
    setAddingQuick(true);
    try {
      const row = await db.insert('tasks', {
        title: quickTitle.trim(),
        category: cat !== 'all' ? cat : 'personal',
        priority: prio !== 'all' ? prio : 'medium',
        due_date: tab === 'upcoming' ? addDaysStr(t, 1) : t,
        status: 'not_started',
      });
      if (row) {
        setQuickTitle('');
        toast('Task added', { tone: 'success' });
      }
    } finally {
      setAddingQuick(false);
    }
  }
  const todayList = useMemo(() => agenda(data, t, t), [data, t]);
  const upcomingList = useMemo(() => agenda(data, addDaysStr(t, 1), addDaysStr(t, 14)), [data, t]);
  const overdue = useMemo(() => overdueTasks(data, t), [data, t]);
  const missedRec = useMemo(() => missedRecurring(data, 7, t), [data, t]);
  const allTasks = useMemo(
    () =>
      data.tasks
        .filter((x) => !x.parent_id)
        .map(fromTask)
        .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999')),
    [data.tasks],
  );
  const unscheduled = useMemo(() => unscheduledTasks(data), [data]);

  function filter<T extends { title: string; category: string; priority: string; status: string }>(items: T[]): T[] {
    const query = q.trim().toLowerCase();
    return items.filter(
      (i) =>
        (!query || i.title.toLowerCase().includes(query)) &&
        (cat === 'all' || i.category === cat) &&
        (prio === 'all' || i.priority === prio) &&
        (status === 'all' || i.status === status),
    );
  }

  function changeTab(v: typeof tab) {
    setTab(v);
    setParams(v === 'today' ? {} : { tab: v });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tasks"
        subtitle="Manage daily tasks, recurring routines, subtasks and reflections"
        actions={
          <div className="flex items-center gap-2">
            {todayList.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const done = todayList.filter((i) => i.status === 'completed').length;
                  ui.openShare({
                    kind: 'task',
                    badge: fmtDate(t, 'EEE, d MMM'),
                    title: "Today's Tasks",
                    subtitle: `${done} of ${todayList.length} completed`,
                    stats: [
                      { label: 'Total', value: `${todayList.length}` },
                      { label: 'Done', value: `${done}` },
                      { label: 'Left', value: `${todayList.length - done}` },
                    ],
                    bullets: todayList.map((i) => `${i.status === 'completed' ? '✓' : '○'} ${i.title}`),
                    textFallback: `Today (${done}/${todayList.length} done)\n` + todayList.map((i) => `- [${i.status === 'completed' ? 'x' : ' '}] ${i.title}`).join('\n'),
                  });
                }}
                className="btn-secondary text-xs"
              >
                <Share2 className="w-3.5 h-3.5" /> Share day
              </button>
            )}
            <button type="button" onClick={() => ui.openQuickAdd({ date: t })} className="btn-primary hidden md:inline-flex">
              <Plus className="w-4 h-4" /> New task
            </button>
          </div>
        }
      />

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <Tabs
          value={tab}
          onChange={changeTab}
          options={[
            { value: 'today', label: 'Today', count: todayList.filter((i) => isOpen(i.status)).length },
            { value: 'upcoming', label: 'Upcoming', count: upcomingList.filter((i) => isOpen(i.status)).length },
            { value: 'overdue', label: 'Overdue', count: overdue.length + missedRec.length },
            { value: 'all', label: 'All', count: allTasks.length },
            { value: 'recurring', label: 'Recurring', count: data.recurring_tasks.length },
          ]}
        />
      </div>

      {/* Instant 1-line task capture bar (no form modal needed) */}
      {tab !== 'recurring' && (
        <form onSubmit={addQuick} className="flex items-center gap-2 p-1.5 pl-4 rounded-2xl bg-surface border border-line shadow-card">
          <input
            className="flex-1 bg-transparent text-base sm:text-sm text-ink placeholder:text-faint focus:outline-none min-w-0"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            enterKeyHint="done"
            placeholder="Write a new task…"
          />
          <button
            type="submit"
            disabled={!quickTitle.trim() || addingQuick}
            aria-label="Add task"
            className="w-8 h-8 rounded-xl bg-ink text-surface flex items-center justify-center shrink-0 disabled:opacity-30 transition"
          >
            {addingQuick ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUp className="w-4 h-4" />}
          </button>
        </form>
      )}

      {/* Filters */}
      {tab !== 'recurring' && (
        <div className="card p-3 flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-sub absolute left-3 top-1/2 -translate-y-1/2" />
            <input type="search" enterKeyHint="search" className="field pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tasks…" />
          </div>
          <div className="grid grid-cols-3 sm:flex items-center gap-1.5 sm:gap-2">
            <Select
              value={cat}
              onChange={setCat}
              className="!px-2 sm:!px-3 text-[11px] sm:text-sm sm:min-w-[140px]"
              options={[{ value: 'all', label: 'Type' }, ...getCategories(settings?.customCategories).map((c) => ({ value: c.value, label: c.label }))]}
            />
            <Select
              value={prio}
              onChange={setPrio}
              className="!px-2 sm:!px-3 text-[11px] sm:text-sm sm:min-w-[120px]"
              options={[{ value: 'all', label: 'Priority' }, ...PRIORITIES]}
            />
            <Select
              value={status}
              onChange={setStatus}
              className="!px-2 sm:!px-3 text-[11px] sm:text-sm sm:min-w-[130px]"
              options={[{ value: 'all', label: 'Status' }, ...TASK_STATUSES]}
            />
          </div>
        </div>
      )}

      {/* Today */}
      {tab === 'today' && (
        <div className="space-y-2">
          {filter(todayList).length === 0 ? (
            <EmptyState icon={<CheckSquare className="w-5 h-5" />} title="Nothing matching for today" action={<button onClick={() => ui.openQuickAdd({ date: t })} className="btn-primary text-xs">Add a task</button>} />
          ) : (
            <TimeGroupedAgenda items={filter(todayList)} />
          )}
        </div>
      )}

      {/* Upcoming */}
      {tab === 'upcoming' && (
        <div className="space-y-2">
          {filter(upcomingList).length === 0 ? (
            <EmptyState icon={<CalendarClock className="w-5 h-5" />} title="No upcoming tasks in the next 14 days" />
          ) : (
            filter(upcomingList).map((item) => <AgendaRow key={item.key} item={item} showDate />)
          )}
        </div>
      )}

      {/* Overdue & Missed Recurring */}
      {tab === 'overdue' && (
        <div className="space-y-5">
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Overdue tasks ({overdue.length})</h2>
              {overdue.length > 0 && (
                <button type="button" onClick={() => rollOver(overdue, t)} className="btn-secondary text-xs">
                  Move all to today
                </button>
              )}
            </div>
            {filter(overdue).length === 0 ? (
              <EmptyState variant="tasks" title="No overdue tasks" hint="You’re up to date on all scheduled tasks." />
            ) : (
              <div className="space-y-2">{filter(overdue).map((item) => <AgendaRow key={item.key} item={item} showDate />)}</div>
            )}
          </section>

          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-ink">Unfinished recurring ({missedRec.length})</h2>
                <p className="text-xs text-sub">Missed recurring tasks from the last 7 days.</p>
              </div>
              {missedRec.length > 0 && (
                <button type="button" onClick={() => rollOver(missedRec, t)} className="btn-secondary text-xs shrink-0">
                  Move all to today
                </button>
              )}
            </div>
            {filter(missedRec).length === 0 ? (
              <EmptyState variant="tasks" title="No missed recurring tasks" hint="Missed recurring items from the past 7 days appear here." />
            ) : (
              <div className="space-y-2">{filter(missedRec).map((item) => <AgendaRow key={item.key} item={item} showDate />)}</div>
            )}
          </section>
        </div>
      )}

      {/* All tasks */}
      {tab === 'all' && (
        <div className="space-y-4">
          {unscheduled.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-sub uppercase tracking-wider">Unscheduled ({unscheduled.length})</p>
              {filter(unscheduled).map((item) => <AgendaRow key={item.key} item={item} />)}
            </div>
          )}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-sub uppercase tracking-wider">Scheduled & completed</p>
            {filter(allTasks.filter((i) => i.date)).length === 0 ? (
              <EmptyState title="No tasks found" />
            ) : (
              filter(allTasks.filter((i) => i.date)).map((item) => <AgendaRow key={item.key} item={item} showDate />)
            )}
          </div>
        </div>
      )}

      {/* Recurring Rules */}
      {tab === 'recurring' && (
        <div className="space-y-2.5">
          {data.recurring_tasks.map((r) => (
            <div key={r.id} className="card p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Repeat className="w-3.5 h-3.5 text-sub" />
                  <span className="text-sm font-semibold text-ink">{r.title}</span>
                  <CategoryPill category={r.category} small />
                  {!r.active && <Badge tone="warn">Paused</Badge>}
                  {r.is_block && <Badge>Work block</Badge>}
                </div>
                <p className="text-xs text-sub">
                  {describeRule(r)}
                  {r.start_time && ` · ${fmtTime(r.start_time)}${r.end_time ? `–${fmtTime(r.end_time)}` : ''}`}
                  {r.start_date > t && ` · Starts ${r.start_date}`}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button type="button" onClick={() => ui.openRecurringEditor(r)} className="btn-secondary text-xs">
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => db.update('recurring_tasks', r.id, { active: !r.active })}
                  className="btn-ghost text-xs"
                >
                  {r.active ? 'Pause' : 'Resume'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    ui.askConfirm({
                      title: 'Delete recurring rule?',
                      message: `Are you sure you want to delete "${r.title}"?`,
                      onConfirm: async () => {
                        await db.remove('recurring_tasks', r.id);
                        toast('Recurring rule deleted');
                      },
                    })
                  }
                  className="btn-ghost text-xs text-rose-600"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
