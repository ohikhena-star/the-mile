export interface Option {
  value: string;
  label: string;
}

/** Category colours are neutral-leaning placeholders; easy to re-theme later. */
export const CATEGORIES: (Option & { color: string; bg: string })[] = [
  { value: 'business', label: 'Business', color: '#2f5bd3', bg: '#e8eefc' },
  { value: 'content', label: 'Content', color: '#b0468f', bg: '#f8e9f3' },
  { value: 'career', label: 'Career', color: '#4b5563', bg: '#eceef1' },
  { value: 'finance', label: 'Finance', color: '#16845b', bg: '#e4f4ec' },
  { value: 'fitness', label: 'Fitness', color: '#d1551f', bg: '#fcebe2' },
  { value: 'spirituality', label: 'Spirituality', color: '#7a52c7', bg: '#efe9fa' },
  { value: 'personal_development', label: 'Personal development', color: '#0f8aa0', bg: '#e2f3f6' },
  { value: 'social', label: 'Social life', color: '#c28a12', bg: '#faf1dc' },
  { value: 'reflection', label: 'Reflection', color: '#6b6b6b', bg: '#efefef' },
  { value: 'personal', label: 'Personal', color: '#52525b', bg: '#efeff1' },
];
export const GOAL_CATEGORIES = CATEGORIES.filter((c) => !['content', 'reflection', 'personal'].includes(c.value));

export const catMeta = (v?: string | null) => CATEGORIES.find((c) => c.value === v) ?? CATEGORIES[CATEGORIES.length - 1];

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
