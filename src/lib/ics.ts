import type { AgendaItem } from './types';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function toIcsUtc(d: Date) {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
}

function escapeIcs(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/**
 * Downloads a standard .ics calendar event with a VALARM reminder so iOS/Android/Desktop
 * calendar apps notify the user even when The Mile is closed.
 */
export function downloadReminderIcs(item: AgendaItem, leadMinutes = 15) {
  const dateStr = item.date || new Date().toISOString().slice(0, 10);
  const timeStr = item.startTime || '09:00';
  const [hh, mm] = timeStr.split(':').map(Number);
  const [y, m, d] = dateStr.split('-').map(Number);

  const start = new Date(y, (m || 1) - 1, d || 1, hh || 9, mm || 0, 0);
  const end = new Date(start.getTime() + 30 * 60_000);
  const uid = `${item.key.replace(/[^a-zA-Z0-9_-]/g, '')}@the-mile`;
  const triggerMin = Math.max(5, Math.min(120, Math.round(leadMinutes)));

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//The Mile//2027 Personal OS//EN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${toIcsUtc(new Date())}`,
    `DTSTART:${toIcsUtc(start)}`,
    `DTEND:${toIcsUtc(end)}`,
    `SUMMARY:${escapeIcs(item.title)}`,
    `DESCRIPTION:${escapeIcs(`Reminder from The Mile (${item.category})`)}`,
    'BEGIN:VALARM',
    `TRIGGER:-PT${triggerMin}M`,
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcs(item.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'reminder'}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
