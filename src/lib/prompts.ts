export interface Prompt {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'yesno' | 'scale';
  placeholder?: string;
}

export interface ReflectionKind {
  value: string;
  label: string;
  prompts: Prompt[];
  /** outreach_activities type to log when a numeric "contacted" answer is provided */
  logsOutreach?: string;
}

export const REFLECTION_KINDS: ReflectionKind[] = [
  {
    value: 'outreach',
    label: 'Cold outreach',
    logsOutreach: 'cold_dm',
    prompts: [
      { key: 'contacted', label: 'How many people did I contact?', type: 'number' },
      { key: 'responses', label: 'Did anyone respond? (how many)', type: 'number' },
      { key: 'outcome', label: 'What was the outcome?' },
      { key: 'learned', label: 'What did I learn?' },
      { key: 'improve', label: 'What can I improve?' },
    ],
  },
  {
    value: 'bizdev',
    label: 'Business development',
    logsOutreach: 'founder_engagement',
    prompts: [
      { key: 'contacted', label: 'How many founders/people did I engage?', type: 'number' },
      { key: 'responses', label: 'Did anyone respond? (how many)', type: 'number' },
      { key: 'outcome', label: 'What was the outcome?' },
      { key: 'learned', label: 'What did I learn?' },
      { key: 'improve', label: 'What can I improve?' },
    ],
  },
  {
    value: 'content',
    label: 'Content creation',
    prompts: [
      { key: 'created', label: 'What did I create?' },
      { key: 'objective', label: 'Did I achieve the intended objective?', type: 'yesno' },
      { key: 'challenges', label: 'What challenges did I encounter?' },
      { key: 'improve', label: 'What should I improve next time?' },
    ],
  },
  {
    value: 'grant',
    label: 'Grant application',
    prompts: [
      { key: 'opportunity', label: 'Which opportunity did I apply for?' },
      { key: 'learned', label: 'What did I learn during the process?' },
      { key: 'next', label: 'What is the next action?' },
    ],
  },
  {
    value: 'fitness',
    label: 'Fitness',
    prompts: [
      { key: 'completed', label: 'Did I complete my workout?', type: 'yesno' },
      { key: 'feel', label: 'How did I feel?', type: 'scale' },
      { key: 'progress', label: 'What progress did I notice?' },
    ],
  },
  {
    value: 'spiritual',
    label: 'Spiritual',
    prompts: [
      { key: 'read', label: 'What did I read?' },
      { key: 'learned', label: 'What did I learn?' },
      { key: 'stood_out', label: 'What stood out to me?' },
      { key: 'apply', label: 'What can I apply to my life?' },
    ],
  },
  {
    value: 'general',
    label: 'General',
    prompts: [
      { key: 'accomplished', label: 'What did I accomplish?' },
      { key: 'went_well', label: 'What went well?' },
      { key: 'challenging', label: 'What was challenging?' },
      { key: 'learned', label: 'What did I learn?' },
      { key: 'next', label: 'What is my next step?' },
    ],
  },
];

export const reflectionKind = (v?: string | null): ReflectionKind =>
  REFLECTION_KINDS.find((k) => k.value === v) ?? REFLECTION_KINDS[REFLECTION_KINDS.length - 1];

/** Default reflection template for a task category/title when none is configured. */
export function kindForCategory(category?: string | null, explicit?: string | null, title?: string | null): string {
  if (explicit && REFLECTION_KINDS.some((k) => k.value === explicit)) return explicit;
  const t = (title ?? '').toLowerCase();
  if (/\b(cold dm|outreach|dm'?s|reach out|follow ?up)\b/.test(t)) return 'outreach';
  if (/\b(founder|client|partner|pitch|sales|lead|business dev)\b/.test(t)) return 'bizdev';
  if (/\b(grant|fellowship|scholarship|application|apply for)\b/.test(t)) return 'grant';
  if (/\b(pray|bible|church|devotion|fast|meditat|worship|sermon)\b/.test(t)) return 'spiritual';
  if (/\b(workout|gym|run|jog|exercise|stretch|pushup|cardio|lift)\b/.test(t)) return 'fitness';
  if (/\b(post|reel|video|youtube|content|tiktok|newsletter|article|tweet)\b/.test(t)) return 'content';
  switch (category) {
    case 'content': return 'content';
    case 'fitness': return 'fitness';
    case 'spirituality': return 'spiritual';
    case 'business': return 'bizdev';
    default: return 'general';
  }
}

/** Returns prompts tailored to the specific task title when available. */
export function promptsForTask(kind: string, taskTitle?: string | null): Prompt[] {
  const base = reflectionKind(kind).prompts;
  const cleanTitle = taskTitle?.trim();
  if (!cleanTitle) return base;
  if (kind === 'general') {
    return [
      { key: 'accomplished', label: `What did I finish or learn in "${cleanTitle}"?` },
      { key: 'went_well', label: `What went well with "${cleanTitle}"?` },
      { key: 'challenging', label: `What was challenging or needs another pass?` },
      { key: 'next', label: `What is my next step after "${cleanTitle}"?` },
    ];
  }
  return [
    { key: 'task_focus', label: `Key outcome from "${cleanTitle}"?` },
    ...base,
  ];
}

export const JOURNAL_KINDS = [
  {
    value: 'daily',
    label: 'Daily reflection',
    prompts: [
      { key: 'went_well', label: 'What went well today?' },
      { key: 'challenged', label: 'What challenged me?' },
      { key: 'learned', label: 'What did I learn?' },
      { key: 'grateful', label: 'What am I grateful for?' },
      { key: 'better', label: 'What could I do better tomorrow?' },
    ],
  },
  {
    value: 'weekly',
    label: 'Weekly reflection',
    prompts: [
      { key: 'accomplishments', label: 'What were my biggest accomplishments?' },
      { key: 'incomplete', label: 'What tasks did I not complete?' },
      { key: 'slowed', label: 'What slowed me down?' },
      { key: 'progress', label: 'How did I progress towards my goals?' },
      { key: 'attention', label: 'What needs attention next week?' },
    ],
  },
  {
    value: 'monthly',
    label: 'Monthly reflection',
    prompts: [
      { key: 'accomplished', label: 'What did I accomplish this month?' },
      { key: 'goals', label: 'Did I achieve my monthly goals?' },
      { key: 'omeu', label: 'How did your business perform?' },
      { key: 'saved', label: 'How much did I save?' },
      { key: 'habits', label: 'How consistent was I with my habits?' },
      { key: 'learned', label: 'What did I learn?' },
      { key: 'change', label: 'What should change next month?' },
    ],
  },
  {
    value: 'quarterly',
    label: 'Quarterly review',
    prompts: [
      { key: 'business', label: 'Business — how did your business progress?' },
      { key: 'career', label: 'Career — how did I grow in my 9–5 role?' },
      { key: 'finances', label: 'Finances — savings, car fund and spending?' },
      { key: 'fitness', label: 'Fitness — how consistent was my gym routine?' },
      { key: 'spirituality', label: 'Spirituality — prayer, reading and study?' },
      { key: 'personal_development', label: 'Personal development — mentorship, books, learning?' },
      { key: 'social', label: 'Social life — outings and relationships?' },
      { key: 'next_quarter', label: 'What will I focus on next quarter?' },
    ],
  },
  { value: 'private', label: 'Private entry', prompts: [] as { key: string; label: string }[] },
] as const;

export type JournalKind = (typeof JOURNAL_KINDS)[number]['value'];
export const journalKind = (v: string) => JOURNAL_KINDS.find((k) => k.value === v) ?? JOURNAL_KINDS[0];
