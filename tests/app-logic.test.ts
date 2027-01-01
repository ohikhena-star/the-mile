import { describe, expect, it } from 'vitest';
import { expand, occursOn } from '../src/lib/recurrence';
import { agenda } from '../src/lib/items';
import { TABLES, type Data } from '../src/lib/types';

const emptyData = (): Data => Object.fromEntries(TABLES.map((t) => [t, []])) as unknown as Data;

describe('recurrence & agenda rules', () => {
  it('never generates gym tasks in January 2027 and starts in February', () => {
    const gym = {
      id: 'gym-1',
      title: 'Gym session',
      category: 'fitness',
      priority: 'medium',
      freq: 'weekly',
      interval: 1,
      weekdays: [1, 3, 5],
      start_date: '2027-02-01',
      active: true,
      is_block: false,
    };
    expect(expand(gym, '2027-01-01', '2027-01-31')).toHaveLength(0);
    const feb = expand(gym, '2027-02-01', '2027-02-07');
    expect(feb).toEqual(['2027-02-01', '2027-02-03', '2027-02-05']); // Mon, Wed, Fri
  });

  it('produces no duplicate tasks when a recurring occurrence is completed or moved', () => {
    const d = emptyData();
    d.recurring_tasks.push({
      id: 'rec-1',
      title: 'Send cold DMs',
      category: 'business',
      priority: 'high',
      freq: 'weekdays',
      interval: 1,
      weekdays: [1, 2, 3, 4, 5],
      start_date: '2027-01-01',
      active: true,
      is_block: false,
    });
    d.task_occurrences.push({
      id: 'occ-1',
      recurring_id: 'rec-1',
      occurrence_date: '2027-01-04',
      scheduled_date: '2027-01-04',
      status: 'completed',
    });
    const week = agenda(d, '2027-01-04', '2027-01-08');
    const jan4 = week.filter((x) => x.date === '2027-01-04');
    expect(jan4).toHaveLength(1);
    expect(jan4[0].status).toBe('completed');
    expect(week).toHaveLength(5);
  });

  it('handles monthly last-day recurrence correctly', () => {
    const rule = {
      id: 'm-1',
      freq: 'monthly',
      interval: 1,
      month_day: -1,
      start_date: '2027-01-01',
      active: true,
    };
    expect(occursOn(rule, '2027-02-28')).toBe(true);
    expect(occursOn(rule, '2027-02-27')).toBe(false);
    expect(occursOn(rule, '2027-04-30')).toBe(true);
  });
});
