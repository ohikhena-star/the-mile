/**
 * Relational schema for the 2027 Personal OS.
 * Every user-owned table carries user_id (FK -> users) and the API layer scopes
 * every read/write to the signed-in user (see server/app.ts). All statements are
 * idempotent so the schema can be applied on every cold start.
 */
export const SCHEMA_VERSION = 5;

const owned = `
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()`;

export const SCHEMA_SQL = `
create table if not exists schema_meta (
  id int primary key,
  version int not null,
  applied_at timestamptz not null default now()
);

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  password_hash text not null,
  token_version int not null default 1,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists idx_users_email_lower on users(lower(email));

create table if not exists quarters (${owned},
  year int not null,
  quarter int not null check (quarter between 1 and 4),
  title text not null,
  focus text,
  start_date date not null,
  end_date date not null,
  notes text,
  unique (user_id, year, quarter)
);

create table if not exists goals (${owned},
  parent_id uuid references goals(id) on delete cascade,
  title text not null,
  description text,
  category text not null default 'personal',
  start_date date,
  target_date date,
  priority text not null default 'medium',
  status text not null default 'active',
  progress_mode text not null default 'milestones',
  progress int not null default 0 check (progress between 0 and 100),
  is_main boolean not null default false,
  notes text,
  reflection text,
  sort int not null default 0
);

create table if not exists goal_milestones (${owned},
  goal_id uuid references goals(id) on delete cascade,
  quarter_id uuid references quarters(id) on delete set null,
  title text not null,
  due_date date,
  done boolean not null default false,
  done_at timestamptz,
  notes text,
  sort int not null default 0
);

create table if not exists monthly_objectives (${owned},
  goal_id uuid references goals(id) on delete set null,
  year int not null,
  month int not null check (month between 1 and 12),
  title text not null,
  done boolean not null default false,
  notes text
);

create table if not exists projects (${owned},
  goal_id uuid references goals(id) on delete set null,
  name text not null,
  area text not null default 'omeu',
  status text not null default 'active',
  description text
);

create table if not exists habits (${owned},
  goal_id uuid references goals(id) on delete set null,
  name text not null,
  icon text,
  category text not null default 'personal',
  target_days jsonb not null default '[0,1,2,3,4,5,6]'::jsonb,
  start_date date,
  archived boolean not null default false,
  sort int not null default 0
);

create table if not exists habit_logs (${owned},
  habit_id uuid not null references habits(id) on delete cascade,
  log_date date not null,
  done boolean not null default true,
  note text,
  unique (habit_id, log_date)
);

create table if not exists tasks (${owned},
  parent_id uuid references tasks(id) on delete cascade,
  goal_id uuid references goals(id) on delete set null,
  project_id uuid references projects(id) on delete set null,
  title text not null,
  description text,
  category text not null default 'personal',
  priority text not null default 'medium',
  start_date date,
  due_date date,
  start_time time,
  end_time time,
  status text not null default 'not_started',
  completed_at timestamptz,
  links jsonb not null default '[]'::jsonb,
  notes text,
  reminder_minutes int,
  reflection_kind text,
  sort int not null default 0
);

create table if not exists recurring_tasks (${owned},
  goal_id uuid references goals(id) on delete set null,
  project_id uuid references projects(id) on delete set null,
  habit_id uuid references habits(id) on delete set null,
  title text not null,
  description text,
  category text not null default 'personal',
  priority text not null default 'medium',
  start_time time,
  end_time time,
  freq text not null default 'daily',
  interval int not null default 1 check (interval >= 1),
  weekdays jsonb not null default '[]'::jsonb,
  month_day int,
  start_date date not null,
  end_date date,
  is_block boolean not null default false,
  active boolean not null default true,
  reflection_kind text,
  reminder_minutes int,
  notes text
);

create table if not exists task_occurrences (${owned},
  recurring_id uuid not null references recurring_tasks(id) on delete cascade,
  occurrence_date date not null,
  scheduled_date date not null,
  start_time time,
  end_time time,
  status text not null default 'not_started',
  completed_at timestamptz,
  notes text,
  unique (recurring_id, occurrence_date)
);

create table if not exists reflections (${owned},
  task_id uuid references tasks(id) on delete set null,
  occurrence_id uuid references task_occurrences(id) on delete set null,
  recurring_id uuid references recurring_tasks(id) on delete set null,
  goal_id uuid references goals(id) on delete set null,
  kind text not null default 'general',
  title text not null,
  entry_date date not null,
  answers jsonb not null default '{}'::jsonb,
  note text
);

create table if not exists journal_entries (${owned},
  kind text not null default 'daily',
  period_date date not null,
  title text,
  answers jsonb not null default '{}'::jsonb,
  body text,
  mood int
);

create table if not exists calendar_events (${owned},
  title text not null,
  category text not null default 'personal',
  event_date date not null,
  end_date date,
  start_time time,
  end_time time,
  all_day boolean not null default false,
  is_deadline boolean not null default false,
  location text,
  notes text,
  reminder_minutes int
);

create table if not exists date_notes (${owned},
  note_date date not null,
  body text not null default '',
  unique (user_id, note_date)
);

create table if not exists leads (${owned},
  name text not null,
  company text,
  email text,
  phone text,
  company_stage text,
  industry text,
  website text,
  social text,
  need text,
  service_opportunity text,
  source text,
  last_contact date,
  next_follow_up date,
  status text not null default 'identified',
  deal_value numeric(14,2),
  notes text
);

create table if not exists outreach_activities (${owned},
  lead_id uuid references leads(id) on delete set null,
  activity_date date not null,
  type text not null,
  count int not null default 1 check (count >= 0),
  responses int not null default 0 check (responses >= 0),
  notes text
);

create table if not exists content_items (${owned},
  title text not null,
  format text not null default 'reel',
  platforms jsonb not null default '[]'::jsonb,
  status text not null default 'idea',
  idea_notes text,
  caption text,
  shoot_date date,
  edit_date date,
  publish_date date,
  published_at date,
  metrics jsonb not null default '{}'::jsonb,
  notes text
);

create table if not exists grants (${owned},
  name text not null,
  organisation text,
  amount numeric(16,2),
  currency text not null default 'NGN',
  eligibility text,
  link text,
  opening_date date,
  deadline date,
  requirements text,
  status text not null default 'researching',
  submission_date date,
  result text,
  notes text
);

create table if not exists product_clinics (${owned},
  project_id uuid references projects(id) on delete set null,
  number int not null,
  quarter int not null check (quarter between 1 and 4),
  title text not null,
  theme text,
  objective text,
  audience text,
  event_date date,
  venue text,
  registration_link text,
  registrations int,
  attendance int,
  promotion_notes text,
  feedback text,
  follow_up text,
  opportunities text,
  status text not null default 'planning'
);

create table if not exists networking_events (${owned},
  name text not null,
  type text not null default 'startup_event',
  event_date date,
  location text,
  link text,
  registration_status text not null default 'interested',
  contacts text,
  follow_up text,
  notes text
);

create table if not exists recruitment_roles (${owned},
  title text not null,
  description text,
  responsibilities text,
  budget numeric(14,2),
  status text not null default 'on_hold',
  decision text,
  onboarding jsonb not null default '[]'::jsonb,
  notes text
);

create table if not exists candidates (${owned},
  role_id uuid not null references recruitment_roles(id) on delete cascade,
  name text not null,
  contact text,
  stage text not null default 'applied',
  interview_notes text,
  decision text
);

create table if not exists ad_campaigns (${owned},
  name text not null,
  platform text,
  objective text,
  audience text,
  budget numeric(14,2),
  spend numeric(14,2),
  start_date date,
  end_date date,
  impressions int,
  clicks int,
  leads int,
  consultations int,
  conversions int,
  results text
);

create table if not exists revenue_entries (${owned},
  lead_id uuid references leads(id) on delete set null,
  entry_date date not null,
  amount numeric(14,2) not null check (amount >= 0),
  client text,
  description text,
  category text not null default 'project'
);

create table if not exists financial_accounts (${owned},
  name text not null,
  kind text not null default 'savings',
  notes text
);

create table if not exists financial_goals (${owned},
  name text not null,
  kind text not null default 'other',
  target_amount numeric(16,2),
  monthly_target numeric(16,2),
  target_date date,
  status text not null default 'active',
  is_alternative boolean not null default false,
  notes text
);

create table if not exists savings_transactions (${owned},
  account_id uuid not null references financial_accounts(id) on delete cascade,
  goal_id uuid references financial_goals(id) on delete set null,
  tx_date date not null,
  type text not null check (type in ('deposit','withdrawal')),
  amount numeric(16,2) not null check (amount > 0),
  note text
);

create table if not exists books (${owned},
  goal_id uuid references goals(id) on delete set null,
  title text not null,
  author text,
  total_pages int,
  current_page int not null default 0,
  status text not null default 'to_read',
  started_on date,
  finished_on date,
  notes text
);

create table if not exists social_connections (${owned},
  provider text not null check (provider in ('youtube', 'instagram')),
  account_id text not null,
  account_name text,
  access_token text not null,
  refresh_token text,
  expires_at timestamptz,
  last_synced_at timestamptz,
  unique (user_id, provider)
);

alter table goals add column if not exists is_demo boolean not null default false;
alter table goal_milestones add column if not exists is_demo boolean not null default false;
alter table tasks add column if not exists is_demo boolean not null default false;
alter table habits add column if not exists is_demo boolean not null default false;
alter table savings_transactions add column if not exists is_demo boolean not null default false;

alter table users add column if not exists last_login_at timestamptz;
alter table users add column if not exists last_seen_at timestamptz;
alter table users add column if not exists login_count int not null default 0;

create table if not exists analytics_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  event_name text not null,
  path text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_analytics_user_created on analytics_events(user_id, created_at desc);

create index if not exists idx_goals_user on goals(user_id);
create index if not exists idx_milestones_goal on goal_milestones(goal_id);
create index if not exists idx_milestones_quarter on goal_milestones(quarter_id);
create index if not exists idx_tasks_user_due on tasks(user_id, due_date);
create index if not exists idx_tasks_parent on tasks(parent_id);
create index if not exists idx_tasks_goal on tasks(goal_id);
create index if not exists idx_recurring_user on recurring_tasks(user_id);
create index if not exists idx_occ_user_date on task_occurrences(user_id, scheduled_date);
create index if not exists idx_habit_logs_user_date on habit_logs(user_id, log_date);
create index if not exists idx_reflections_user_date on reflections(user_id, entry_date);
create index if not exists idx_journal_user_date on journal_entries(user_id, period_date);
create index if not exists idx_events_user_date on calendar_events(user_id, event_date);
create index if not exists idx_leads_user_status on leads(user_id, status);
create index if not exists idx_outreach_user_date on outreach_activities(user_id, activity_date);
create index if not exists idx_content_user_publish on content_items(user_id, publish_date);
create index if not exists idx_grants_user_deadline on grants(user_id, deadline);
create index if not exists idx_tx_user_date on savings_transactions(user_id, tx_date);
create index if not exists idx_revenue_user_date on revenue_entries(user_id, entry_date);
create index if not exists idx_milestones_user on goal_milestones(user_id);
create index if not exists idx_monthly_user on monthly_objectives(user_id);
create index if not exists idx_projects_user on projects(user_id);
create index if not exists idx_habits_user on habits(user_id);
create index if not exists idx_date_notes_user on date_notes(user_id);
create index if not exists idx_clinics_user on product_clinics(user_id);
create index if not exists idx_networking_user on networking_events(user_id);
create index if not exists idx_recruitment_user on recruitment_roles(user_id);
create index if not exists idx_candidates_user on candidates(user_id);
create index if not exists idx_ads_user on ad_campaigns(user_id);
create index if not exists idx_fin_accounts_user on financial_accounts(user_id);
create index if not exists idx_fin_goals_user on financial_goals(user_id);
create index if not exists idx_books_user on books(user_id);
`;

/** Tables exposed through the generic, user-scoped CRUD API. */
export const DATA_TABLES = [
  'quarters', 'goals', 'goal_milestones', 'monthly_objectives', 'projects',
  'habits', 'habit_logs', 'tasks', 'recurring_tasks', 'task_occurrences',
  'reflections', 'journal_entries', 'calendar_events', 'date_notes',
  'leads', 'outreach_activities', 'content_items', 'grants', 'product_clinics',
  'networking_events', 'recruitment_roles', 'candidates', 'ad_campaigns',
  'revenue_entries', 'financial_accounts', 'financial_goals',
  'savings_transactions', 'books',
] as const;

export type DataTable = (typeof DATA_TABLES)[number];
