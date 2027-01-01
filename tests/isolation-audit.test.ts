import { describe, expect, it } from 'vitest';

process.env.PGLITE_DIR = 'memory';
const { handle } = await import('../server/app.js');

async function callAs(cookie: string, method: string, path: string, body?: unknown) {
  const res = await handle({
    method,
    path,
    body,
    headers: { cookie, 'x-os27': '1' },
    secure: false,
  });
  const set = res.headers?.['Set-Cookie'];
  const nextCookie = set ? set.split(';')[0] : cookie;
  return { status: res.status, body: res.body as any, cookie: nextCookie };
}

describe('Two-User Data Isolation & IDOR Audit', () => {
  it('strictly isolates User A and User B across all reads, writes, deletes, FKs, preferences, and stats', async () => {
    // 1. Register User A
    const regA = await callAs('', 'POST', '/auth/register', {
      name: 'User A',
      email: 'usera@example.com',
      password: 'passwordA123',
    });
    expect(regA.status).toBe(200);
    const cookieA = regA.cookie;

    const bootA0 = await callAs(cookieA, 'GET', '/bootstrap');
    const q1A = bootA0.body.data.quarters.find((q: any) => q.quarter === 1);

    // User A creates goals, milestones, tasks, reflections, progress, and preferences
    const gA1 = await callAs(cookieA, 'POST', '/data/goals', {
      title: 'User A Secret Goal',
      category: 'fitness',
      progress_mode: 'manual',
      progress: 75,
    });
    expect(gA1.status).toBe(201);

    const mA1 = await callAs(cookieA, 'POST', '/data/goal_milestones', {
      goal_id: gA1.body.row.id,
      quarter_id: q1A.id,
      title: 'User A Milestone 1',
      done: true,
    });
    expect(mA1.status).toBe(201);

    const tA1 = await callAs(cookieA, 'POST', '/data/tasks', {
      title: 'User A Daily Task',
      goal_id: gA1.body.row.id,
      due_date: '2027-01-10',
      status: 'completed',
    });
    expect(tA1.status).toBe(201);

    const rA1 = await callAs(cookieA, 'POST', '/data/reflections', {
      task_id: tA1.body.row.id,
      goal_id: gA1.body.row.id,
      kind: 'fitness',
      title: 'User A Private Reflection',
      entry_date: '2027-01-10',
      note: '<p>Private A</p>',
      answers: {},
    });
    expect(rA1.status).toBe(201);

    const hA1 = await callAs(cookieA, 'POST', '/data/habits', {
      name: 'User A Habit',
      category: 'fitness',
      start_date: '2027-01-01',
    });
    expect(hA1.status).toBe(201);

    const prefA = await callAs(cookieA, 'PATCH', '/profile', {
      name: 'User A Updated',
      settings: { ...bootA0.body.user.settings, yearTheme: 'User A Private Theme' },
    });
    expect(prefA.status).toBe(200);

    // 2. Register User B
    const regB = await callAs('', 'POST', '/auth/register', {
      name: 'User B',
      email: 'userb@example.com',
      password: 'passwordB123',
    });
    expect(regB.status).toBe(200);
    const cookieB = regB.cookie;

    const bootB0 = await callAs(cookieB, 'GET', '/bootstrap');
    const q1B = bootB0.body.data.quarters.find((q: any) => q.quarter === 1);

    const gB1 = await callAs(cookieB, 'POST', '/data/goals', {
      title: 'User B Secret Goal',
      category: 'career',
      progress_mode: 'manual',
      progress: 20,
    });
    expect(gB1.status).toBe(201);

    const mB1 = await callAs(cookieB, 'POST', '/data/goal_milestones', {
      goal_id: gB1.body.row.id,
      quarter_id: q1B.id,
      title: 'User B Milestone 1',
      done: false,
    });
    expect(mB1.status).toBe(201);

    const tB1 = await callAs(cookieB, 'POST', '/data/tasks', {
      title: 'User B Daily Task',
      goal_id: gB1.body.row.id,
      due_date: '2027-01-10',
      status: 'not_started',
    });
    expect(tB1.status).toBe(201);

    // 3. Read & Dashboard Stats Isolation (A vs B)
    const bootA1 = await callAs(cookieA, 'GET', '/bootstrap');
    const bootB1 = await callAs(cookieB, 'GET', '/bootstrap');
    const expA = await callAs(cookieA, 'GET', '/export');
    const expB = await callAs(cookieB, 'GET', '/export');

    expect(bootA1.body.data.goals.map((g: any) => g.title)).toEqual(['User A Secret Goal']);
    expect(bootB1.body.data.goals.map((g: any) => g.title)).toEqual(['User B Secret Goal']);
    expect(bootA1.body.data.tasks.map((t: any) => t.title)).toEqual(['User A Daily Task']);
    expect(bootB1.body.data.tasks.map((t: any) => t.title)).toEqual(['User B Daily Task']);
    expect(bootA1.body.data.reflections.map((r: any) => r.title)).toEqual(['User A Private Reflection']);
    expect(bootB1.body.data.reflections).toHaveLength(0);
    expect(bootA1.body.user.settings.yearTheme).toBe('User A Private Theme');
    expect(bootB1.body.user.settings.yearTheme).toBe('Focus. Build. Become.');
    expect(JSON.stringify(expA.body)).not.toContain('User B');
    expect(JSON.stringify(expB.body)).not.toContain('User A');

    // 4. User A attempts to modify/delete User B's records (IDOR)
    expect((await callAs(cookieA, 'PATCH', `/data/goals/${gB1.body.row.id}`, { title: 'Hacked B' })).status).toBe(404);
    expect((await callAs(cookieA, 'PATCH', `/data/goal_milestones/${mB1.body.row.id}`, { done: true })).status).toBe(404);
    expect((await callAs(cookieA, 'PATCH', `/data/tasks/${tB1.body.row.id}`, { status: 'completed' })).status).toBe(404);

    expect((await callAs(cookieA, 'DELETE', `/data/goals/${gB1.body.row.id}`)).status).toBe(404);
    expect((await callAs(cookieA, 'DELETE', `/data/goal_milestones/${mB1.body.row.id}`)).status).toBe(404);
    expect((await callAs(cookieA, 'DELETE', `/data/tasks/${tB1.body.row.id}`)).status).toBe(404);

    // Batch update/delete/upsert targeting User B's IDs
    await callAs(cookieA, 'POST', '/batch', {
      ops: [
        { op: 'update', table: 'goals', id: gB1.body.row.id, data: { title: 'Batch Hacked B' } },
        { op: 'delete', table: 'tasks', id: tB1.body.row.id },
      ],
    });

    // 5. User B attempts to modify/delete User A's records (Reverse IDOR)
    expect((await callAs(cookieB, 'PATCH', `/data/goals/${gA1.body.row.id}`, { title: 'Hacked A', progress: 0 })).status).toBe(404);
    expect((await callAs(cookieB, 'PATCH', `/data/goal_milestones/${mA1.body.row.id}`, { done: false })).status).toBe(404);
    expect((await callAs(cookieB, 'PATCH', `/data/tasks/${tA1.body.row.id}`, { title: 'Hacked Task A' })).status).toBe(404);
    expect((await callAs(cookieB, 'PATCH', `/data/reflections/${rA1.body.row.id}`, { note: 'Hacked' })).status).toBe(404);

    expect((await callAs(cookieB, 'DELETE', `/data/goals/${gA1.body.row.id}`)).status).toBe(404);
    expect((await callAs(cookieB, 'DELETE', `/data/reflections/${rA1.body.row.id}`)).status).toBe(404);

    // Spoofing user_id and cross-user foreign keys
    const spoof = await callAs(cookieB, 'POST', '/data/tasks', {
      user_id: bootA1.body.user.id,
      goal_id: gA1.body.row.id,
      title: 'Spoof attempt',
    });
    expect(spoof.status).toBe(201);
    expect(spoof.body.row.user_id).toBe(bootB1.body.user.id);
    expect(spoof.body.row.goal_id).toBeNull();

    // Cross-user habit_log upsert rejected
    const badHabitLog = await callAs(cookieB, 'POST', '/batch', {
      ops: [{ op: 'upsert', table: 'habit_logs', data: { id: crypto.randomUUID(), habit_id: hA1.body.row.id, log_date: '2027-01-01', done: true } }],
    });
    expect(badHabitLog.status).toBe(400);

    // Verify User A and User B data remained completely intact
    const bootA2 = await callAs(cookieA, 'GET', '/bootstrap');
    const bootB2 = await callAs(cookieB, 'GET', '/bootstrap');

    expect(bootA2.body.data.goals.find((g: any) => g.id === gA1.body.row.id)).toMatchObject({
      title: 'User A Secret Goal',
      progress: 75,
    });
    expect(bootA2.body.data.goal_milestones.find((m: any) => m.id === mA1.body.row.id).done).toBe(true);
    expect(bootA2.body.data.tasks.find((t: any) => t.id === tA1.body.row.id).status).toBe('completed');
    expect(bootA2.body.data.reflections.find((r: any) => r.id === rA1.body.row.id).note).toBe('<p>Private A</p>');

    expect(bootB2.body.data.goals.find((g: any) => g.id === gB1.body.row.id)).toMatchObject({
      title: 'User B Secret Goal',
      progress: 20,
    });
    expect(bootB2.body.data.goal_milestones.find((m: any) => m.id === mB1.body.row.id).done).toBe(false);
    expect(bootB2.body.data.tasks.find((t: any) => t.id === tB1.body.row.id).status).toBe('not_started');
  }, 60000);
});
