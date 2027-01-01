import { randomUUID } from 'node:crypto';
import type { Query } from './db.js';

/**
 * Seeds the owner's real 2027 plan: goals, quarters, milestones, routines,
 * habits, projects, Product Clinics, recruitment projects and finance goals.
 * No historical completions are created — every status starts "not started".
 */
export function defaultSettings(name: string) {
  return {
    name,
    year: 2027,
    yearTheme: 'Focus. Build. Become.',
    contentTargets: { reels: 2, carousels: 3 },
    savings: { monthly: 70000, annual: 840000, currency: 'NGN' },
    reminders: {
      enabled: true,
      browser: false,
      tasks: true,
      deadlines: true,
      habits: true,
      grants: true,
      clinics: true,
      events: true,
      reviews: true,
      leadMinutes: 15,
      habitTime: '20:00',
      deadlineDays: 3,
    },
    dismissedNotifications: [] as string[],
  };
}

export function buildSeed(userId: string): Query[] {
  const q: Query[] = [];
  const ins = (table: string, row: Record<string, unknown>) => {
    const data: Record<string, unknown> = { ...row, user_id: userId };
    const cols = Object.keys(data);
    const vals = cols.map((c) => {
      const v = data[c];
      return v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
    });
    q.push({
      text: `insert into ${table} (${cols.map((c) => `"${c}"`).join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')})`,
      params: vals,
    });
    return data.id as string;
  };
  const id = () => randomUUID();

  // ---------- Quarters ----------
  const Q = {
    1: ins('quarters', { id: id(), year: 2027, quarter: 1, title: 'Q1 · January–March', focus: 'Foundation and client acquisition', start_date: '2027-01-01', end_date: '2027-03-31' }),
    2: ins('quarters', { id: id(), year: 2027, quarter: 2, title: 'Q2 · April–June', focus: 'Client acquisition and business development', start_date: '2027-04-01', end_date: '2027-06-30' }),
    3: ins('quarters', { id: id(), year: 2027, quarter: 3, title: 'Q3 · July–September', focus: 'Business expansion', start_date: '2027-07-01', end_date: '2027-09-30' }),
    4: ins('quarters', { id: id(), year: 2027, quarter: 4, title: 'Q4 · October–December', focus: 'Consolidation and sustainability', start_date: '2027-10-01', end_date: '2027-12-31' }),
  } as Record<number, string>;

  const year = { start_date: '2027-01-01', target_date: '2027-12-31' };

  // ---------- Goals ----------
  const main = ins('goals', {
    id: id(), category: 'business', is_main: true, priority: 'high', status: 'active', progress_mode: 'milestones', sort: 0, ...year,
    title: 'Scale Omeu HQ',
    description: 'Scale Omeu HQ into a sustainable, profitable product consultancy with a consistent client acquisition pipeline.',
  });
  const biz = (title: string, sort: number, extra: Record<string, unknown> = {}) =>
    ins('goals', { id: id(), parent_id: main, category: 'business', priority: 'high', status: 'active', progress_mode: 'manual', sort, ...year, title, ...extra });
  const gClients = biz('Acquire consistent paying clients', 1);
  const gPipeline = biz('Build a sustainable client acquisition pipeline', 2);
  const gRevenue = biz('Increase business revenue', 3);
  const gBrand = biz('Establish brand authority', 4);
  const gPartners = biz('Build strategic partnerships', 5);
  const gClinics = biz('Host four quarterly Product Clinics', 6, { progress_mode: 'milestones' });
  const gEvents = biz('Attend relevant startup and technology events', 7, { priority: 'medium' });
  const gTeam = biz('Build a small supporting team', 8, { priority: 'medium', description: 'Conditional on business needs and financial capacity.' });

  const gCareer = ins('goals', { id: id(), category: 'career', priority: 'high', status: 'active', progress_mode: 'manual', sort: 10, ...year,
    title: 'Maintain professional growth and perform well in my 9–5 role' });

  const gSavings = ins('goals', { id: id(), category: 'finance', priority: 'high', status: 'active', progress_mode: 'savings', sort: 20, ...year,
    title: 'Save ₦70,000 monthly', description: 'Annual savings target: ₦840,000.' });
  const gCar = ins('goals', { id: id(), parent_id: gSavings, category: 'finance', priority: 'medium', status: 'active', progress_mode: 'manual', sort: 21, ...year,
    title: 'Purchase a car', description: 'Alternative consideration: purchase gold if the car purchase is not financially feasible.' });

  const gGym = ins('goals', { id: id(), category: 'fitness', priority: 'high', status: 'active', progress_mode: 'habit', sort: 30, start_date: '2027-02-01', target_date: '2027-12-31',
    title: 'Establish a consistent gym routine', description: 'Starting February 2027 — three sessions per week by default.' });

  const gPrayer = ins('goals', { id: id(), category: 'spirituality', priority: 'high', status: 'active', progress_mode: 'habit', sort: 40, ...year, title: 'Daily prayer' });
  const gReading = ins('goals', { id: id(), category: 'spirituality', priority: 'high', status: 'active', progress_mode: 'habit', sort: 41, ...year, title: 'Daily Bible reading' });
  const gStudy = ins('goals', { id: id(), category: 'spirituality', priority: 'high', status: 'active', progress_mode: 'habit', sort: 42, ...year, title: 'Daily Bible study' });

  const gMentor = ins('goals', { id: id(), category: 'personal_development', priority: 'high', status: 'active', progress_mode: 'milestones', sort: 50, start_date: '2027-01-01', target_date: '2027-04-30',
    title: 'Complete a four-month design mentorship' });
  const gBooks = ins('goals', { id: id(), category: 'personal_development', priority: 'medium', status: 'active', progress_mode: 'manual', sort: 51, ...year,
    title: 'Read books consistently', description: 'Track books and reading progress in Goals → Books.' });
  const gLearn = ins('goals', { id: id(), category: 'personal_development', priority: 'medium', status: 'active', progress_mode: 'manual', sort: 52, ...year,
    title: 'Maintain personal learning and development' });

  ins('goals', { id: id(), category: 'social', priority: 'low', status: 'active', progress_mode: 'manual', sort: 60, ...year,
    title: 'Make room for occasional outings and social experiences', description: 'Depending on available finances.' });

  // ---------- Quarterly milestones ----------
  let sort = 0;
  const ms = (goal: string, quarter: number, title: string, due: string) =>
    ins('goal_milestones', { id: id(), goal_id: goal, quarter_id: Q[quarter], title, due_date: due, sort: sort++ });

  ms(main, 1, "Establish Omeu HQ's operating routines", '2027-03-31');
  ms(gBrand, 1, 'Execute existing content strategy', '2027-03-31');
  ms(gPipeline, 1, 'Maintain daily cold outreach', '2027-03-31');
  ms(gPartners, 1, 'Build founder relationships', '2027-03-31');
  ms(gRevenue, 1, 'Continue grant applications', '2027-03-31');
  ms(gClinics, 1, 'Host Product Clinic 001', '2027-03-27');
  ms(gGym, 1, 'Establish gym routine in February', '2027-02-28');
  ms(gMentor, 1, 'Complete the first three months of the design mentorship', '2027-03-31');

  ms(gClinics, 2, 'Host Product Clinic 002', '2027-06-26');
  ms(gPartners, 2, 'Strengthen partnerships', '2027-06-30');
  ms(gClients, 2, 'Review client acquisition performance', '2027-06-30');
  ms(gTeam, 2, 'Evaluate recruitment requirements', '2027-06-30');
  ms(gMentor, 2, 'Complete the four-month design mentorship', '2027-04-30');
  ms(main, 2, 'Review financial and business performance', '2027-06-30');

  ms(gClinics, 3, 'Host Product Clinic 003', '2027-09-25');
  ms(gClients, 3, 'Increase client acquisition', '2027-09-30');
  ms(main, 3, 'Improve business processes', '2027-09-30');
  ms(gPipeline, 3, 'Evaluate paid advertising', '2027-09-30');
  ms(gRevenue, 3, 'Review revenue and profitability', '2027-09-30');

  ms(gClinics, 4, 'Host Product Clinic 004', '2027-12-11');
  ms(gClients, 4, 'Strengthen client retention', '2027-12-31');
  ms(gRevenue, 4, 'Review annual revenue', '2027-12-31');
  ms(main, 4, 'Evaluate business performance', '2027-12-31');
  ms(gSavings, 4, 'Review personal financial goals', '2027-12-31');
  ms(main, 4, 'Prepare the 2028 strategy', '2027-12-31');

  // ---------- Monthly objectives ----------
  const mo = (month: number, title: string, goal: string | null) => ins('monthly_objectives', { id: id(), year: 2027, month, title, goal_id: goal });
  mo(1, "Set up Omeu HQ's weekly operating routine", main);
  mo(1, 'Design mentorship — month 1', gMentor);
  mo(2, 'Start gym: three sessions per week', gGym);
  mo(2, 'Design mentorship — month 2', gMentor);
  mo(3, 'Host Product Clinic 001', gClinics);
  mo(3, 'Design mentorship — month 3', gMentor);
  mo(4, 'Complete the design mentorship (month 4)', gMentor);

  // ---------- Projects ----------
  const pContent = ins('projects', { id: id(), goal_id: gBrand, name: 'Content & Marketing', area: 'omeu' });
  const pSales = ins('projects', { id: id(), goal_id: gPipeline, name: 'Sales & Business Development', area: 'omeu' });
  ins('projects', { id: id(), goal_id: gRevenue, name: 'Grants & Funding', area: 'omeu' });
  ins('projects', { id: id(), goal_id: gEvents, name: 'Networking & Partnerships', area: 'omeu' });
  ins('projects', { id: id(), goal_id: gTeam, name: 'Team Expansion', area: 'omeu' });
  ins('projects', { id: id(), goal_id: gPipeline, name: 'Paid Advertising', area: 'omeu' });
  ins('projects', { id: id(), goal_id: gMentor, name: 'Design Mentorship', area: 'personal' });
  ins('projects', { id: id(), goal_id: gCareer, name: '9–5 Role', area: 'career' });

  // ---------- Product Clinics ----------
  const clinicDates = ['2027-03-27', '2027-06-26', '2027-09-25', '2027-12-11'];
  clinicDates.forEach((date, i) => {
    const n = i + 1;
    const label = `Product Clinic 00${n}`;
    const project = ins('projects', { id: id(), goal_id: gClinics, name: label, area: 'omeu' });
    ins('product_clinics', {
      id: id(), project_id: project, number: n, quarter: n, title: label, event_date: date, status: 'planning',
      opportunities: null,
    });
    // Planning tasks relative to the (tentative) event date
    const d = new Date(`${date}T12:00:00Z`);
    const minus = (days: number) => new Date(d.getTime() - days * 864e5).toISOString().slice(0, 10);
    const plan: [string, number][] = [
      ['Define theme, objective and target audience', 42],
      ['Confirm venue / platform and event date', 35],
      ['Open registration', 28],
      ['Promotion campaign: announce and share weekly', 21],
      ['Prepare clinic content and materials', 7],
      ['Final reminders to registrants', 1],
    ];
    plan.forEach(([title, days], k) =>
      ins('tasks', { id: id(), goal_id: gClinics, project_id: project, title: `${label}: ${title}`, category: 'business', priority: k < 2 ? 'high' : 'medium', due_date: minus(days), sort: k }),
    );
    ins('tasks', { id: id(), goal_id: gClinics, project_id: project, title: `${label}: Host the clinic`, category: 'business', priority: 'high', due_date: date, reflection_kind: 'general', sort: 10 });
    ins('tasks', { id: id(), goal_id: gClinics, project_id: project, title: `${label}: Collect feedback and follow up with attendees`, category: 'business', priority: 'high', due_date: new Date(d.getTime() + 3 * 864e5).toISOString().slice(0, 10), sort: 11 });
  });

  // ---------- Habits ----------
  ins('habits', { id: id(), goal_id: gPrayer, name: 'Prayer', icon: '🙏', category: 'spirituality', start_date: '2027-01-01', sort: 0 });
  ins('habits', { id: id(), goal_id: gReading, name: 'Bible reading', icon: '📖', category: 'spirituality', start_date: '2027-01-01', sort: 1 });
  ins('habits', { id: id(), goal_id: gStudy, name: 'Bible study', icon: '✍️', category: 'spirituality', start_date: '2027-01-01', sort: 2 });
  const hGym = ins('habits', { id: id(), goal_id: gGym, name: 'Gym', icon: '🏋️', category: 'fitness', target_days: [1, 3, 5], start_date: '2027-02-01', sort: 3 });

  // ---------- Recurring schedule ----------
  const weekdays = [1, 2, 3, 4, 5];
  const rec = (row: Record<string, unknown>) => ins('recurring_tasks', { id: id(), start_date: '2027-01-01', interval: 1, ...row });

  rec({ title: 'Primary employment (9–5)', category: 'career', freq: 'weekdays', weekdays, start_time: '09:00', end_time: '17:00', is_block: true, goal_id: gCareer, priority: 'high' });
  rec({ title: 'Send cold DMs', category: 'business', freq: 'weekdays', weekdays, start_time: '18:00', end_time: '18:30', goal_id: gPipeline, project_id: pSales, reflection_kind: 'outreach', priority: 'high',
    description: 'Daily cold outreach. Log how many people you contacted in the reflection.' });
  rec({ title: 'Omeu HQ business development & founder engagement (1 hr)', category: 'business', freq: 'weekdays', weekdays, start_time: '19:00', end_time: '20:00', goal_id: gPartners, project_id: pSales, reflection_kind: 'bizdev', priority: 'high',
    description: 'One dedicated hour covering business development and founder engagement.' });

  rec({ title: 'Batch content creation', category: 'content', freq: 'weekly', weekdays: [6], start_time: '10:00', end_time: '12:00', goal_id: gBrand, project_id: pContent, reflection_kind: 'content' });
  rec({ title: 'Shoot Reels (target: 2 this week)', category: 'content', freq: 'weekly', weekdays: [6], start_time: '12:00', end_time: '14:00', goal_id: gBrand, project_id: pContent, reflection_kind: 'content' });
  rec({ title: 'Create carousel content (target: 3 this week)', category: 'content', freq: 'weekly', weekdays: [6], start_time: '14:30', end_time: '16:30', goal_id: gBrand, project_id: pContent, reflection_kind: 'content' });
  rec({ title: 'Prepare content assets', category: 'content', freq: 'weekly', weekdays: [6], start_time: '16:30', end_time: '17:30', goal_id: gBrand, project_id: pContent, reflection_kind: 'content', priority: 'low' });

  rec({ title: 'Edit content for the new week', category: 'content', freq: 'weekly', weekdays: [0], start_time: '14:00', end_time: '16:00', goal_id: gBrand, project_id: pContent, reflection_kind: 'content' });
  rec({ title: 'Schedule content', category: 'content', freq: 'weekly', weekdays: [0], start_time: '16:00', end_time: '16:30', goal_id: gBrand, project_id: pContent });
  rec({ title: 'Review upcoming activities & prepare for the new week', category: 'personal', freq: 'weekly', weekdays: [0], start_time: '17:00', end_time: '17:45' });
  rec({ title: 'Weekly reflection', category: 'reflection', freq: 'weekly', weekdays: [0], start_time: '18:00', end_time: '18:30', reflection_kind: 'journal_weekly',
    description: 'Opens the weekly review in Journal.' });

  rec({ title: 'Gym session', category: 'fitness', freq: 'weekly', weekdays: [1, 3, 5], start_time: '06:00', end_time: '07:00', start_date: '2027-02-01', goal_id: gGym, habit_id: hGym, reflection_kind: 'fitness',
    description: 'Default: Mon/Wed/Fri. Edit days and times in Settings → Schedule.' });

  rec({ title: 'Monthly review', category: 'reflection', freq: 'monthly', month_day: -1, start_time: '19:00', end_time: '20:00', reflection_kind: 'journal_monthly' });
  rec({ title: 'Quarterly review', category: 'reflection', freq: 'quarterly', month_day: -1, start_date: '2027-03-01', start_time: '10:00', end_time: '12:00', reflection_kind: 'journal_quarterly' });

  // ---------- Team expansion (conditional) ----------
  const onboarding = ['Sign agreement / contract', 'Share brand & tone guidelines', 'Grant tool access', 'Set 30-day goals', 'Schedule weekly check-ins']
    .map((label) => ({ label, done: false }));
  ins('recruitment_roles', { id: id(), title: 'Social Media Marketing professional', status: 'on_hold', onboarding,
    description: 'Supports Omeu HQ content production and distribution across platforms.',
    responsibilities: '• Plan and schedule weekly content (2 Reels, 3 carousels)\n• Edit and publish content\n• Community management\n• Report content performance',
    notes: 'Conditional on business needs and financial capacity.' });
  ins('recruitment_roles', { id: id(), title: 'Business Development professional', status: 'on_hold', onboarding,
    description: 'Supports client acquisition, outreach and partnerships.',
    responsibilities: '• Prospect research and cold outreach\n• Manage CRM pipeline and follow-ups\n• Book discovery calls\n• Support proposals and partnerships',
    notes: 'Conditional on business needs and financial capacity.' });

  // ---------- Finance ----------
  ins('financial_accounts', { id: id(), name: 'Personal savings', kind: 'savings' });
  ins('financial_goals', { id: id(), name: '2027 savings target', kind: 'savings', monthly_target: 70000, target_amount: 840000, target_date: '2027-12-31' });
  ins('financial_goals', { id: id(), name: 'Car purchase fund', kind: 'car', target_amount: null, target_date: null, notes: 'Set the target amount and purchase date when ready.' });
  ins('financial_goals', { id: id(), name: 'Gold purchase (alternative)', kind: 'gold', is_alternative: true, notes: 'Alternative if the car purchase is not financially feasible.' });

  // strip undefined values that may have slipped in
  for (const item of q) item.params = item.params.map((p) => (p === undefined ? null : p));
  return q;
}

