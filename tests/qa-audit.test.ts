import { beforeAll, describe, expect, it } from 'vitest';

process.env.PGLITE_DIR = 'memory';
const { handle } = await import('../server/app.js');

let cookie = '';
const call = async (method: string, path: string, body?: unknown, customCookie?: string) => {
  const res = await handle({
    method,
    path,
    body,
    headers: { cookie: customCookie ?? cookie, 'x-os27': '1' },
    secure: false,
  });
  const set = res.headers?.['Set-Cookie'];
  if (set && customCookie === undefined) cookie = set.split(';')[0];
  return res as { status: number; body: any; headers?: Record<string, string> };
};

describe('Comprehensive QA Audit', () => {
  beforeAll(async () => {
    const s = await call('GET', '/auth/status');
    expect(s.status).toBe(200);
  }, 60000);

  it('rejects empty, invalid, and duplicate registrations', async () => {
    expect((await call('POST', '/auth/register', { name: '', email: 'a@b.com', password: 'password123' }, '')).status).toBe(400);
    expect((await call('POST', '/auth/register', { name: 'QA', email: 'not-an-email', password: 'password123' }, '')).status).toBe(400);
    expect((await call('POST', '/auth/register', { name: 'QA', email: 'qa@example.com', password: 'short' }, '')).status).toBe(400);

    const ok = await call('POST', '/auth/register', { name: 'QA Engineer', email: 'QA@Example.com', password: 'password123' });
    expect(ok.status).toBe(200);
    expect(ok.body.user.email).toBe('qa@example.com');

    const dup = await call('POST', '/auth/register', { name: 'QA 2', email: 'qa@example.com', password: 'password123' }, '');
    expect(dup.status).toBe(409);
  });

  it('handles login, wrong credentials, logout, and expired sessions', async () => {
    expect((await call('POST', '/auth/login', { email: 'qa@example.com', password: 'wrong' }, '')).status).toBe(401);
    expect((await call('POST', '/auth/login', { email: 'nobody@example.com', password: 'password123' }, '')).status).toBe(401);

    const loggedOut = await call('POST', '/auth/logout', {});
    expect(loggedOut.status).toBe(200);
    expect((await call('GET', '/bootstrap', undefined, '')).status).toBe(401);
    expect((await call('GET', '/bootstrap', undefined, 'os27_session=tampered.token')).status).toBe(401);

    const login = await call('POST', '/auth/login', { email: '  qa@example.com ', password: 'password123' });
    expect(login.status).toBe(200);
    expect(login.body.user.name).toBe('QA Engineer');
  });

  it('handles password reset edge cases, OTP lockout, session revocation, and hides __reset', async () => {
    // Uniform 200 prevents account enumeration
    const unknownFp = await call('POST', '/auth/forgot-password', { email: 'missing@example.com' }, '');
    expect(unknownFp.status).toBe(200);
    expect(unknownFp.body.resetCode).toBeUndefined();

    const oldSessionCookie = cookie;
    const fp = await call('POST', '/auth/forgot-password', { email: 'qa@example.com' }, '');
    expect(fp.status).toBe(200);
    expect(fp.body.resetCode).toMatch(/^\d{6}$/);

    // Verify __reset is never leaked in /bootstrap
    const boot = await call('GET', '/bootstrap');
    expect(boot.status).toBe(200);
    expect(boot.body.user.settings.__reset).toBeUndefined();

    // 5 failed OTP attempts lock out and invalidate the OTP
    for (let i = 0; i < 4; i++) {
      expect((await call('POST', '/auth/reset-password', { email: 'qa@example.com', code: '000000', password: 'newpassword123' }, '')).status).toBe(400);
    }
    expect((await call('POST', '/auth/reset-password', { email: 'qa@example.com', code: '000000', password: 'newpassword123' }, '')).status).toBe(429);
    // Previously valid code is now invalidated
    expect((await call('POST', '/auth/reset-password', { email: 'qa@example.com', code: fp.body.resetCode, password: 'newpassword123' }, '')).status).toBe(400);

    // Request a fresh OTP and complete reset
    const fp2 = await call('POST', '/auth/forgot-password', { email: 'qa@example.com' }, '');
    const rp = await call('POST', '/auth/reset-password', { email: 'qa@example.com', code: fp2.body.resetCode, password: 'newpassword123' });
    expect(rp.status).toBe(200);

    // Old session cookie issued before reset is now revoked (401)
    expect((await call('GET', '/bootstrap', undefined, oldSessionCookie)).status).toBe(401);
    expect((await call('POST', '/auth/login', { email: 'qa@example.com', password: 'password123' }, '')).status).toBe(401);
    expect((await call('POST', '/auth/login', { email: 'qa@example.com', password: 'newpassword123' })).status).toBe(200);
  });

  it('persists goals, milestones, tasks, habits, calendar, notes, reflections, finance, and settings across reloads', async () => {
    const b0 = await call('GET', '/bootstrap');
    const q1 = b0.body.data.quarters.find((q: any) => q.quarter === 1);
    const acc = b0.body.data.financial_accounts[0];

    // Goal + milestone
    const g = await call('POST', '/data/goals', { title: 'Run Marathon', category: 'fitness', progress_mode: 'milestones' });
    expect(g.status).toBe(201);
    const m = await call('POST', '/data/goal_milestones', { goal_id: g.body.row.id, quarter_id: q1.id, title: '10km run' });
    expect(m.status).toBe(201);
    expect((await call('PATCH', `/data/goal_milestones/${m.body.row.id}`, { done: true })).status).toBe(200);

    // Task + completion + reflection + title update
    const t = await call('POST', '/data/tasks', { title: 'Morning 5km', category: 'fitness', due_date: '2027-01-10', status: 'not_started' });
    expect(t.status).toBe(201);
    expect((await call('PATCH', `/data/tasks/${t.body.row.id}`, { status: 'completed' })).status).toBe(200);
    const r = await call('POST', '/data/reflections', { task_id: t.body.row.id, kind: 'fitness', title: 'Initial', entry_date: '2027-01-10', note: '<p>Felt strong</p>', answers: {} });
    expect(r.status).toBe(201);
    expect((await call('PATCH', `/data/reflections/${r.body.row.id}`, { title: 'Updated title' })).status).toBe(200);

    // Habit + duplicate log upsert
    const h = await call('POST', '/data/habits', { name: 'Read 20 mins', category: 'learning', start_date: '2027-01-01', target_days: [0, 1, 2, 3, 4, 5, 6] });
    expect(h.status).toBe(201);
    await call('POST', '/batch', { ops: [{ op: 'upsert', table: 'habit_logs', data: { id: crypto.randomUUID(), habit_id: h.body.row.id, log_date: '2027-01-01', done: true } }] });
    await call('POST', '/batch', { ops: [{ op: 'upsert', table: 'habit_logs', data: { id: crypto.randomUUID(), habit_id: h.body.row.id, log_date: '2027-01-01', done: true } }] });

    // Calendar event & note
    expect((await call('POST', '/data/calendar_events', { title: 'Check-in', event_date: '2027-01-12', category: 'personal' })).status).toBe(201);
    expect((await call('POST', '/data/journal_entries', { kind: 'daily', period_date: '2027-01-01', title: 'Day 1 Note', body: '<p>Great start</p>', answers: {} })).status).toBe(201);

    // Finance validation & persistence
    expect((await call('POST', '/data/savings_transactions', { account_id: acc.id, type: 'deposit', amount: 0, tx_date: '2027-01-01' })).status).toBe(400);
    expect((await call('POST', '/data/savings_transactions', { account_id: acc.id, type: 'deposit', amount: 50000, tx_date: '2027-01-01' })).status).toBe(201);

    // Settings & export
    expect((await call('PATCH', '/profile', { name: '' })).status).toBe(400);
    expect((await call('PATCH', '/profile', { name: 'QA Updated' })).status).toBe(200);
    expect((await call('POST', '/profile/password', { current: 'wrongpass', next: 'another123' })).status).toBe(400);
    const exp = await call('GET', '/export');
    expect(exp.status).toBe(200);
    expect(exp.body.user.name).toBe('QA Updated');

    // Re-bootstrap simulates page refresh
    const b1 = await call('GET', '/bootstrap');
    expect(b1.status).toBe(200);
    expect(b1.body.data.goals.some((x: any) => x.title === 'Run Marathon')).toBe(true);
    expect(b1.body.data.goal_milestones.find((x: any) => x.id === m.body.row.id).done).toBe(true);
    expect(b1.body.data.reflections.find((x: any) => x.id === r.body.row.id).title).toBe('Updated title');
    expect(b1.body.data.habit_logs.filter((x: any) => x.habit_id === h.body.row.id)).toHaveLength(1);
    expect(b1.body.data.savings_transactions).toHaveLength(1);
  });
});
