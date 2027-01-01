export interface Option {
  value: string;
  label: string;
}

export interface CategoryDef extends Option {
  color: string;
  bg: string;
  isGoal?: boolean;
}

export const CATEGORY_SWATCHES: { label: string; color: string; bg: string }[] = [
  { label: 'Blue', color: '#2f5bd3', bg: '#e8eefc' },
  { label: 'Emerald', color: '#16845b', bg: '#e4f4ec' },
  { label: 'Orange', color: '#d1551f', bg: '#fcebe2' },
  { label: 'Purple', color: '#7a52c7', bg: '#efe9fa' },
  { label: 'Teal', color: '#0f8aa0', bg: '#e2f3f6' },
  { label: 'Amber', color: '#c28a12', bg: '#faf1dc' },
  { label: 'Pink', color: '#b0468f', bg: '#f8e9f3' },
  { label: 'Slate', color: '#4b5563', bg: '#eceef1' },
];

/** Category colours are neutral-leaning placeholders; easy to re-theme later. */
export const CATEGORIES: CategoryDef[] = [
  { value: 'business', label: 'Business', color: '#2f5bd3', bg: '#e8eefc', isGoal: true },
  { value: 'content', label: 'Content', color: '#b0468f', bg: '#f8e9f3', isGoal: false },
  { value: 'career', label: 'Career', color: '#4b5563', bg: '#eceef1', isGoal: true },
  { value: 'finance', label: 'Finance', color: '#16845b', bg: '#e4f4ec', isGoal: true },
  { value: 'fitness', label: 'Fitness', color: '#d1551f', bg: '#fcebe2', isGoal: true },
  { value: 'spirituality', label: 'Spirituality', color: '#7a52c7', bg: '#efe9fa', isGoal: true },
  { value: 'personal_development', label: 'Personal development', color: '#0f8aa0', bg: '#e2f3f6', isGoal: true },
  { value: 'social', label: 'Social life', color: '#c28a12', bg: '#faf1dc', isGoal: true },
  { value: 'reflection', label: 'Reflection', color: '#6b6b6b', bg: '#efefef', isGoal: false },
  { value: 'personal', label: 'Personal', color: '#52525b', bg: '#efeff1', isGoal: false },
];
export const GOAL_CATEGORIES = CATEGORIES.filter((c) => c.isGoal !== false);

let activeCustom: CategoryDef[] = [];
export function setActiveCategories(custom?: CategoryDef[]) {
  activeCustom = Array.isArray(custom) ? custom : [];
}

export function getCategories(custom: CategoryDef[] = activeCustom): CategoryDef[] {
  const byVal = new Map<string, CategoryDef>();
  for (const c of CATEGORIES) byVal.set(c.value, c);
  for (const c of custom) {
    if (c?.value && c?.label) {
      const prev = byVal.get(c.value);
      byVal.set(c.value, { ...prev, ...c, isGoal: c.isGoal ?? prev?.isGoal ?? true });
    }
  }
  return [...byVal.values()];
}

export function getGoalCategories(custom: CategoryDef[] = activeCustom): CategoryDef[] {
  return getCategories(custom).filter((c) => c.isGoal !== false);
}

export const catMeta = (v?: string | null) => {
  const list = getCategories();
  return list.find((c) => c.value === v) ?? list[list.length - 1];
};

