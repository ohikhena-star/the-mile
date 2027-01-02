import { expand } from './recurrence';
import { addDaysStr, timeToMinutes, today } from './dates';
import type { AgendaItem, Data, Row, TaskStatus } from './types';

const OPEN: TaskStatus[] = ['not_started', 'in_progress'];
export const isOpen = (s: string) => OPEN.includes(s as TaskStatus);
export const taskDate = (t: Row): string | null => t.due_date ?? t.start_date ?? null;

function fromTask(t: Row): AgendaItem {
  return {
    key: `t:${t.id}`,
    kind: 'task',
    title: t.title,
    date: taskDate(t) ?? '',
    startTime: t.start_time ?? null,
    endTime: t.end_time ?? null,
    status: t.status,
    category: t.category,
    priority: t.priority,
    isBlock: false,
    goalId: t.goal_id ?? null,
    projectId: t.project_id ?? null,
    reflectionKind: t.reflection_kind ?? null,
    task: t,
  };
}

export function fromOccurrence(rec: Row, occurrenceDate: string, occ?: Row): AgendaItem {
  return {
    key: `r:${rec.id}:${occurrenceDate}`,
    kind: 'occurrence',
    title: rec.title,
    date: occ?.scheduled_date ?? occurrenceDate,
    occurrenceDate,
    startTime: occ?.start_time ?? rec.start_time ?? null,
    endTime: occ?.end_time ?? rec.end_time ?? null,
    status: (occ?.status ?? 'not_started') as TaskStatus,
    category: rec.category,
    priority: rec.priority,
    isBlock: !!rec.is_block,
    goalId: rec.goal_id ?? null,
    projectId: rec.project_id ?? null,
    reflectionKind: rec.reflection_kind ?? null,
    rec,
    occ,
  };
}

/**
 * All agenda items whose scheduled date falls in [from, to].
 * Recurring items are virtual until touched; a materialised occurrence row
 * (unique per rule + date) always wins, so no duplicates are ever produced.
 */
export function agenda(data: Data, from: string, to: string, opts: { includeBlocks?: boolean } = {}): AgendaItem[] {
  const items: AgendaItem[] = [];
  for (const t of data.tasks) {
    if (t.parent_id) continue;
    const d = taskDate(t);
    if (d && d >= from && d <= to) items.push(fromTask(t));
  }
  const occByKey = new Map<string, Row>();
  for (const o of data.task_occurrences) occByKey.set(`${o.recurring_id}:${o.occurrence_date}`, o);
  const recById = new Map(data.recurring_tasks.map((r) => [r.id, r]));
  const seen = new Set<string>();
  for (const rec of data.recurring_tasks) {
    if (rec.is_block && !opts.includeBlocks) continue;
    for (const d of expand(rec, from, to)) {
      const occ = occByKey.get(`${rec.id}:${d}`);
      if (occ?.status === 'cancelled') continue;
      const item = fromOccurrence(rec, d, occ);
      seen.add(item.key);
      if (item.date >= from && item.date <= to) items.push(item);
    }
  }
  // occurrences moved INTO this range from outside it (or whose rule has since changed)
  for (const o of data.task_occurrences) {
    const key = `r:${o.recurring_id}:${o.occurrence_date}`;
    if (seen.has(key)) continue;
    if (o.status === 'cancelled') continue;
    if (o.scheduled_date < from || o.scheduled_date > to) continue;
    const rec = recById.get(o.recurring_id);
    if (!rec || (rec.is_block && !opts.includeBlocks)) continue;
    items.push(fromOccurrence(rec, o.occurrence_date, o));
  }
  return sortItems(items);
}

export function sortItems(items: AgendaItem[]) {
  const prio: Record<string, number> = { high: 0, medium: 1, low: 2 };
  return items.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (timeToMinutes(a.startTime) ?? 9999) - (timeToMinutes(b.startTime) ?? 9999) ||
      (prio[a.priority] ?? 1) - (prio[b.priority] ?? 1) ||
      a.title.localeCompare(b.title),
  );
}

function isPastTimeOnRef(item: { date: string; startTime: string | null; endTime: string | null }, ref: string): boolean {
  if (item.date !== ref || ref !== today()) return false;
  const dueTime = item.endTime ?? item.startTime;
  if (!dueTime) return false;
  const dueMin = timeToMinutes(dueTime);
  if (dueMin === null) return false;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return dueMin < nowMin;
}

/** One-off tasks past their date or past their scheduled time today that are still open. */
export function overdueTasks(data: Data, ref = today()): AgendaItem[] {
  return sortItems(
    data.tasks
      .filter((t) => !t.parent_id && isOpen(t.status))
      .map(fromTask)
      .filter((item) => item.date && (item.date < ref || isPastTimeOnRef(item, ref))),
  );
}

/** Recurring occurrences in the last `days` days (or past their time today) that were never completed. */
export function missedRecurring(data: Data, days = 7, ref = today()): AgendaItem[] {
  const from = addDaysStr(ref, -days);
  return agenda(data, from, ref).filter(
    (i) => i.kind === 'occurrence' && isOpen(i.status) && (i.date < ref || isPastTimeOnRef(i, ref)),
  );
}

export const unscheduledTasks = (data: Data) =>
  data.tasks.filter((t) => !t.parent_id && !taskDate(t) && isOpen(t.status)).map(fromTask);

export const subtasksOf = (data: Data, taskId: string) =>
  data.tasks.filter((t) => t.parent_id === taskId).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || (a.created_at ?? '').localeCompare(b.created_at ?? ''));

/** Find an agenda item again by key (after data changes). */
export function findItem(data: Data, key: string): AgendaItem | null {
  if (key.startsWith('t:')) {
    const t = data.tasks.find((x) => x.id === key.slice(2));
    return t ? fromTask(t) : null;
  }
  const [, recId, date] = key.split(':');
  const rec = data.recurring_tasks.find((r) => r.id === recId);
  if (!rec) return null;
  const occ = data.task_occurrences.find((o) => o.recurring_id === recId && o.occurrence_date === date);
  return fromOccurrence(rec, date, occ);
}

export { fromTask };
