/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = { id: string; created_at?: string; updated_at?: string; [key: string]: any };

export type TableName =
  | 'quarters' | 'goals' | 'goal_milestones' | 'monthly_objectives' | 'projects'
  | 'habits' | 'habit_logs' | 'tasks' | 'recurring_tasks' | 'task_occurrences'
  | 'reflections' | 'journal_entries' | 'calendar_events' | 'date_notes'
  | 'leads' | 'outreach_activities' | 'content_items' | 'grants' | 'product_clinics'
  | 'networking_events' | 'recruitment_roles' | 'candidates' | 'ad_campaigns'
  | 'revenue_entries' | 'financial_accounts' | 'financial_goals'
  | 'savings_transactions' | 'books';

export const TABLES: TableName[] = [
  'quarters', 'goals', 'goal_milestones', 'monthly_objectives', 'projects',
  'habits', 'habit_logs', 'tasks', 'recurring_tasks', 'task_occurrences',
  'reflections', 'journal_entries', 'calendar_events', 'date_notes',
  'leads', 'outreach_activities', 'content_items', 'grants', 'product_clinics',
  'networking_events', 'recruitment_roles', 'candidates', 'ad_campaigns',
  'revenue_entries', 'financial_accounts', 'financial_goals',
  'savings_transactions', 'books',
];

export type Data = Record<TableName, Row[]>;

export interface Settings {
  name: string;
  year: number;
  yearTheme: string;
  contentTargets: { reels: number; carousels: number };
  savings: { monthly: number; annual: number; currency: string };
  reminders: {
    enabled: boolean;
    browser: boolean;
    tasks: boolean;
    deadlines: boolean;
    habits: boolean;
    grants: boolean;
    clinics: boolean;
    events: boolean;
    reviews: boolean;
    leadMinutes: number;
    habitTime: string;
    deadlineDays: number;
  };
  customCategories?: { value: string; label: string; color: string; bg: string; isGoal?: boolean }[];
  customOutreachTypes?: { value: string; label: string }[];
  enabledBusinessTabs?: string[];
  hiddenBusinessTabs?: string[];
  customBusinessSections?: {
    id: string;
    label: string;
    items: { id: string; title: string; status: string; date?: string; notes?: string }[];
  }[];
  dismissedNotifications: string[];
}

export interface User {
  id: string;
  email: string;
  name: string;
  settings: Settings;
  isAdmin?: boolean;
}

export type TaskStatus = 'not_started' | 'in_progress' | 'completed' | 'deferred' | 'cancelled';

/** A unified agenda entry: either a one-off task or one occurrence of a recurring definition. */
export interface AgendaItem {
  key: string;
  kind: 'task' | 'occurrence';
  title: string;
  date: string; // scheduled date (YYYY-MM-DD)
  occurrenceDate?: string; // original rule date for recurring items
  startTime: string | null;
  endTime: string | null;
  status: TaskStatus;
  category: string;
  priority: string;
  isBlock: boolean;
  goalId: string | null;
  projectId: string | null;
  reflectionKind: string | null;
  task?: Row;
  rec?: Row;
  occ?: Row;
}

export type BatchOp =
  | { op: 'insert' | 'upsert'; table: TableName; data: Row }
  | { op: 'update'; table: TableName; id: string; data: Partial<Row> }
  | { op: 'delete'; table: TableName; id: string };
