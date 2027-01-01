import { daysInMonthOf, diffDays, parseDate, rangeDays, weekStart, weekdayOf } from './dates';
import type { Row } from './types';

export type Freq = 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'quarterly' | 'custom';

export const FREQ_LABEL: Record<Freq, string> = {
  daily: 'Daily',
  weekdays: 'Weekdays (Mon–Fri)',
  weekly: 'Weekly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  custom: 'Custom',
};

const monthIndex = (s: string) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7)) - 1;

function monthlyMatch(rule: Row, date: string, stepMonths: number): boolean {
  const start = rule.start_date as string;
  const diff = monthIndex(date) - monthIndex(start);
  if (diff < 0 || diff % stepMonths !== 0) return false;
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  const dim = daysInMonthOf(y, m);
  let target = rule.month_day == null ? Number(start.slice(8, 10)) : Number(rule.month_day);
  if (target === -1 || target > dim) target = dim;
  return Number(date.slice(8, 10)) === target;
}

/** Does a recurring definition produce an occurrence on this date? */
export function occursOn(rule: Row, date: string): boolean {
  if (!rule.active) return false;
  if (date < rule.start_date) return false;
  if (rule.end_date && date > rule.end_date) return false;
  const interval = Math.max(1, Number(rule.interval) || 1);
  const wd = weekdayOf(date);
  const days: number[] = Array.isArray(rule.weekdays) ? rule.weekdays : [];
  switch (rule.freq as Freq) {
    case 'daily':
      return diffDays(date, rule.start_date) % interval === 0;
    case 'weekdays':
      return wd >= 1 && wd <= 5;
    case 'weekly':
    case 'custom': {
      if (rule.freq === 'custom' && days.length === 0) return diffDays(date, rule.start_date) % interval === 0;
      const set = days.length ? days : [weekdayOf(rule.start_date)];
      if (!set.includes(wd)) return false;
      const weeks = Math.floor(diffDays(weekStart(date), weekStart(rule.start_date)) / 7);
      return weeks % interval === 0;
    }
    case 'monthly':
      return monthlyMatch(rule, date, interval);
    case 'quarterly':
      return monthlyMatch(rule, date, interval * 3);
    default:
      return false;
  }
}

export function expand(rule: Row, from: string, to: string): string[] {
  const start = rule.start_date > from ? rule.start_date : from;
  const end = rule.end_date && rule.end_date < to ? rule.end_date : to;
  if (start > end) return [];
  return rangeDays(start, end).filter((d) => occursOn(rule, d));
}

export function describeRule(rule: Row): string {
  const interval = Math.max(1, Number(rule.interval) || 1);
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const days = (Array.isArray(rule.weekdays) ? rule.weekdays : []).slice().sort().map((d: number) => names[d]).join(', ');
  const md = rule.month_day === -1 ? 'last day' : rule.month_day ? `day ${rule.month_day}` : `day ${parseDate(rule.start_date).getDate()}`;
  switch (rule.freq as Freq) {
    case 'daily': return interval === 1 ? 'Daily' : `Every ${interval} days`;
    case 'weekdays': return 'Weekdays';
    case 'weekly': return `${interval === 1 ? 'Weekly' : `Every ${interval} weeks`}${days ? ` on ${days}` : ''}`;
    case 'monthly': return `${interval === 1 ? 'Monthly' : `Every ${interval} months`} · ${md}`;
    case 'quarterly': return `Quarterly · ${md}`;
    case 'custom': return days ? `Every ${interval} week(s) on ${days}` : `Every ${interval} days`;
    default: return '';
  }
}