export const PRIORITIES: Option[] = [
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

export const TASK_STATUSES: Option[] = [
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'deferred', label: 'Deferred' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const GOAL_STATUSES: Option[] = [
  { value: 'not_started', label: 'Not started' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
];

export const PROGRESS_MODES: Option[] = [
  { value: 'milestones', label: 'Milestones completed' },
  { value: 'manual', label: 'Manual percentage' },
  { value: 'habit', label: 'Linked habit consistency' },
  { value: 'savings', label: 'Savings vs annual target' },
];

export const CONTENT_STATUSES: Option[] = [
  { value: 'idea', label: 'Idea' },
  { value: 'planned', label: 'Planned' },
  { value: 'ready', label: 'Ready for shooting' },
  { value: 'shot', label: 'Shot' },
  { value: 'editing', label: 'Editing' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'published', label: 'Published' },
];
export const CONTENT_FORMATS: Option[] = [
  { value: 'reel', label: 'Reel' },
  { value: 'carousel', label: 'Carousel' },
  { value: 'post', label: 'Post' },
  { value: 'story', label: 'Story' },
  { value: 'video', label: 'Long video' },
  { value: 'article', label: 'Article / newsletter' },
];
export const PLATFORMS = ['Instagram', 'LinkedIn', 'X (Twitter)', 'TikTok', 'YouTube', 'Threads', 'Facebook'];

export const PIPELINE: Option[] = [
  { value: 'identified', label: 'Identified' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'responded', label: 'Responded' },
  { value: 'interested', label: 'Interested' },
  { value: 'meeting', label: 'Meeting booked' },
  { value: 'proposal', label: 'Proposal sent' },
  { value: 'negotiation', label: 'Negotiation' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
];

export const OUTREACH_TYPES: Option[] = [
  { value: 'cold_dm', label: 'Cold DMs' },
  { value: 'cold_email', label: 'Cold emails' },
  { value: 'founder_engagement', label: 'Founder engagement' },
  { value: 'follow_up', label: 'Follow-ups' },
  { value: 'discovery_call', label: 'Discovery calls' },
  { value: 'consultation', label: 'Consultations' },
  { value: 'proposal', label: 'Proposals' },
];

export const COMPANY_STAGES: Option[] = ['Idea', 'Pre-seed', 'Seed', 'Series A', 'Series B+', 'Bootstrapped', 'SME', 'Enterprise'].map((v) => ({ value: v, label: v }));
export const LEAD_SOURCES: Option[] = ['Cold DM', 'Cold email', 'Referral', 'Product Clinic', 'Event', 'Content / inbound', 'Partnership', 'Website', 'Other'].map((v) => ({ value: v, label: v }));

export const GRANT_STATUSES: Option[] = [
  { value: 'researching', label: 'Researching' },
  { value: 'eligible', label: 'Eligible' },
  { value: 'preparing', label: 'Preparing application' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under review' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];

export const CLINIC_STATUSES: Option[] = [
  { value: 'planning', label: 'Planning' },
  { value: 'registration_open', label: 'Registration open' },
  { value: 'completed', label: 'Completed' },
  { value: 'postponed', label: 'Postponed' },
];

export const NETWORK_TYPES: Option[] = [
  { value: 'startup_event', label: 'Startup event' },
  { value: 'conference', label: 'Conference' },
  { value: 'meetup', label: 'Founder meetup' },
  { value: 'demo_day', label: 'Demo day' },
  { value: 'industry', label: 'Industry gathering' },
  { value: 'partnership', label: 'Strategic partnership' },
];
export const REGISTRATION_STATUSES: Option[] = [
  { value: 'interested', label: 'Interested' },
  { value: 'registered', label: 'Registered' },
  { value: 'attended', label: 'Attended' },
  { value: 'skipped', label: 'Skipped' },
  { value: 'active', label: 'Active partnership' },
];

export const RECRUIT_STATUSES: Option[] = [
  { value: 'on_hold', label: 'On hold (conditional)' },
  { value: 'evaluating', label: 'Evaluating need' },
  { value: 'open', label: 'Open — recruiting' },
  { value: 'interviewing', label: 'Interviewing' },
  { value: 'hired', label: 'Hired' },
  { value: 'closed', label: 'Closed' },
];
export const CANDIDATE_STAGES: Option[] = [
  { value: 'applied', label: 'Applied' },
  { value: 'screening', label: 'Screening' },
  { value: 'interview', label: 'Interview' },
  { value: 'offer', label: 'Offer' },
  { value: 'hired', label: 'Hired' },
  { value: 'rejected', label: 'Rejected' },
];

export const AD_PLATFORMS = ['Meta (Instagram/Facebook)', 'LinkedIn', 'Google', 'X (Twitter)', 'TikTok', 'Other'];

export const BOOK_STATUSES: Option[] = [
  { value: 'to_read', label: 'To read' },
  { value: 'reading', label: 'Reading' },
  { value: 'finished', label: 'Finished' },
  { value: 'paused', label: 'Paused' },
];

export const label = (opts: Option[], v?: string | null) => opts.find((o) => o.value === v)?.label ?? v ?? '';

export const naira = (n: number | string | null | undefined) =>
  n == null || n === '' ? '—' : `₦${Number(n).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
