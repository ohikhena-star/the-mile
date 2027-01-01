import { beforeAll, describe, expect, it } from 'vitest';

process.env.PGLITE_DIR = 'memory';
const { handle } = await import('../server/app.js');

let cookie = '';
const call = async (method: string, path: string, body?: unknown) => {
  const res = await handle({ method, path, body, headers: { cookie, 'x-os27': '1' }, secure: false });
  const set = res.headers?.['Set-Cookie'];
  if (set) cookie = set.split(';')[0];
  return res as { status: number; body: any };
};

describe('API', () => {
  beforeAll(async () => {
    const s = await call('GET', '/auth/status');
    expect(s.status).toBe(200);
    expect(s.body.hasUser).toBe(false);
  }, 60000);

  it('rejects unauthenticated access', async () => {
    const saved = cookie;
    cookie = '';
    const r = await call('GET', '/bootstrap');
    expect(r.status).toBe(401);
    cookie = saved;
  });

  it('sets up the owner and seeds the 2027 plan', async () => {
    const r = await call('POST', '/auth/setup', { name: 'Tester', email: 'me@example.com', password: 'password123' });
    expect(r.status).toBe(200);
    const again = await call('POST', '/auth/setup', { name: 'X', email: 'x@example.com', password: 'password123' });
    expect(again.status).toBe(409);
    const b = await call('GET', '/bootstrap');
    expect(b.status).toBe(200);
    const d = b.body.data;
    expect(d.quarters).toHaveLength(4);
    expect(d.goals.find((g: any) => g.is_main).title).toBe('Scale Omeu HQ');
    expect(d.goal_milestones.length).toBe(25);
    expect(d.product_clinics).toHaveLength(4);
    expect(d.habits).toHaveLength(4);
    expect(d.recurring_tasks.find((r: any) => r.title === 'Gym session').start_date).toBe('2027-02-01');
    expect(d.recurring_tasks[0].start_time).toMatch(/^\d\d:\d\d/);
    expect(d.task_occurrences).toHaveLength(0); // no fake history
    expect(d.habit_logs).toHaveLength(0);
    expect(d.financial_goals).toHaveLength(3);
  }, 60000);

  it('full workflow: goal -> task -> complete -> reflection', async () => {
    const g = await call('POST', '/data/goals', { title: 'Test goal', category: 'career' });
    expect(g.status).toBe(201);
    const t = await call('POST', '/data/tasks', { title: 'Test task', goal_id: g.body.row.id, due_date: '2027-01-05', start_time: '10:00' });
    expect(t.status).toBe(201);
    expect(t.body.row.goal_id).toBe(g.body.row.id);
    const taskId = t.body.row.id;
    const rid = crypto.randomUUID();
    const c = await call('POST', '/batch', {
      ops: [
        { op: 'update', table: 'tasks', id: taskId, data: { status: 'completed', completed_at: new Date().toISOString() } },
        { op: 'insert', table: 'reflections', data: { id: rid, task_id: taskId, title: 'Test task', kind: 'general', entry_date: '2027-01-05', answers: { q1: 'Did it' } } },
      ],
    });
    expect(c.status).toBe(200);
    const b = await call('GET', '/bootstrap');
    const refl = b.body.data.reflections.find((r: any) => r.id === rid);
    expect(refl.task_id).toBe(taskId);
    expect(refl.answers.q1).toBe('Did it');
    expect(b.body.data.tasks.find((x: any) => x.id === taskId).status).toBe('completed');
  });

  it('upserts occurrences without duplicates', async () => {
    const b = await call('GET', '/bootstrap');
    const rec = b.body.data.recurring_tasks.find((r: any) => r.title === 'Send cold DMs');
    const row = { recurring_id: rec.id, occurrence_date: '2027-01-04', scheduled_date: '2027-01-04', status: 'completed' };
    await call('POST', '/batch', { ops: [{ op: 'upsert', table: 'task_occurrences', data: { id: crypto.randomUUID(), ...row } }] });
    await call('POST', '/batch', { ops: [{ op: 'upsert', table: 'task_occurrences', data: { id: crypto.randomUUID(), ...row, status: 'in_progress' } }] });
    const b2 = await call('GET', '/bootstrap');
    const occ = b2.body.data.task_occurrences.filter((o: any) => o.recurring_id === rec.id);
    expect(occ).toHaveLength(1);
    expect(occ[0].status).toBe('in_progress');
  });

  it('validates input', async () => {
    expect((await call('POST', '/data/users', { name: 'x' })).status).toBe(404);
    expect((await call('POST', '/data/savings_transactions', { type: 'deposit', amount: -5, tx_date: '2027-01-01', account_id: crypto.randomUUID() })).status).toBe(400);
    expect((await call('PATCH', '/data/tasks/not-a-uuid', { title: 'x' })).status).toBe(400);
  });

  it('refuses foreign references not owned by the user', async () => {
    const t = await call('POST', '/data/tasks', { title: 'x', goal_id: crypto.randomUUID() });
    expect(t.status).toBe(201);
    expect(t.body.row.goal_id).toBeNull();
  });

  it('allows public user registration and password reset', async () => {
    const saved = cookie;
    cookie = '';
    const reg = await call('POST', '/auth/register', { name: 'Public User', email: 'public@example.com', password: 'password123' });
    expect(reg.status).toBe(200);
    expect(reg.body.user.email).toBe('public@example.com');
    const b = await call('GET', '/bootstrap');
    expect(b.status).toBe(200);
    expect(b.body.data.quarters).toHaveLength(4);
    expect(b.body.data.goals).toHaveLength(0);

    const fp = await call('POST', '/auth/forgot-password', { email: 'public@example.com' });
    expect(fp.status).toBe(200);
    expect(fp.body.resetCode).toMatch(/^\d{6}$/);

    const rp = await call('POST', '/auth/reset-password', { email: 'public@example.com', code: fp.body.resetCode, password: 'newpassword123' });
    expect(rp.status).toBe(200);

    const login = await call('POST', '/auth/login', { email: 'public@example.com', password: 'newpassword123' });
    expect(login.status).toBe(200);
    cookie = saved;
  });
});