/**
 * Minimal starter seed for public users: sets up the 4 quarters of 2027
 * and a personal savings account without Omeu-HQ-specific private goals.
 */
export function buildPublicSeed(userId: string): Query[] {
  const q: Query[] = [];
  const ins = (table: string, row: Record<string, unknown>) => {
    const data: Record<string, unknown> = { ...row, user_id: userId };
    const cols = Object.keys(data);
    q.push({
      text: `insert into ${table} (${cols.map((c) => `"${c}"`).join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')})`,
      params: cols.map((c) => {
        const v = data[c];
        return v === undefined ? null : v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
      }),
    });
  };
  const quarters = [
    { quarter: 1, title: 'Q1 · January–March', focus: 'Foundation & momentum', start_date: '2027-01-01', end_date: '2027-03-31' },
    { quarter: 2, title: 'Q2 · April–June', focus: 'Execution & growth', start_date: '2027-04-01', end_date: '2027-06-30' },
    { quarter: 3, title: 'Q3 · July–September', focus: 'Expansion & refinement', start_date: '2027-07-01', end_date: '2027-09-30' },
    { quarter: 4, title: 'Q4 · October–December', focus: 'Consolidation & review', start_date: '2027-10-01', end_date: '2027-12-31' },
  ];
  for (const qr of quarters) {
    ins('quarters', { id: randomUUID(), year: 2027, ...qr });
  }
  ins('financial_accounts', { id: randomUUID(), name: 'Personal savings', kind: 'savings' });
  return q;
}
