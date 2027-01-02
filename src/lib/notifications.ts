import { addDaysStr, daysInMonthOf, fmtDate, fmtTime, timeToMinutes, today } from './dates';
import { agenda, isOpen } from './items';
import { habitLogMap, habitScheduled } from './stats';
import type { Data, Settings } from './types';

let audioCtx: AudioContext | null = null;

export function unlockReminderAudio() {
  if (typeof window === 'undefined') return;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => undefined);
}

export function playReminderChime() {
  try {
    unlockReminderAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const notes = [1046.5, 1318.5]; // C6 -> E6 gentle chime
    notes.forEach((freq, idx) => {
      const osc = audioCtx!.createOscillator();
      const gain = audioCtx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.36);
      osc.connect(gain);
      gain.connect(audioCtx!.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.38);
    });
  } catch {
    /* ignore */
  }
}

export interface AppNotification {
  id: string;
  kind: 'task' | 'deadline' | 'habit' | 'grant' | 'clinic' | 'event' | 'review';
  title: string;
  detail: string;
  route: string;
  urgent?: boolean;
}

export function computeNotifications(data: Data, settings: Settings): AppNotification[] {
  const r = settings.reminders;
  if (!r?.enabled) return [];
  const dismissed = new Set(settings.dismissedNotifications ?? []);
  const t = today();
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const out: AppNotification[] = [];

  // 1. Upcoming & almost-due timed tasks today
  if (r.tasks) {
    const lead = r.leadMinutes || 15;
    for (const item of agenda(data, t, t)) {
      if (!isOpen(item.status)) continue;
      if (item.startTime) {
        const m = timeToMinutes(item.startTime);
        if (m !== null && m >= nowMin && m - nowMin <= lead) {
          const minsLeft = m - nowMin;
          out.push({
            id: `task:${item.key}:${t}`,
            kind: 'task',
            title: minsLeft === 0 ? `Starting now: ${item.title}` : `Starting soon: ${item.title}`,
            detail:
              minsLeft === 0
                ? `Scheduled for ${fmtTime(item.startTime)} — time to dive in.`
                : `Starts in ${minsLeft} min (${fmtTime(item.startTime)}) — get ready.`,
            route: '/tasks',
            urgent: true,
          });
        }
      }
      if (item.endTime) {
        const endM = timeToMinutes(item.endTime);
        if (endM !== null && endM >= nowMin && endM - nowMin <= lead) {
          const minsLeft = endM - nowMin;
          out.push({
            id: `ending:${item.key}:${t}`,
            kind: 'task',
            title: `Almost due: ${item.title}`,
            detail:
              minsLeft === 0
                ? `Scheduled to wrap up at ${fmtTime(item.endTime)} — still open in case you forgot.`
                : `${minsLeft} min left (ends ${fmtTime(item.endTime)}) — quick nudge in case you forgot.`,
            route: '/tasks',
            urgent: true,
          });
        }
      }
    }
  }

  // 2. Task deadlines within deadlineDays
  if (r.deadlines) {
    const horizon = addDaysStr(t, r.deadlineDays || 3);
    for (const task of data.tasks) {
      if (task.parent_id || !isOpen(task.status) || !task.due_date) continue;
      if (task.due_date >= t && task.due_date <= horizon) {
        out.push({
          id: `deadline:${task.id}:${task.due_date}`,
          kind: 'deadline',
          title: task.due_date === t ? `Due today: ${task.title}` : `Coming up: ${task.title}`,
          detail:
            task.due_date === t
              ? task.end_time
                ? `Due by ${fmtTime(task.end_time)} — still open on your list.`
                : 'Still open today — quick nudge in case you forgot.'
              : `Due ${fmtDate(task.due_date)} — stay ahead of it.`,
          route: '/tasks',
          urgent: task.due_date === t,
        });
      }
    }
  }

  // 3. Recurring habits due today (after habitTime, or gentle reminder)
  if (r.habits) {
    const habitMin = timeToMinutes(r.habitTime || '20:00') ?? 1200;
    if (nowMin >= habitMin) {
      const pending = data.habits.filter((h) => !h.archived && habitScheduled(h, t) && !habitLogMap(data, h.id).has(t));
      if (pending.length) {
        out.push({
          id: `habits:${t}`,
          kind: 'habit',
          title: `Keep your streak alive (${pending.length} left)`,
          detail: pending.map((h) => h.name).join(', '),
          route: '/habits',
        });
      }
    }
  }

  // 4. Grant deadlines within 7 days
  if (r.grants) {
    const horizon = addDaysStr(t, 7);
    for (const g of data.grants) {
      if (!g.deadline || ['submitted', 'approved', 'rejected'].includes(g.status)) continue;
      if (g.deadline >= t && g.deadline <= horizon) {
        out.push({
          id: `grant:${g.id}:${g.deadline}`,
          kind: 'grant',
          title: `Grant deadline: ${g.name}`,
          detail: g.deadline === t ? 'Closes today' : `Closes ${fmtDate(g.deadline)}`,
          route: '/omeu?tab=grants',
          urgent: g.deadline === t,
        });
      }
    }
  }

  // 5. Product Clinics within 14 days
  if (r.clinics) {
    const horizon = addDaysStr(t, 14);
    for (const c of data.product_clinics) {
      if (!c.event_date || c.status === 'completed') continue;
      if (c.event_date >= t && c.event_date <= horizon) {
        out.push({
          id: `clinic:${c.id}:${c.event_date}`,
          kind: 'clinic',
          title: `${c.title} coming up`,
          detail: fmtDate(c.event_date),
          route: '/omeu?tab=clinics',
        });
      }
    }
  }

  // 6. Calendar / Networking events within 3 days
  if (r.events) {
    const horizon = addDaysStr(t, 3);
    for (const ev of data.calendar_events) {
      if (ev.event_date >= t && ev.event_date <= horizon) {
        out.push({
          id: `event:${ev.id}:${ev.event_date}`,
          kind: 'event',
          title: ev.title,
          detail: ev.event_date === t ? 'Today' : fmtDate(ev.event_date),
          route: '/calendar',
        });
      }
    }
    for (const ne of data.networking_events) {
      if (ne.event_date && ne.event_date >= t && ne.event_date <= horizon && ne.registration_status !== 'skipped') {
        out.push({
          id: `net:${ne.id}:${ne.event_date}`,
          kind: 'event',
          title: `Event: ${ne.name}`,
          detail: fmtDate(ne.event_date),
          route: '/omeu?tab=networking',
        });
      }
    }
  }

  // 7. Monthly & Quarterly reviews (last 2 days of month / quarter)
  if (r.reviews) {
    const y = Number(t.slice(0, 4));
    const m = Number(t.slice(5, 7));
    const d = Number(t.slice(8, 10));
    const dim = daysInMonthOf(y, m);
    if (d >= dim - 1) {
      const monthPrefix = t.slice(0, 7);
      const hasMonthly = data.journal_entries.some((j) => j.kind === 'monthly' && j.period_date.startsWith(monthPrefix));
      if (!hasMonthly) {
        out.push({
          id: `review:monthly:${monthPrefix}`,
          kind: 'review',
          title: 'Monthly review due',
          detail: 'Reflect on your month and business progress',
          route: '/journal?kind=monthly',
        });
      }
      if ([3, 6, 9, 12].includes(m)) {
        const q = m / 3;
        const hasQ = data.journal_entries.some((j) => j.kind === 'quarterly' && j.period_date.startsWith(`${y}-`) && Math.ceil(Number(j.period_date.slice(5, 7)) / 3) === q);
        if (!hasQ) {
          out.push({
            id: `review:quarterly:${y}-Q${q}`,
            kind: 'review',
            title: `Q${q} quarterly review due`,
            detail: 'Comprehensive review across all life areas',
            route: '/journal?kind=quarterly',
          });
        }
      }
    }
  }

  return out.filter((n) => !dismissed.has(n.id));
}
