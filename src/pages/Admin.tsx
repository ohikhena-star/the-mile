import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import { Badge, EmptyState, Modal, PageHeader, ProgressBar, Tabs } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate } from '@/lib/dates';
import { toast, useUser } from '@/lib/store';

type AdminData = Awaited<ReturnType<typeof api.adminOverview>>;

function fmtWhen(iso?: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const diffH = (Date.now() - d.getTime()) / 3_600_000;
  if (diffH < 1) return 'Just now';
  if (diffH < 24) return `${Math.floor(diffH)}h ago`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 7) return `${diffD}d ago`;
  return fmtDate(iso.slice(0, 10), 'd MMM yyyy');
}

export function Admin() {
  const user = useUser();
  const [data, setData] = useState<AdminData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'all' | 'new' | 'active' | 'inactive'>('all');
  const [confirmUser, setConfirmUser] = useState<AdminData['users'][number] | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.adminOverview();
      setData(res);
    } catch (err) {
      setError((err as Error).message || 'Could not load admin metrics');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filteredUsers = useMemo(() => {
    if (!data) return [];
    if (tab === 'new') return data.users.filter((u) => u.is_new_7d);
    if (tab === 'active') return data.users.filter((u) => u.activity_status === 'active');
    if (tab === 'inactive') return data.users.filter((u) => u.activity_status !== 'active');
    return data.users;
  }, [data, tab]);

  if (!user?.isAdmin && error) {
    return (
      <div className="space-y-4">
        <PageHeader title="Admin" subtitle="Product analytics, signups & drop-off" />
        <EmptyState
          icon={<ShieldAlert className="w-5 h-5" />}
          title="Admin access required"
          hint={error}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Admin"
        subtitle="New logins, drop-off points, and active vs inactive users"
        actions={
          <button type="button" onClick={load} disabled={loading} className="btn-secondary text-xs">
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Refresh
          </button>
        }
      />

      {loading && !data ? (
        <div className="card p-8 flex items-center justify-center gap-2 text-xs text-sub">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading admin metrics…
        </div>
      ) : error ? (
        <div className="card p-5 text-xs text-rose-500">{error}</div>
      ) : data ? (
        <>
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="card p-4">
              <p className="text-xs text-sub">Total users</p>
              <p className="text-2xl font-semibold text-ink mt-1">{data.summary.totalUsers}</p>
              <p className="text-[11px] text-sub mt-0.5">{data.summary.newSignups7d} new in 7d</p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-sub">Recent logins (7d)</p>
              <p className="text-2xl font-semibold text-ink mt-1">{data.summary.newLogins7d}</p>
              <p className="text-[11px] text-sub mt-0.5">Signed in this week</p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-sub">Active (7d)</p>
              <p className="text-2xl font-semibold text-ink mt-1">{data.summary.activeUsers}</p>
              <p className="text-[11px] text-sub mt-0.5">
                {data.summary.totalUsers ? Math.round((data.summary.activeUsers / data.summary.totalUsers) * 100) : 0}% of users
              </p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-sub">Cooling / Inactive</p>
              <p className="text-2xl font-semibold text-ink mt-1">{data.summary.coolingUsers + data.summary.inactiveUsers}</p>
              <p className="text-[11px] text-sub mt-0.5">
                {data.summary.coolingUsers} cooling · {data.summary.inactiveUsers} inactive
              </p>
            </div>
          </div>

          {/* Funnel & Drop-off Screens */}
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="card p-4 sm:p-5 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-ink">Onboarding & retention funnel</h2>
                <p className="text-[11px] text-sub">Where users drop off from signup to repeat usage</p>
              </div>
              <div className="space-y-3">
                {data.funnel.map((step, idx) => {
                  const top = Math.max(1, data.funnel[0]?.count ?? 1);
                  const pct = Math.round((step.count / top) * 100);
                  const prev = idx > 0 ? data.funnel[idx - 1].count : step.count;
                  const drop = idx > 0 && prev > 0 ? Math.round(((prev - step.count) / prev) * 100) : 0;
                  return (
                    <div key={step.stage} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-ink">{step.stage}</span>
                        <span className="text-sub">
                          {step.count} ({pct}%)
                          {idx > 0 && drop > 0 ? ` · -${drop}% drop` : ''}
                        </span>
                      </div>
                      <ProgressBar value={pct} className="h-1.5" />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card p-4 sm:p-5 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-ink">Drop-off & screen traffic</h2>
                <p className="text-[11px] text-sub">Last screen seen before going inactive, plus 30d views</p>
              </div>
              {data.dropOffScreens.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-sub">Last screen (inactive / no goals yet)</p>
                  <div className="flex flex-wrap gap-1.5">
                    {data.dropOffScreens.map((d) => (
                      <Badge key={d.path} tone="warn">
                        {d.path} · {d.count}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
              <div className="space-y-1.5 pt-1 border-t border-line/60">
                <p className="text-[11px] font-medium text-sub">Top screens (last 30 days)</p>
                {data.screenViews.length === 0 ? (
                  <p className="text-xs text-sub">No screen views tracked yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {data.screenViews.map((s) => (
                      <div key={s.path} className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-xl bg-canvas border border-line/60">
                        <span className="font-medium text-ink">{s.path}</span>
                        <span className="text-sub">{s.views} views · {s.users} users</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Users List */}
          <div className="space-y-3">
            <Tabs
              value={tab}
              onChange={setTab}
              options={[
                { value: 'all', label: 'All', count: data.users.length },
                { value: 'new', label: 'New (7d)', count: data.summary.newSignups7d },
                { value: 'active', label: 'Active', count: data.summary.activeUsers },
                { value: 'inactive', label: 'Inactive', count: data.summary.coolingUsers + data.summary.inactiveUsers },
              ]}
            />

            <div className="grid md:grid-cols-2 gap-3">
              {filteredUsers.map((u) => (
                <div key={u.id} className="card p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate">{u.name}</p>
                      <p className="text-xs text-sub truncate">{u.email}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge tone={u.activity_status === 'active' ? 'success' : u.activity_status === 'cooling' ? 'warn' : 'danger'}>
                        {u.activity_status}
                      </Badge>
                      {u.id !== user?.id && (
                        <button
                          type="button"
                          onClick={() => setConfirmUser(u)}
                          className="p-1.5 rounded-full text-faint hover:text-rose-500 hover:bg-muted transition"
                          title={`Remove ${u.name}`}
                          aria-label={`Remove ${u.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-sub">
                    <span>Joined: {fmtDate(u.created_at.slice(0, 10), 'd MMM')}</span>
                    <span>Last login: {fmtWhen(u.last_login_at)}</span>
                    <span>Last seen: {fmtWhen(u.last_seen_at)}</span>
                    <span>Logins: {u.login_count}</span>
                    <span>Goals: {u.goals_count}</span>
                    <span>Tasks: {u.tasks_count}</span>
                    {u.last_path && <span>Last screen: {u.last_path}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}

      <Modal open={!!confirmUser} onClose={() => !deleting && setConfirmUser(null)} title="Remove user">
        {confirmUser && (
          <div className="space-y-4">
            <p className="text-sm text-sub leading-relaxed">
              Permanently remove <span className="font-semibold text-ink">{confirmUser.name}</span> ({confirmUser.email}) and all of their data? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setConfirmUser(null)} className="btn-secondary" disabled={deleting}>
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    await api.adminDeleteUser(confirmUser.id);
                    toast(`Removed ${confirmUser.name}`, { tone: 'success' });
                    setConfirmUser(null);
                    await load();
                  } catch (err) {
                    toast((err as Error).message || 'Could not remove user', { tone: 'error' });
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="btn-primary !bg-rose-600 hover:!bg-rose-700 !text-white"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {deleting ? 'Removing…' : 'Remove user'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
