import { addDaysStr, quarterOf, weekdayOf, weekStart } from './dates';
import type { Row } from './types';

export interface GoalPlanInput {
  goal: Row;
  milestones: Row[];
  quarters: Row[];
  startDate: string;
  weeks: number;
  weekdays: number[];
  dailyFocus?: string;
  createMilestones: boolean;
  aiWeekly?: string[];
  aiDaily?: string[];
}

export interface DraftMilestone {
  id: string;
  week: number;
  title: string;
  due_date: string;
  quarter_id: string | null;
}

export interface DraftTask {
  id: string;
  week: number;
  title: string;
  due_date: string;
  category: string;
  priority: string;
  goal_id: string;
}

export interface GeneratedGoalPlan {
  weeklyMilestones: DraftMilestone[];
  dailyTasks: DraftTask[];
}

const CATEGORY_STEPS: Record<string, string[]> = {
  business: [
    'Define the core offer & outcome',
    'Draft the landing page or pitch',
    'Reach out to 3 users or prospects',
    'Ship one tangible improvement',
    'Follow up on conversations & review feedback',
    'Document what worked & plan next week',
    'Refine pricing & positioning',
  ],
  finance: [
    'Audit current numbers & cash flow',
    'Set up automatic transfer target',
    'Review expenses & cut one leak',
    'Track income & update reserve progress',
    'Check monthly target vs actuals',
  ],
  fitness: [
    'Complete a 30–45 min training session',
    'Prep nutrition, sleep & hydration',
    'Push progressive overload or pace',
    'Do mobility & active recovery',
    'Log measurements & weekly consistency',
  ],
  personal: [
    'Clarify the exact next deliverable',
    'Spend 45 focused minutes executing',
    'Finish one concrete sub-task',
    'Clear one main blocker',
    "Review progress & set next week's priority",
  ],
};

function shortSubject(text: string): string {
  const clean = text.trim();
  return clean.length > 36 ? `${clean.slice(0, 33).trim()}…` : clean;
}

export function nextMondayFrom(dateStr: string): string {
  const mon = weekStart(dateStr);
  return mon >= dateStr ? mon : addDaysStr(mon, 7);
}

/**
 * Generates 3-4 concrete, verb-first subtasks to break down a single task.
 */
export function suggestSubtasks(title: string, category?: string | null): string[] {
  const clean = title.trim();
  const short = clean.length > 32 ? `${clean.slice(0, 29).trim()}…` : clean;
  if (category === 'business') {
    return [
      `Clarify outcome & key details for ${short}`,
      `Draft or prepare main deliverable`,
      `Send, publish, or share with stakeholders`,
      `Log follow-up or next step`,
    ];
  }
  if (category === 'finance') {
    return [
      `Gather figures & statements for ${short}`,
      `Execute transfer or update ledger`,
      `Verify balance & note next target`,
    ];
  }
  if (category === 'fitness') {
    return [
      `Warm up (5–10 mins)`,
      `Complete main session: ${short}`,
      `Cool down, hydrate & log session`,
    ];
  }
  return [
    `Outline first concrete step for ${short}`,
    `Complete core 25-min focus block`,
    `Review & wrap up ${short}`,
  ];
}

export function buildGoalPlan({
  goal,
  milestones,
  quarters,
  startDate,
  weeks,
  weekdays,
  dailyFocus,
  createMilestones,
  aiWeekly,
  aiDaily,
}: GoalPlanInput): GeneratedGoalPlan {
  const safeWeeks = Math.max(1, Math.min(16, Math.round(weeks)));
  const activeDays = new Set(weekdays.length > 0 ? weekdays : [1, 2, 3, 4, 5]);
  const openMilestones = milestones.filter((m) => !m.done);
  const steps = CATEGORY_STEPS[goal.category] ?? CATEGORY_STEPS.personal;
  const firstMonday = weekStart(startDate);
  const customFocus = dailyFocus?.trim() ? shortSubject(dailyFocus) : '';

  const weeklyMilestones: DraftMilestone[] = [];
  const dailyTasks: DraftTask[] = [];
  let aiDailyIdx = 0;
  let stepCounter = 0;

  for (let w = 0; w < safeWeeks; w++) {
    const calMon = addDaysStr(firstMonday, w * 7);
    const calSun = addDaysStr(calMon, 6);
    const linkedMs = openMilestones.length > 0 ? openMilestones[w % openMilestones.length] : null;
    const weekLabel = aiWeekly?.[w]?.trim() || (linkedMs ? linkedMs.title : `${goal.title} — Week ${w + 1} checkpoint`);

    const weekTasks: DraftTask[] = [];
    for (let d = 0; d < 7; d++) {
      const date = addDaysStr(calMon, d);
      if (date < startDate) continue;
      if (!activeDays.has(weekdayOf(date))) continue;
      const aiTitle = aiDaily?.[aiDailyIdx]?.trim();
      aiDailyIdx++;
      const baseStep = steps[stepCounter % steps.length];
      stepCounter++;
      const taskTitle = aiTitle || (customFocus ? `${baseStep} — ${customFocus}` : baseStep);
      weekTasks.push({
        id: `tk_${w + 1}_${d}`,
        week: w + 1,
        title: taskTitle,
        due_date: date,
        category: goal.category ?? 'personal',
        priority: goal.priority ?? 'medium',
        goal_id: goal.id,
      });
    }

    if (createMilestones && weekTasks.length > 0) {
      const qNum = quarterOf(calSun);
      const qRow = quarters.find((q) => Number(q.quarter) === qNum) ?? quarters[0] ?? null;
      weeklyMilestones.push({
        id: `ms_${w + 1}`,
        week: w + 1,
        title: weekLabel,
        due_date: calSun,
        quarter_id: qRow?.id ?? null,
      });
    }

    dailyTasks.push(...weekTasks);
  }

  return { weeklyMilestones, dailyTasks };
}
