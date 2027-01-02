import React, { useMemo, useState } from 'react';
import { Share2 } from 'lucide-react';
import { AgendaRow } from '@/components/AgendaRow';
import { DesktopUtilities } from '@/components/Layout';
import { WeekStrip } from '@/components/WeekStrip';
import { Tabs } from '@/components/ui';
import { fmtDate, today } from '@/lib/dates';
import { agenda, isOpen, missedRecurring, overdueTasks } from '@/lib/items';
import { rollOver } from '@/lib/actions';
import { useData, useUser } from '@/lib/store';
import { ui } from '@/lib/ui';

export function Dashboard() {
  const user = useUser();
  const data = useData();
  const t = today();
  const [selectedDay, setSelectedDay] = useState(t);
  const [taskTab, setTaskTab] = useState<'todo' | 'done' | 'overdue'>('todo');

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const todayAll = useMemo(() => agenda(data, selectedDay, selectedDay, { includeBlocks: false }), [data, selectedDay]);
  const todayPending = todayAll.filter((i) => isOpen(i.status));
  const todayDone = todayAll.filter((i) => i.status === 'completed');
  const overdue = useMemo(() => [...overdueTasks(data, t), ...missedRecurring(data, 7, t)], [data, t]);

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      {/* Greeting */}
      <section className="flex items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-xs text-sub font-medium">{fmtDate(t, 'EEEE, d MMMM')}</p>
          <p className="text-base sm:text-xl font-semibold tracking-tight text-ink">
            {greeting},{' '}
            {user?.name?.includes(',')
              ? user.name.split(',')[1]?.trim().split(/\s+/)[0] || user.name
              : user?.name?.trim().split(/\s+/)[0]}
          </p>
        </div>
        <DesktopUtilities />
      </section>

      {/* 7-day Week Strip */}
      <WeekStrip selected={selectedDay} onSelect={setSelectedDay} />

      {/* Today's Tasks Card */}
      <section className="card p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0 flex-1">
            <Tabs
              value={taskTab}
              onChange={setTaskTab}
              options={[
                { value: 'todo', label: 'To do', count: todayPending.length },
                { value: 'done', label: 'Completed', count: todayDone.length },
                { value: 'overdue', label: 'Overdue', count: overdue.length },
              ]}
            />
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {todayAll.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  ui.openShare({
                    kind: 'task',
                    badge: fmtDate(selectedDay, 'EEE, d MMM'),
                    title: selectedDay === t ? "Today's Tasks" : `Tasks · ${fmtDate(selectedDay, 'd MMM')}`,
                    subtitle: `${todayDone.length} of ${todayAll.length} completed`,
                    stats: [
                      { label: 'Total', value: `${todayAll.length}` },
                      { label: 'Done', value: `${todayDone.length}` },
                      { label: 'Left', value: `${todayPending.length}` },
                    ],
                    bullets: todayAll.map((i) => `${i.status === 'completed' ? '✓' : '○'} ${i.title}`),
                    textFallback: `${fmtDate(selectedDay, 'EEE, d MMM yyyy')} (${todayDone.length}/${todayAll.length} done)\n` + todayAll.map((i) => `- [${i.status === 'completed' ? 'x' : ' '}] ${i.title}`).join('\n'),
                  })
                }
                className="btn-ghost text-xs"
                title="Share day's tasks as image / PDF"
                aria-label="Share day's tasks"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button type="button" onClick={() => ui.openQuickAdd({ date: selectedDay })} className="btn-ghost text-xs shrink-0">
              + Add
            </button>
          </div>
        </div>

        {taskTab === 'todo' && (
          todayPending.length === 0 ? (
            <p className="text-xs text-sub py-6 text-center">No pending tasks for {selectedDay === t ? 'today' : fmtDate(selectedDay, 'd MMM')}.</p>
          ) : (
            <div className="space-y-2">{todayPending.map((item) => <AgendaRow key={item.key} item={item} />)}</div>
          )
        )}

        {taskTab === 'done' && (
          todayDone.length === 0 ? (
            <p className="text-xs text-sub py-6 text-center">No completed tasks yet for this day.</p>
          ) : (
            <div className="space-y-2">{todayDone.map((item) => <AgendaRow key={item.key} item={item} />)}</div>
          )
        )}

        {taskTab === 'overdue' && (
          overdue.length === 0 ? (
            <p className="text-xs text-sub py-6 text-center">Zero overdue tasks.</p>
          ) : (
            <div className="space-y-2.5">
              <div className="flex justify-end">
                <button type="button" onClick={() => rollOver(overdue, t)} className="btn-secondary text-xs">
                  Move all to today
                </button>
              </div>
              <div className="space-y-2">{overdue.map((item) => <AgendaRow key={item.key} item={item} showDate />)}</div>
            </div>
          )
        )}
      </section>
    </div>
  );
}
