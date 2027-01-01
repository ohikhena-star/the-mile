import { addDaysStr, quarterOf, weekdayOf } from './dates';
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

const CATEGORY_VERBS: Record<string, ((subject: string) => string)[]> = {
  business: [
    (s) => `Define the core offer & outcome for ${s}`,
    (s) => `Draft the landing page or pitch for ${s}`,
    (s) => `Reach out to 3 users or prospects about ${s}`,
    (s) => `Ship one tangible improvement on ${s}`,
    (s) => `Follow up on conversations & review feedback on ${s}`,
    (s) => `Document what worked & plan next week for ${s}`,
    (s) => `Refine pricing, positioning, or next deliverable for ${s}`,
  ],
  finance: [
    (s) => `Audit current numbers & cash flow for ${s}`,
    (s) => `Set up or transfer target contribution for ${s}`,
    (s) => `Review expenses & cut one leak toward ${s}`,
    (s) => `Track income & update progress on ${s}`,
    (s) => `Check target vs actuals and adjust ${s}`,
  ],
  fitness: [
    (s) => `Complete a focused 30–45 min session for ${s}`,
    (s) => `Prep nutrition, sleep & hydration for ${s}`,
    (s) => `Push progressive overload or pace on ${s}`,
    (s) => `Do mobility & active recovery for ${s}`,
    (s) => `Log measurements & weekly consistency for ${s}`,
  ],
  personal: [
    (s) => `Clarify the exact next deliverable for ${s}`,
    (s) => `Spend 45 focused minutes building ${s}`,
    (s) => `Finish one concrete sub-task for ${s}`,
    (s) => `Clear one blocker holding back ${s}`,
    (s) => `Review progress & set next week's priority for ${s}`,
  ],
};

function shortSubject(text: string): string {
  const clean = text.trim();
  return clean.length > 44 ? `${clean.slice(0, 41).trim()}…` : clean;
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
  const templates = CATEGORY_VERBS[goal.category] ?? CATEGORY_VERBS.personal;

  const weeklyMilestones: DraftMilestone[] = [];
  const dailyTasks: DraftTask[] = [];
  let aiDailyIdx = 0;
  let stepCounter = 0;

  for (let w = 0; w < safeWeeks; w++) {
    const weekStartDate = addDaysStr(startDate, w * 7);
    const weekEndDate = addDaysStr(weekStartDate, 6);
    const linkedMs = openMilestones.length > 0 ? openMilestones[w % openMilestones.length] : null;
    const weekLabel = aiWeekly?.[w]?.trim() || (linkedMs ? linkedMs.title : `${goal.title} — Week ${w + 1} checkpoint`);

    if (createMilestones) {
      const qNum = quarterOf(weekEndDate);
      const qRow = quarters.find((q) => Number(q.quarter) === qNum) ?? quarters[0] ?? null;
      weeklyMilestones.push({
        id: `ms_${w + 1}`,
        week: w + 1,
        title: weekLabel,
        due_date: weekEndDate,
        quarter_id: qRow?.id ?? null,
      });
    }

    for (let d = 0; d < 7; d++) {
      const date = addDaysStr(weekStartDate, d);
      if (!activeDays.has(weekdayOf(date))) continue;
      const aiTitle = aiDaily?.[aiDailyIdx]?.trim();
      aiDailyIdx++;
      const subject = shortSubject(dailyFocus?.trim() || linkedMs?.title || goal.title);
      const taskTitle = aiTitle || templates[stepCounter % templates.length](subject);
      stepCounter++;
      dailyTasks.push({
        id: `tk_${w + 1}_${d}`,
        week: w + 1,
        title: taskTitle,
        due_date: date,
        category: goal.category ?? 'personal',
        priority: goal.priority ?? 'medium',
        goal_id: goal.id,
      });
    }
  }

  return { weeklyMilestones, dailyTasks };
}
