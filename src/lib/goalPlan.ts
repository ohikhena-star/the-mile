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

export interface GeneratedGoalPlan {
  weeklyMilestones: { title: string; due_date: string; quarter_id: string | null }[];
  dailyTasks: { title: string; due_date: string; category: string; priority: string; goal_id: string }[];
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
  const focus = dailyFocus?.trim() || goal.title;
  const openMilestones = milestones.filter((m) => !m.done);

  const weeklyMilestones: GeneratedGoalPlan['weeklyMilestones'] = [];
  const dailyTasks: GeneratedGoalPlan['dailyTasks'] = [];
  let aiDailyIdx = 0;

  for (let w = 0; w < safeWeeks; w++) {
    const weekStartDate = addDaysStr(startDate, w * 7);
    const weekEndDate = addDaysStr(weekStartDate, 6);
    const linkedMs = openMilestones.length > 0 ? openMilestones[w % openMilestones.length] : null;
    const weekLabel = aiWeekly?.[w]?.trim() || (linkedMs ? `Week ${w + 1}: ${linkedMs.title}` : `Week ${w + 1}: ${goal.title}`);

    if (createMilestones) {
      const qNum = quarterOf(weekEndDate);
      const qRow = quarters.find((q) => Number(q.quarter) === qNum) ?? quarters[0] ?? null;
      weeklyMilestones.push({
        title: weekLabel,
        due_date: weekEndDate,
        quarter_id: qRow?.id ?? null,
      });
    }

    let dayIndex = 0;
    for (let d = 0; d < 7; d++) {
      const date = addDaysStr(weekStartDate, d);
      if (!activeDays.has(weekdayOf(date))) continue;
      dayIndex++;
      const aiTitle = aiDaily?.[aiDailyIdx]?.trim();
      aiDailyIdx++;
      const taskTitle =
        aiTitle ||
        (dailyFocus?.trim()
          ? `${focus} (W${w + 1}·D${dayIndex})`
          : linkedMs
            ? `${linkedMs.title} — step ${dayIndex}`
            : `${goal.title} — W${w + 1} day ${dayIndex}`);
      dailyTasks.push({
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
