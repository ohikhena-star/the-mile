import { appStore, commit, toast } from './store';
import { nowIso, today, uid } from './dates';
import { agenda } from './items';
import { reflectionKind } from './prompts';
import { ui } from './ui';
import type { AgendaItem, BatchOp, Row, TaskStatus } from './types';

/** Returns the occurrence row id (existing or new) and the upsert op that materialises it. */
export function occurrenceUpsert(item: AgendaItem, patch: Partial<Row> = {}): { id: string; op: BatchOp } {
  const existing =
    appStore.get().data.task_occurrences.find((o) => o.recurring_id === item.rec!.id && o.occurrence_date === item.occurrenceDate) ??
    item.occ;
  const id = existing?.id ?? uid();
  return {
    id,
    op: {
      op: 'upsert',
      table: 'task_occurrences',
      data: {
        id,
        recurring_id: item.rec!.id,
        occurrence_date: item.occurrenceDate!,
        scheduled_date: existing?.scheduled_date ?? item.date,
        status: existing?.status ?? item.status,
        ...patch,
      },
    },
  };
}

export function statusOps(item: AgendaItem, status: TaskStatus): BatchOp[] {
  const completed_at = status === 'completed' ? nowIso() : null;
  if (item.kind === 'task') return [{ op: 'update', table: 'tasks', id: item.task!.id, data: { status, completed_at } }];
  const ops: BatchOp[] = [occurrenceUpsert(item, { status, completed_at }).op];
  const habitId = item.rec?.habit_id;
  if (habitId && (status === 'completed' || item.status === 'completed')) {
    ops.push({ op: 'upsert', table: 'habit_logs', data: { id: uid(), habit_id: habitId, log_date: item.date, done: status === 'completed' } });
  }
  return ops;
}

export const setStatus = async (item: AgendaItem, status: TaskStatus) => {
  const ok = await commit(statusOps(item, status));
  if (ok && status === 'completed') {
    const t = today();
    const list = agenda(appStore.get().data, t, t, { includeBlocks: false });
    const doneCount = list.filter((i) => i.status === 'completed').length;
    ui.showCelebration({ title: item.title, doneCount, totalCount: Math.max(doneCount, list.length) });
  }
  return ok;
};

export async function reschedule(item: AgendaItem, date: string, times?: { start_time?: string | null; end_time?: string | null }) {
  let ok = false;
  if (item.kind === 'task') {
    const t = item.task!;
    const data: Partial<Row> = { due_date: date, ...times };
    if (t.start_date && t.start_date > date) data.start_date = date;
    if (!t.due_date && t.start_date) data.start_date = date;
    if (t.status === 'deferred') data.status = 'not_started';
    ok = await commit([{ op: 'update', table: 'tasks', id: t.id, data }]);
  } else {
    const patch: Partial<Row> = { scheduled_date: date, ...times };
    if (item.status === 'deferred') patch.status = 'not_started';
    ok = await commit([occurrenceUpsert(item, patch).op]);
  }
  if (!ok) toast('Could not reschedule — try again', { tone: 'error' });
  return ok;
}

/** Moves a set of unfinished items to a target date (never marks them complete). */
export async function rollOver(items: AgendaItem[], date: string) {
  if (items.length === 0) return true;
  const ops: BatchOp[] = [];
  for (const item of items) {
    const clearTime = item.date === date ? { start_time: null, end_time: null } : {};
    if (item.kind === 'task') {
      ops.push({
        op: 'update',
        table: 'tasks',
        id: item.task!.id,
        data: {
          due_date: date,
          ...(item.task!.start_date && item.task!.start_date > date ? { start_date: date } : {}),
          ...clearTime,
        },
      });
    } else {
      ops.push(occurrenceUpsert(item, { scheduled_date: date, ...clearTime }).op);
    }
  }
  const ok = await commit(ops);
  if (ok) toast(`Moved ${items.length} item${items.length === 1 ? '' : 's'}`, { tone: 'success' });
  else toast('Could not move tasks — try again', { tone: 'error' });
  return ok;
}

export async function saveReflection(
  item: AgendaItem | null,
  input: { kind: string; answers: Record<string, unknown>; note?: string; title?: string; entryDate?: string; existingId?: string },
) {
  const ops: BatchOp[] = [];
  let occurrenceId: string | null = null;
  if (item?.kind === 'occurrence') {
    const u = occurrenceUpsert(item);
    occurrenceId = u.id;
    ops.push(u.op);
  }
  const entryDate = input.entryDate ?? item?.date ?? today();
  const row: Row = {
    id: input.existingId ?? uid(),
    kind: input.kind,
    title: input.title ?? item?.title ?? 'Reflection',
    entry_date: entryDate,
    answers: input.answers,
    note: input.note ?? null,
    task_id: item?.kind === 'task' ? item.task!.id : null,
    occurrence_id: occurrenceId,
    recurring_id: item?.rec?.id ?? null,
    goal_id: item?.goalId ?? null,
  };
  if (input.existingId) {
    ops.push({ op: 'update', table: 'reflections', id: input.existingId, data: { title: row.title, answers: input.answers, note: row.note, kind: row.kind } });
  } else {
    ops.push({ op: 'insert', table: 'reflections', data: row });
    const meta = reflectionKind(input.kind);
    const contacted = Number(input.answers.contacted ?? 0);
    if (meta.logsOutreach && contacted > 0) {
      ops.push({
        op: 'insert',
        table: 'outreach_activities',
        data: { id: uid(), activity_date: entryDate, type: meta.logsOutreach, count: contacted, responses: Number(input.answers.responses ?? 0) || 0, notes: `From reflection: ${row.title}` },
      });
    }
  }
  const ok = await commit(ops);
  if (ok) toast(input.existingId ? 'Reflection updated' : 'Reflection saved', { tone: 'success' });
  return ok;
}

export function reflectionsFor(item: AgendaItem): Row[] {
  const refl = appStore.get().data.reflections;
  if (item.kind === 'task') return refl.filter((r) => r.task_id === item.task!.id);
  const occId = item.occ?.id;
  return refl.filter((r) => (occId && r.occurrence_id === occId) || (r.recurring_id === item.rec!.id && r.entry_date === item.date && !r.occurrence_id));
}

export async function duplicateTask(task: Row) {
  const data = appStore.get().data;
  const newId = uid();
  const strip = ({ id, created_at, updated_at, completed_at, user_id, ...rest }: Row) => rest;
  const ops: BatchOp[] = [{ op: 'insert', table: 'tasks', data: { ...strip(task), id: newId, title: `${task.title} (copy)`, status: 'not_started', completed_at: null } as Row }];
  for (const st of data.tasks.filter((t) => t.parent_id === task.id)) {
    ops.push({ op: 'insert', table: 'tasks', data: { ...strip(st), id: uid(), parent_id: newId, status: 'not_started', completed_at: null } as Row });
  }
  const ok = await commit(ops);
  if (ok) toast('Task duplicated', { tone: 'success' });
  return ok ? newId : null;
}
