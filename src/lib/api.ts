import type { BatchOp, Data, Row, TableName, User } from './types';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'x-os27': '1' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Network error — check your connection and try again.');
  }
  let payload: any = null;
  try {
    payload = await res.json();
  } catch {
    /* empty */
  }
  if (!res.ok) throw new ApiError(res.status, payload?.error ?? `Request failed (${res.status})`);
  return payload as T;
}

export const api = {
  status: () => request<{ hasUser: boolean; user: User | null; db: string }>('GET', '/auth/status'),
  setup: (b: { name: string; email: string; password: string }) => request<{ user: User }>('POST', '/auth/setup', b),
  register: (b: { name: string; email: string; password: string }) => request<{ user: User }>('POST', '/auth/register', b),
  login: (b: { email: string; password: string }) => request<{ user: User }>('POST', '/auth/login', b),
  forgotPassword: (b: { email: string }) => request<{ ok: boolean; resetCode?: string }>('POST', '/auth/forgot-password', b),
  resetPassword: (b: { email: string; code: string; password: string }) => request<{ user: User }>('POST', '/auth/reset-password', b),
  logout: () => request('POST', '/auth/logout', {}),
  bootstrap: () => request<{ user: User; data: Data }>('GET', '/bootstrap'),
  updateProfile: (b: { name?: string; settings?: unknown }) => request<{ user: User }>('PATCH', '/profile', b),
  changePassword: (b: { current: string; next: string }) => request('POST', '/profile/password', b),
  deleteAccount: (b: { password: string }) => request('DELETE', '/profile', b),
  insert: (table: TableName, data: Row) => request<{ row: Row }>('POST', `/data/${table}`, data),
  update: (table: TableName, id: string, data: Partial<Row>) => request<{ row: Row }>('PATCH', `/data/${table}/${id}`, data),
  remove: (table: TableName, id: string) => request('DELETE', `/data/${table}/${id}`),
  batch: (ops: BatchOp[]) => request('POST', '/batch', { ops }),
  socialStatus: () =>
    request<{
      providers: Record<
        'youtube' | 'instagram',
        { configured: boolean; connected: boolean; accountName: string | null; lastSyncedAt: string | null; callbackUrl: string }
      >;
    }>('GET', '/social/status'),
  socialConnect: (provider: 'youtube' | 'instagram') => request<{ url: string }>('POST', `/social/connect/${provider}`, {}),
  socialSync: (provider?: 'youtube' | 'instagram') =>
    request<{ ok: boolean; synced: number; errors: Record<string, string> }>('POST', '/social/sync', provider ? { provider } : {}),
  socialDisconnect: (provider: 'youtube' | 'instagram') => request<{ ok: boolean }>('DELETE', `/social/${provider}`),
  loadDemo: () => request<{ ok: boolean }>('POST', '/demo/load', {}),
  clearDemo: () => request<{ ok: boolean }>('POST', '/demo/clear', {}),
  aiGoalPlan: (b: { title: string; description?: string | null; milestones?: string[]; weeks: number; daysPerWeek: number; dailyFocus?: string }) =>
    request<{ ok: boolean; configured?: boolean; weekly?: string[]; daily?: string[]; error?: string }>('POST', '/goals/ai-plan', b),
  track: (event: string, path: string) => request<{ ok: boolean }>('POST', '/track', { event, path }),
  adminOverview: () =>
    request<{
      summary: {
        totalUsers: number;
        newSignups7d: number;
        newLogins7d: number;
        activeUsers: number;
        coolingUsers: number;
        inactiveUsers: number;
      };
      funnel: { stage: string; count: number }[];
      dropOffScreens: { path: string; count: number }[];
      screenViews: { path: string; views: number; users: number }[];
      users: {
        id: string;
        name: string;
        email: string;
        created_at: string;
        last_login_at: string | null;
        last_seen_at: string | null;
        login_count: number;
        goals_count: number;
        tasks_count: number;
        completed_count: number;
        last_path: string | null;
        activity_status: 'active' | 'cooling' | 'inactive';
        is_new_7d: boolean;
      }[];
    }>('GET', '/admin/overview'),
  adminDeleteUser: (id: string) => request<{ ok: boolean }>('DELETE', `/admin/users/${id}`),
};
