import { addDays, differenceInCalendarDays, format, getDaysInMonth, parseISO, startOfWeek } from 'date-fns';

/** Local date string YYYY-MM-DD */
export const ymd = (d: Date) => format(d, 'yyyy-MM-dd');
export const today = () => ymd(new Date());
export const parseDate = (s: string) => parseISO(s); // local midnight
export const addDaysStr = (s: string, n: number) => ymd(addDays(parseDate(s), n));
export const diffDays = (a: string, b: string) => differenceInCalendarDays(parseDate(a), parseDate(b));
export const weekdayOf = (s: string) => parseDate(s).getDay(); // 0 = Sunday
export const daysInMonthOf = (y: number, m1: number) => getDaysInMonth(new Date(y, m1 - 1, 1));

export const fmtDate = (s?: string | null, pattern = 'EEE, d MMM') => (s ? format(parseDate(s), pattern) : '');
export const fmtTime = (t?: string | null) => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, '0')} ${suffix}`;
};
export const hhmm = (t?: string | null) => (t ? t.slice(0, 5) : '');
export const timeToMinutes = (t?: string | null) => {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

export const weekStart = (s: string) => ymd(startOfWeek(parseDate(s), { weekStartsOn: 1 }));
export const rangeDays = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDaysStr(d, 1)) out.push(d);
  return out;
};
export const monthKey = (s: string) => s.slice(0, 7);
export const quarterOf = (s: string) => Math.floor((Number(s.slice(5, 7)) - 1) / 3) + 1;
export const quarterRange = (year: number, q: number) => {
  const startM = (q - 1) * 3 + 1;
  const endM = startM + 2;
  return {
    from: `${year}-${String(startM).padStart(2, '0')}-01`,
    to: `${year}-${String(endM).padStart(2, '0')}-${daysInMonthOf(year, endM)}`,
  };
};
export const monthRange = (year: number, m1: number) => ({
  from: `${year}-${String(m1).padStart(2, '0')}-01`,
  to: `${year}-${String(m1).padStart(2, '0')}-${daysInMonthOf(year, m1)}`,
});
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const uid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
