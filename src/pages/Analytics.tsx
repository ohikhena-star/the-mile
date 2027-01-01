import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader, ProgressBar, Tabs } from '@/components/ui';
import { naira } from '@/lib/constants';
import { MONTHS, addDaysStr, monthRange, quarterRange, today, weekStart } from '@/lib/dates';
import {
  completion,
  goalProgress,
  habitStats,
  monthlySavings,
  outreachTotals,
  pct,
  revenueTotal,
} from '@/lib/stats';
import { useData, useSettings } from '@/lib/store';

export function Analytics() {
  const data = useData();
  const settings = useSettings();
  const [scope, setScope] = useState<'months' | 'quarters'>('months');
  const year = settings?.year ?? 2027;
  const t = today();

  const activeGoals = data.goals.filter((g) => g.status !== 'archived');
  const goalAvg = activeGoals.length
    ? Math.round(activeGoals.reduce((s, g) => s + goalProgress(data, g, settings).pct, 0) / activeGoals.length)
    : 0;
  const totalMilestones = data.goal_milestones.length;
  const doneMilestones = data.goal_milestones.filter((m) => m.done).length;

  const totalLeads = data.leads.length;
  const wonLeads = data.leads.filter((l) => l.status === 'won').length;
  const leadConv = pct(wonLeads, totalLeads);

  // Monthly comparison series (all 12 months of 2027)
  const monthlySeries = useMemo(() => {
    const sav = monthlySavings(data, year);
    return MONTHS.map((name, idx) => {
      const m1 = idx + 1;
      const r = monthRange(year, m1);
      const tc = completion(data, r.from, r.to);
      const out = outreachTotals(data, r.from, r.to);
      const rev = revenueTotal(data, r.from, r.to);
      const published = data.content_items.filter((c) => {
        const d = c.published_at || c.publish_date;
        return c.status === 'published' && d && d >= r.from && d <= r.to;
      }).length;
      const activeHabits = data.habits.filter((h) => !h.archived && (!h.start_date || h.start_date <= r.to));
      const habitPct =
        r.from > t || !activeHabits.length
          ? 0
          : Math.round(activeHabits.reduce((s, h) => s + habitStats(data, h, r.from, r.to).pct, 0) / activeHabits.length);
      return {
        label: name.slice(0, 3),
        tasksPct: tc.pct,
        tasksDone: tc.done,
        habitsPct: habitPct,
        savings: sav[idx].net,
        outreach: out.total,
        revenue: rev,
        content: published,
      };
    });
  }, [data, year, t]);

  // Quarterly comparison series
  const quarterlySeries = useMemo(() => {
    const qs = [...data.quarters].sort((a, b) => a.quarter - b.quarter);
    return [1, 2, 3, 4].map((q) => {
      const r = quarterRange(year, q);
      const qRow = qs.find((x) => x.quarter === q);
      const ms = data.goal_milestones.filter((m) => m.quarter_id === qRow?.id);
      const msDone = ms.filter((m) => m.done).length;
      const tc = completion(data, r.from, r.to);
      const out = outreachTotals(data, r.from, r.to);
      const rev = revenueTotal(data, r.from, r.to);
      const sav = monthlySavings(data, year).slice((q - 1) * 3, q * 3).reduce((s, x) => s + x.net, 0);
      const published = data.content_items.filter((c) => {
        const d = c.published_at || c.publish_date;
        return c.status === 'published' && d && d >= r.from && d <= r.to;
      }).length;
      return {
        label: `Q${q}`,
        milestonesPct: pct(msDone, ms.length),
        tasksPct: tc.pct,
        savings: sav,
        outreach: out.total,
        revenue: rev,
        content: published,
      };
    });
  }, [data, year]);

  // Weekly productivity (last 8 weeks)
  const weeklySeries = useMemo(() => {
    const curW = weekStart(t);
    return Array.from({ length: 8 }, (_, idx) => {
      const from = addDaysStr(curW, (idx - 7) * 7);
      const to = addDaysStr(from, 6);
      const c = completion(data, from, to);
      return { label: from.slice(5), done: c.done, pct: c.pct };
    });
  }, [data, t]);

  const series: Record<string, string | number>[] = scope === 'months' ? monthlySeries : quarterlySeries;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics & Reporting"
        subtitle="Calculated strictly from your recorded tasks, habits, savings, outreach, content and revenue"
        actions={
          <Tabs
            value={scope}
            onChange={setScope}
            options={[
              { value: 'months', label: 'Monthly comparison' },
              { value: 'quarters', label: 'Quarterly comparison' },
            ]}
          />
        }
      />

      {/* Top KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card p-4">
          <p className="text-xs text-sub">Annual goal progress</p>
          <p className="text-xl font-semibold mt-1">{goalAvg}%</p>
          <ProgressBar value={goalAvg} className="mt-2 h-1.5" />
        </div>
        <div className="card p-4">
          <p className="text-xs text-sub">Quarterly milestones</p>
          <p className="text-xl font-semibold mt-1">{doneMilestones}/{totalMilestones}</p>
          <ProgressBar value={pct(doneMilestones, totalMilestones)} className="mt-2 h-1.5" />
        </div>
        <div className="card p-4">
          <p className="text-xs text-sub">Lead conversion</p>
          <p className="text-xl font-semibold mt-1">{leadConv}%</p>
          <p className="text-[11px] text-sub mt-1">{wonLeads} won of {totalLeads} leads</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-sub">2027 business revenue</p>
          <p className="text-xl font-semibold mt-1">{naira(revenueTotal(data, `${year}-01-01`, `${year}-12-31`))}</p>
          <p className="text-[11px] text-sub mt-1">{data.revenue_entries.length} recorded entries</p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="card p-5">
          <h2 className="text-sm font-semibold mb-4">Task completion (%)</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e2dc" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b6a66' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#6b6a66' }} />
                <Tooltip />
                <Bar dataKey="tasksPct" name="Completion %" fill="#18181b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="text-sm font-semibold mb-4">Savings progress (₦)</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e2dc" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b6a66' }} />
                <YAxis tick={{ fontSize: 11, fill: '#6b6a66' }} />
                <Tooltip formatter={(v: any) => naira(Number(v))} />
                <Bar dataKey="savings" name="Net savings" fill="#16845b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="text-sm font-semibold mb-4">Outreach activity & content published</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e2dc" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b6a66' }} />
                <YAxis tick={{ fontSize: 11, fill: '#6b6a66' }} />
                <Tooltip />
                <Line type="monotone" dataKey="outreach" name="Outreach" stroke="#2f5bd3" strokeWidth={2} />
                <Line type="monotone" dataKey="content" name="Published content" stroke="#b0468f" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="text-sm font-semibold mb-4">Weekly productivity (8-week window)</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e2dc" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b6a66' }} />
                <YAxis tick={{ fontSize: 11, fill: '#6b6a66' }} />
                <Tooltip />
                <Bar dataKey="done" name="Tasks completed" fill="#52525b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Quarterly Milestones Breakdown */}
      <div className="card p-5 space-y-3">
        <h2 className="text-sm font-semibold">Quarterly milestones & habit consistency</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {quarterlySeries.map((q) => (
            <div key={q.label} className="p-3.5 rounded-2xl bg-canvas border border-line/60 space-y-1.5">
              <div className="flex justify-between text-xs font-semibold">
                <span>{q.label}</span>
                <span>{q.milestonesPct}% milestones</span>
              </div>
              <ProgressBar value={q.milestonesPct} className="h-1.5" />
              <p className="text-[11px] text-sub">Revenue: {naira(q.revenue)} · Savings: {naira(q.savings)}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
