import React, { useState } from 'react';
import { Icon } from '@iconify/react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { Modal, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { describeRule } from '@/lib/recurrence';
import { saveName, saveSettings, signOut, toast, useData, useSettings, useUser, refresh } from '@/lib/store';
import { playReminderChime, unlockReminderAudio } from '@/lib/notifications';
import { toggleTheme, useTheme } from '@/lib/theme';
import { ui } from '@/lib/ui';

function Switch({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
        checked ? 'bg-emerald-500' : 'bg-line'
      } ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
    >
      <span
        className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

function SettingRow({
  icon,
  label,
  value,
  onClick,
  right,
}: {
  icon: string;
  label: string;
  value?: string;
  onClick?: () => void;
  right?: React.ReactNode;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`w-full flex items-center justify-between gap-3 px-4 py-3 text-left ${
        onClick ? 'hover:bg-canvas/70 active:bg-muted/60 transition cursor-pointer' : ''
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-8 h-8 rounded-xl bg-muted flex items-center justify-center shrink-0 text-ink">
          <Icon icon={icon} className="w-4 h-4" />
        </span>
        <span className="text-sm font-medium text-ink truncate">{label}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {value && <span className="text-xs text-sub">{value}</span>}
        {right ?? <Icon icon="solar:alt-arrow-right-linear" className="w-4 h-4 text-faint" />}
      </div>
    </Tag>
  );
}

export function Settings() {
  const user = useUser();
  const data = useData();
  const settings = useSettings();
  const theme = useTheme();

  const [panel, setPanel] = useState<'profile' | 'reminders' | 'schedule' | 'password' | 'logout' | 'delete' | 'load_demo' | 'clear_demo' | null>(null);
  const [name, setName] = useState(user?.name ?? '');
  const [yearTheme, setYearTheme] = useState(settings?.yearTheme ?? 'Focus. Build. Become.');
  const [pw, setPw] = useState({ current: '', next: '' });
  const [deletePw, setDeletePw] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);

  const hasDemoData =
    data.goals.some((r) => r.is_demo) ||
    data.goal_milestones.some((r) => r.is_demo) ||
    data.tasks.some((r) => r.is_demo) ||
    data.habits.some((r) => r.is_demo) ||
    data.savings_transactions.some((r) => r.is_demo);

  const isAccountEmpty =
    data.goals.length === 0 &&
    data.tasks.length === 0 &&
    data.calendar_events.length === 0 &&
    data.savings_transactions.length === 0 &&
    data.revenue_entries.length === 0;

  const rem = settings?.reminders;
  const initials = (user?.name ?? 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  async function toggleBrowser(on: boolean) {
    if (on) {
      if (typeof Notification === 'undefined') {
        toast('Browser notifications are not supported on this device', { tone: 'error' });
        return;
      }
      if (Notification.permission !== 'granted') {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          toast('Browser notification permission was not granted', { tone: 'error' });
          return;
        }
      }
    }
    saveSettings({ reminders: { ...rem, browser: on } });
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedTheme = yearTheme.trim();
    if (!trimmedName) {
      toast('Display name cannot be empty', { tone: 'error' });
      return;
    }
    setSavingProfile(true);
    try {
      if (trimmedName !== user?.name) await saveName(trimmedName);
      if (trimmedTheme !== settings?.yearTheme) await saveSettings({ yearTheme: trimmedTheme || 'Focus. Build. Become.' });
      setPanel(null);
      toast('Profile updated', { tone: 'success' });
    } catch (err) {
      toast((err as Error).message || 'Could not update profile', { tone: 'error' });
    } finally {
      setSavingProfile(false);
    }
  }

  async function updatePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pw.next.length < 8) {
      toast('New password must be at least 8 characters', { tone: 'error' });
      return;
    }
    if (pw.next === pw.current) {
      toast('New password must be different from your current password', { tone: 'error' });
      return;
    }
    setSavingPassword(true);
    try {
      await api.changePassword(pw);
      setPw({ current: '', next: '' });
      setPanel(null);
      toast('Password updated', { tone: 'success' });
    } catch (err) {
      toast((err as Error).message || 'Failed to update password', { tone: 'error' });
    } finally {
      setSavingPassword(false);
    }
  }

  async function exportBackup() {
    if (exporting) return;
    setExporting(true);
    try {
      const res = await fetch('/api/export', { credentials: 'include' });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `the-mile-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast('Backup downloaded', { tone: 'success' });
    } catch (err) {
      toast((err as Error).message || 'Unable to export backup', { tone: 'error' });
    } finally {
      setExporting(false);
    }
  }

  async function confirmSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      setPanel(null);
    } catch (err) {
      toast((err as Error).message || 'Failed to sign out', { tone: 'error' });
    } finally {
      setSigningOut(false);
    }
  }

  async function confirmDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!deletePw || deletingAccount) return;
    setDeletingAccount(true);
    try {
      await api.deleteAccount({ password: deletePw });
      setDeletePw('');
      setPanel(null);
      await signOut();
      toast('Account deleted', { tone: 'success' });
    } catch (err) {
      toast((err as Error).message || 'Could not delete account', { tone: 'error' });
    } finally {
      setDeletingAccount(false);
    }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader title="Settings" subtitle="Account, reminders, schedule & backup" />

      {/* Profile Card (iOS Settings style) */}
      <button
        type="button"
        onClick={() => {
          setName(user?.name ?? '');
          setYearTheme(settings?.yearTheme ?? 'Focus. Build. Become.');
          setPanel('profile');
        }}
        className="w-full card p-4 flex items-center justify-between gap-3 hover:border-ink/30 transition text-left"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-full bg-ink text-surface flex items-center justify-center text-sm font-semibold shrink-0">
            {initials}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink truncate">{user?.name}</p>
            <p className="text-xs text-sub truncate">{user?.email}</p>
          </div>
        </div>
        <Icon icon="solar:alt-arrow-right-linear" className="w-4 h-4 text-faint shrink-0" />
      </button>

      {/* General Group */}
      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-sub px-1">General</p>
        <div className="card divide-y divide-line/60 overflow-hidden">
          <SettingRow
            icon="solar:bell-bold-duotone"
            label="Notifications & reminders"
            value={rem?.enabled ? 'On' : 'Off'}
            onClick={() => setPanel('reminders')}
          />
          <SettingRow
            icon={theme === 'dark' ? 'solar:moon-bold-duotone' : 'solar:sun-2-bold-duotone'}
            label="Dark mode"
            right={<Switch checked={theme === 'dark'} onChange={toggleTheme} />}
          />
          <SettingRow
            icon="solar:calendar-bold-duotone"
            label="2027 schedule"
            value={`${data.recurring_tasks.length} rules`}
            onClick={() => setPanel('schedule')}
          />
        </div>
      </div>

      {/* Security & Data Group */}
      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-sub px-1">Security & Data</p>
        <div className="card divide-y divide-line/60 overflow-hidden">
          <SettingRow
            icon="solar:lock-keyhole-bold-duotone"
            label="Change password"
            onClick={() => setPanel('password')}
          />
          {hasDemoData ? (
            <SettingRow
              icon="solar:eraser-bold-duotone"
              label="Clear demo data"
              value="Remove sample"
              onClick={() => setPanel('clear_demo')}
            />
          ) : isAccountEmpty ? (
            <SettingRow
              icon="solar:magic-stick-3-bold-duotone"
              label="Load demo data"
              value="Sample set"
              onClick={() => setPanel('load_demo')}
            />
          ) : null}
          <SettingRow
            icon="solar:download-minimalistic-bold-duotone"
            label="Export JSON backup"
            value={exporting ? 'Preparing…' : 'Download'}
            onClick={exportBackup}
            right={exporting ? <Loader2 className="w-4 h-4 animate-spin text-sub" /> : undefined}
          />
          <SettingRow
            icon="solar:trash-bin-trash-bold-duotone"
            label="Delete account"
            onClick={() => {
              setDeletePw('');
              setPanel('delete');
            }}
          />
        </div>
        <p className="text-[11px] text-sub px-1 leading-relaxed">
          Your email, goals, tasks, notes, and attachments are stored privately for your account only. You can export or permanently delete your data anytime.
        </p>
      </div>

      {/* Sign Out */}
      <div className="card overflow-hidden">
        <button
          type="button"
          onClick={() => setPanel('logout')}
          className="w-full flex items-center justify-center gap-2 py-3 text-sm font-medium text-rose-600 hover:bg-rose-50/60 dark:hover:bg-rose-950/30 transition"
        >
          <Icon icon="solar:logout-2-bold-duotone" className="w-4 h-4" />
          <span>Sign out</span>
        </button>
      </div>

      {/* Load Demo Data Confirmation Modal */}
      <Modal open={panel === 'load_demo'} onClose={() => !demoBusy && setPanel(null)} title="Load demo data">
        <div className="space-y-4">
          <p className="text-sm text-sub leading-relaxed">
            This will add a sample set to explore The Mile: 3 annual goals with 1 quarterly milestone each, 6 tasks across today and the next 2 days, 1 habit, and 2 income + 2 expense entries. You can clear all demo records anytime.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPanel(null)} className="btn-secondary" disabled={demoBusy}>
              Cancel
            </button>
            <button
              type="button"
              disabled={demoBusy}
              onClick={async () => {
                setDemoBusy(true);
                try {
                  await api.loadDemo();
                  await refresh();
                  setPanel(null);
                  toast('Demo data loaded', { tone: 'success' });
                } catch (err) {
                  toast((err as Error).message || 'Could not load demo data', { tone: 'error' });
                } finally {
                  setDemoBusy(false);
                }
              }}
              className="btn-primary"
            >
              {demoBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {demoBusy ? 'Loading…' : 'Load demo data'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Clear Demo Data Confirmation Modal */}
      <Modal open={panel === 'clear_demo'} onClose={() => !demoBusy && setPanel(null)} title="Clear demo data">
        <div className="space-y-4">
          <p className="text-sm text-sub leading-relaxed">
            This will remove only the seeded demo goals, milestones, tasks, habit, and finance entries. Anything you created yourself will stay untouched.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPanel(null)} className="btn-secondary" disabled={demoBusy}>
              Cancel
            </button>
            <button
              type="button"
              disabled={demoBusy}
              onClick={async () => {
                setDemoBusy(true);
                try {
                  await api.clearDemo();
                  await refresh();
                  setPanel(null);
                  toast('Demo data cleared', { tone: 'success' });
                } catch (err) {
                  toast((err as Error).message || 'Could not clear demo data', { tone: 'error' });
                } finally {
                  setDemoBusy(false);
                }
              }}
              className="btn-primary !bg-rose-600 hover:!bg-rose-700 !text-white"
            >
              {demoBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {demoBusy ? 'Clearing…' : 'Clear demo data'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Delete Account Modal */}
      <Modal open={panel === 'delete'} onClose={() => !deletingAccount && setPanel(null)} title="Delete account">
        <form onSubmit={confirmDeleteAccount} className="space-y-4">
          <p className="text-sm text-sub leading-relaxed">
            This permanently deletes your account and all goals, tasks, habits, notes, and financial records. This action cannot be undone.
          </p>
          <div>
            <label className="label">Confirm your password</label>
            <input
              type="password"
              className="field"
              required
              disabled={deletingAccount}
              value={deletePw}
              onChange={(e) => setDeletePw(e.target.value)}
              placeholder="Enter current password"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPanel(null)} className="btn-secondary" disabled={deletingAccount}>Cancel</button>
            <button type="submit" disabled={deletingAccount} className="btn-primary !bg-rose-600 hover:!bg-rose-700 !text-white">
              {deletingAccount && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {deletingAccount ? 'Deleting…' : 'Delete permanently'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Sign Out Confirmation Modal */}
      <Modal open={panel === 'logout'} onClose={() => !signingOut && setPanel(null)} title="Sign out">
        <div className="space-y-4">
          <p className="text-sm text-sub leading-relaxed">
            Are you sure you want to log out? Your 2027 goals, tasks, and notes are safely saved and will be here when you sign back in.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPanel(null)} className="btn-secondary" disabled={signingOut}>
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmSignOut}
              disabled={signingOut}
              className="btn-primary !bg-rose-600 hover:!bg-rose-700 !text-white"
            >
              {signingOut && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {signingOut ? 'Signing out…' : 'Yes, sign out'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Profile Modal */}
      <Modal open={panel === 'profile'} onClose={() => !savingProfile && setPanel(null)} title="Profile & Theme">
        <form onSubmit={saveProfile} className="space-y-3.5">
          <div>
            <label className="label">Display name</label>
            <input className="field" required disabled={savingProfile} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label">2027 year theme</label>
            <input className="field" disabled={savingProfile} value={yearTheme} onChange={(e) => setYearTheme(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPanel(null)} className="btn-secondary" disabled={savingProfile}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={savingProfile}>
              {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {savingProfile ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reminders Modal */}
      <Modal open={panel === 'reminders'} onClose={() => setPanel(null)} title="Notifications & Reminders">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between p-3 rounded-xl bg-canvas border border-line/60">
            <span className="text-sm font-medium text-ink">Enable reminders</span>
            <Switch checked={!!rem?.enabled} onChange={(v) => saveSettings({ reminders: { ...rem, enabled: v } })} />
          </div>
          <div className="divide-y divide-line/60 rounded-2xl border border-line/70 overflow-hidden">
            {[
              ['tasks', 'Upcoming tasks (starts soon)'],
              ['deadlines', 'Task deadlines'],
              ['habits', 'Daily recurring habits'],
              ['grants', 'Grant deadlines'],
              ['clinics', 'Product Clinics'],
              ['events', 'Calendar & networking events'],
              ['reviews', 'Monthly & quarterly reviews'],
            ].map(([key, lbl]) => (
              <div key={key} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                <span className="text-ink">{lbl}</span>
                <Switch
                  checked={!!(rem as Record<string, any>)?.[key]}
                  disabled={!rem?.enabled}
                  onChange={(v) => saveSettings({ reminders: { ...rem, [key]: v } as typeof rem })}
                />
              </div>
            ))}
            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="text-ink">Browser & OS push alerts</span>
              <div className="flex items-center gap-2">
                {rem?.enabled && rem?.browser && typeof Notification !== 'undefined' && Notification.permission !== 'granted' && (
                  <button
                    type="button"
                    onClick={() => toggleBrowser(true)}
                    className="text-[11px] font-medium text-amber-600 hover:underline"
                  >
                    Allow on this device
                  </button>
                )}
                {rem?.enabled && rem?.browser && (
                  <button
                    type="button"
                    onClick={async () => {
                      unlockReminderAudio();
                      try {
                        if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
                          await Notification.requestPermission();
                        }
                        if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
                          toast('Allow notifications on this device first', { tone: 'error' });
                          return;
                        }
                        if ('serviceWorker' in navigator) {
                          const reg = await navigator.serviceWorker.ready;
                          await reg.showNotification('The Mile — Reminder test', {
                            body: 'OS notifications are active for your tasks and deadlines.',
                            icon: '/icon.svg',
                            silent: false,
                          });
                        } else {
                          new Notification('The Mile — Reminder test', {
                            body: 'OS notifications are active for your tasks and deadlines.',
                            icon: '/icon.svg',
                            silent: false,
                          });
                        }
                        playReminderChime();
                        toast('Test notification sent', { tone: 'success' });
                      } catch {
                        toast('Could not send notification — check browser permissions', { tone: 'error' });
                      }
                    }}
                    className="text-[11px] text-sub hover:text-ink underline"
                  >
                    Test
                  </button>
                )}
                <Switch checked={!!rem?.browser} disabled={!rem?.enabled} onChange={toggleBrowser} />
              </div>
            </div>
          </div>
        </div>
      </Modal>

      {/* Schedule Modal */}
      <Modal open={panel === 'schedule'} onClose={() => setPanel(null)} title="2027 Schedule" wide>
        <div className="space-y-2">
          <p className="text-xs text-sub mb-2">Edit your recurring routines, work blocks, and weekly schedule.</p>
          {data.recurring_tasks.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 p-3 rounded-xl bg-canvas border border-line/60 text-xs">
              <div className="min-w-0">
                <p className="font-medium text-ink truncate">{r.title}</p>
                <p className="text-sub truncate">{describeRule(r)}{r.start_date > '2027-01-01' ? ` · Starts ${r.start_date}` : ''}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPanel(null);
                  ui.openRecurringEditor(r);
                }}
                className="btn-secondary shrink-0"
              >
                Edit
              </button>
            </div>
          ))}
        </div>
      </Modal>

      {/* Password Modal */}
      <Modal open={panel === 'password'} onClose={() => !savingPassword && setPanel(null)} title="Change password">
        <form onSubmit={updatePassword} className="space-y-3">
          <div>
            <label className="label">Current password</label>
            <div className="relative">
              <input type={showCurrentPw ? 'text' : 'password'} className="field pr-10" required disabled={savingPassword} value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
              <button
                type="button"
                onClick={() => setShowCurrentPw((s) => !s)}
                aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-sub hover:text-ink transition"
              >
                {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className="label">New password (8+ chars)</label>
            <div className="relative">
              <input type={showNewPw ? 'text' : 'password'} className="field pr-10" required minLength={8} disabled={savingPassword} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
              <button
                type="button"
                onClick={() => setShowNewPw((s) => !s)}
                aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-sub hover:text-ink transition"
              >
                {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPanel(null)} className="btn-secondary" disabled={savingPassword}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={savingPassword}>
              {savingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {savingPassword ? 'Updating…' : 'Update password'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
