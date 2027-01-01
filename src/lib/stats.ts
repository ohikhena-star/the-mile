import { addDaysStr, monthRange, rangeDays, today, weekdayOf } from './dates';
import { agenda } from './items';
import type { Data, Row, Settings } from './types';

/* ---------------- Habits ---------------- */
export function habitScheduled(h: Row, date: string): boolean {
  if (h.start_date && date < h.start_date) return false;
  const days: number[] = Array.isArray(h.target_days) && h.target_days.length ? h.target_days : [0, 1, 2, 3, 4, 5, 6];
  return days.includes(weekdayOf(date));
}

export function habitLogMap(data: Data, habitId: string) {
  const m = new Map<string, Row>();
  for (const l of data.habit_logs) if (l.habit_id === habitId && l.done) m.set(l.log_date, l);
  return m;
}

export function habitStats(data: Data, h: Row, from: string, to: string) {
  const end = to > today() ? today() : to;
  const logs = habitLogMap(data, h.id);
  let scheduled = 0;
  let done = 0;
  if (from <= end) {
    for (const d of rangeDays(from, end)) {
      if (!habitScheduled(h, d)) continue;
      scheduled++;
      if (logs.has(d)) done++;
    }
  }
  return { scheduled, done, pct: scheduled ? Math.round((done / scheduled) * 100) : 0 };
}

/** Current streak counts scheduled days only; an unfinished today does not break it. */
export function habitStreaks(data: Data, h: Row) {
  const logs = habitLogMap(data, h.id);
  const t = today();
  let current = 0;
  let d = logs.has(t) ? t : addDaysStr(t, -1);
  let guard = 0;
  while (guard++ < 800) {
    if (h.start_date && d < h.start_date) break;
    if (habitScheduled(h, d)) {
      if (logs.has(d)) current++;
      else break;
    }
    d = addDaysStr(d, -1);
  }
  let best = 0;
  let run = 0;
  const dates = [...logs.keys()].sort();
  if (dates.length) {
    for (const day of rangeDays(dates[0], t)) {
      if (!habitScheduled(h, day)) continue;
      if (logs.has(day)) best = Math.max(best, ++run);
      else if (day !== t) run = 0;
    }
  }
  return { current, best, total: logs.size };
}

/* ---------------- Finance ---------------- */
export const signed = (tx: Row) => (tx.type === 'deposit' ? 1 : -1) * Number(tx.amount);

export function savingsTotals(data: Data, opts: { accountId?: string; goalId?: string | null; from?: string; to?: string } = {}) {
  let deposits = 0;
  let withdrawals = 0;
  for (const tx of data.savings_transactions) {
    if (opts.accountId && tx.account_id !== opts.accountId) continue;
    if (opts.goalId !== undefined && (tx.goal_id ?? null) !== opts.goalId) continue;
    if (opts.from && tx.tx_date < opts.from) continue;
    if (opts.to && tx.tx_date > opts.to) continue;
    if (tx.type === 'deposit') deposits += Number(tx.amount);
    else withdrawals += Number(tx.amount);
  }
  return { deposits, withdrawals, net: deposits - withdrawals };
}

export function monthlySavings(data: Data, year: number) {
  return Array.from({ length: 12 }, (_, i) => {
    const r = monthRange(year, i + 1);
    return { month: i + 1, ...savingsTotals(data, { from: r.from, to: r.to }) };
  });
}

export function annualSavingsProgress(data: Data, settings: Settings) {
  const year = settings.year ?? 2027;
  const { net } = savingsTotals(data, { from: `${year}-01-01`, to: `${year}-12-31` });
  const target = settings.savings?.annual ?? 840000;
  return { net, target, pct: target ? Math.max(0, Math.min(100, Math.round((net / target) * 100))) : 0 };
}

/* ---------------- Goals ---------------- */
export function descendantIds(data: Data, goalId: string): string[] {
  const out = [goalId];
  for (let i = 0; i < out.length; i++) for (const g of data.goals) if (g.parent_id === out[i]) out.push(g.id);
  return out;
}

export function goalMilestones(data: Data, goalId: string, includeChildren = true) {
  const ids = includeChildren ? new Set(descendantIds(data, goalId)) : new Set([goalId]);
  return data.goal_milestones.filter((m) => ids.has(m.goal_id)).sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? '') || a.sort - b.sort);
}

export function goalProgress(data: Data, goal: Row, settings: Settings): { pct: number; detail: string } {
  if (goal.status === 'completed') return { pct: 100, detail: 'Marked complete' };
  switch (goal.progress_mode) {
    case 'milestones': {
      const ms = goalMilestones(data, goal.id);
      if (!ms.length) return { pct: goal.progress ?? 0, detail: 'No milestones yet' };
      const done = ms.filter((m) => m.done).length;
      return { pct: Math.round((done / ms.length) * 100), detail: `${done}/${ms.length} milestones` };
    }
    case 'habit': {
      const ids = new Set(descendantIds(data, goal.id));
      const habits = data.habits.filter((h) => h.goal_id && ids.has(h.goal_id));
      if (!habits.length) return { pct: goal.progress ?? 0, detail: 'No linked habit' };
      let s = 0;
      let d = 0;
      for (const h of habits) {
        const st = habitStats(data, h, h.start_date ?? goal.start_date ?? `${settings.year}-01-01`, goal.target_date ?? today());
        s += st.scheduled;
        d += st.done;
      }
      if (!s) return { pct: 0, detail: 'Not started yet' };
      return { pct: Math.round((d / s) * 100), detail: `${d}/${s} days consistent` };
    }
    case 'savings': {
      const p = annualSavingsProgress(data, settings);
      return { pct: p.pct, detail: `₦${p.net.toLocaleString()} of ₦${p.target.toLocaleString()}` };
    }
    default:
      return { pct: goal.progress ?? 0, detail: 'Manual' };
  }
}

/* ---------------- Tasks ---------------- */
export function completion(data: Data, from: string, to: string) {
  const items = agenda(data, from, to).filter((i) => i.status !== 'cancelled');
  const done = items.filter((i) => i.status === 'completed').length;
  return { total: items.length, done, pct: items.length ? Math.round((done / items.length) * 100) : 0 };
}

/* ---------------- Business ---------------- */
export function outreachTotals(data: Data, from: string, to: string) {
  const byType: Record<string, number> = {};
  let responses = 0;
  for (const a of data.outreach_activities) {
    if (a.activity_date < from || a.activity_date > to) continue;
    byType[a.type] = (byType[a.type] ?? 0) + Number(a.count || 0);
    responses += Number(a.responses || 0);
  }
  const total = Object.values(byType).reduce((s, n) => s + n, 0);
  return { byType, total, responses };
}

export function revenueTotal(data: Data, from: string, to: string) {
  return data.revenue_entries.filter((r) => r.entry_date >= from && r.entry_date <= to).reduce((s, r) => s + Number(r.amount), 0);
}

export function pct(n: number, d: number) {
  return d ? Math.round((n / d) * 100) : 0;
}
