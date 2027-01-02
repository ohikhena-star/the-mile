import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { Loader2, Plus, X } from 'lucide-react';
import { api } from '@/lib/api';
import { computeNotifications, playReminderChime, unlockReminderAudio } from '@/lib/notifications';
import { fmtDate, today } from '@/lib/dates';
import { refresh, saveSettings, toast, useApp, useData, useSettings, useUser } from '@/lib/store';
import { toggleTheme, useTheme } from '@/lib/theme';
import { ui, useUi } from '@/lib/ui';
import { ItemDetailModal, QuickAddModal, RecurringEditorModal, TaskEditorModal } from './TaskModals';
import { ReflectionModal } from './ReflectionModal';
import { CelebrationCard } from './CelebrationCard';
import { ShareCardModal } from './ShareCardModal';
import { MileMark } from './MileLogo';
import { ToastContainer } from './ui';

const NAV = [
  { to: '/', label: 'Home', icon: 'solar:home-2-bold-duotone' },
  { to: '/goals', label: 'Goals', icon: 'solar:target-bold-duotone' },
  { to: '/calendar', label: 'Calendar', icon: 'solar:calendar-bold-duotone' },
  { to: '/tasks', label: 'Tasks', icon: 'solar:checklist-minimalistic-bold-duotone' },
  { to: '/habits', label: 'Habits', icon: 'solar:flame-bold-duotone' },
  { to: '/omeu', label: 'Business', icon: 'solar:case-bold-duotone' },
  { to: '/finance', label: 'Finance', icon: 'solar:wallet-bold-duotone' },
  { to: '/journal', label: 'Notes', icon: 'solar:book-2-bold-duotone' },
  { to: '/analytics', label: 'Analytics', icon: 'solar:chart-square-bold-duotone' },
  { to: '/settings', label: 'Settings', icon: 'solar:settings-bold-duotone' },
];

const MOBILE_PRIMARY = [NAV[0], NAV[1], NAV[2], NAV[3]];
const MOBILE_MORE = [NAV[5], NAV[4], NAV[6], NAV[7], NAV[8], NAV[9]];

function GlobalShareModal() {
  const payload = useUi((s) => s.share);
  return <ShareCardModal payload={payload} onClose={() => ui.closeShare()} />;
}

function GlobalConfirmModal() {
  const confirm = useUi((s) => s.confirm);
  const [busy, setBusy] = useState(false);

  if (!confirm) return null;
  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-ink/40 backdrop-blur-[2px]"
      onClick={() => !busy && ui.closeConfirm()}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full sm:max-w-sm bg-surface border border-line rounded-t-3xl sm:rounded-3xl shadow-float p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-ink">{confirm.title}</h2>
          <p className="text-xs sm:text-sm text-sub leading-relaxed">{confirm.message}</p>
        </div>
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button type="button" onClick={() => ui.closeConfirm()} className="btn-secondary" disabled={busy}>
            Cancel
          </button>
          {confirm.altLabel && confirm.onAlt && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await confirm.onAlt!();
                  ui.closeConfirm();
                } finally {
                  setBusy(false);
                }
              }}
              className="btn-secondary text-xs"
            >
              {confirm.altLabel}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await confirm.onConfirm();
                ui.closeConfirm();
              } finally {
                setBusy(false);
              }
            }}
            className="btn-primary !bg-rose-600 hover:!bg-rose-700 !text-white"
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {busy ? 'Deleting…' : confirm.confirmLabel || 'Yes, delete'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function DesktopUtilities() {
  const data = useData();
  const settings = useSettings();
  const theme = useTheme();
  const notifications = useMemo(() => computeNotifications(data, settings), [data, settings]);
  return (
    <div className="hidden md:flex items-center gap-2 shrink-0">
      <button
        type="button"
        onClick={toggleTheme}
        className="w-9 h-9 rounded-full bg-surface border border-line shadow-card text-ink hover:bg-muted transition flex items-center justify-center"
        aria-label="Toggle theme"
      >
        <Icon icon={theme === 'dark' ? 'solar:sun-2-bold-duotone' : 'solar:moon-bold-duotone'} className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={() => ui.toggleNotifications()}
        className="relative inline-flex items-center gap-2 h-9 px-3.5 rounded-full bg-surface border border-line shadow-card text-xs font-medium text-ink hover:bg-muted transition"
      >
        <Icon icon="solar:bell-bold-duotone" className="w-3.5 h-3.5" />
        <span>Reminders</span>
        {notifications.length > 0 && (
          <span className="px-1.5 py-0.2 rounded-full bg-ink text-surface text-[10px]">{notifications.length}</span>
        )}
      </button>
    </div>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const user = useUser();
  const data = useData();
  const settings = useSettings();
  const t = today();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const saving = useApp((s) => s.saving);
  const notifOpen = useUi((s) => s.notifications);
  const theme = useTheme();
  const [moreOpen, setMoreOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<'all' | 'tasks' | 'reviews'>('all');
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('mile_nav_collapsed') === '1');
  const [notifTick, setNotifTick] = useState(0);
  const [notifPromptDismissed, setNotifPromptDismissed] = useState(
    () => typeof localStorage !== 'undefined' && localStorage.getItem('os27_notif_prompt_dismissed') === '1',
  );
  const navigate = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    const id = setInterval(() => setNotifTick((n) => n + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let lastSync = Date.now();
    const syncNow = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastSync < 15_000) return;
      lastSync = Date.now();
      refresh().catch(() => undefined);
    };
    window.addEventListener('focus', syncNow);
    window.addEventListener('online', syncNow);
    document.addEventListener('visibilitychange', syncNow);
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') refresh().catch(() => undefined);
    }, 45_000);
    return () => {
      window.removeEventListener('focus', syncNow);
      window.removeEventListener('online', syncNow);
      document.removeEventListener('visibilitychange', syncNow);
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    api.track('page_view', loc.pathname).catch(() => {});
  }, [loc.pathname]);

  const adminItem = { to: '/admin', label: 'Admin', icon: 'solar:shield-user-bold-duotone' };
  const navItems = user?.isAdmin ? [...NAV, adminItem] : NAV;
  const moreItems = user?.isAdmin ? [...MOBILE_MORE, adminItem] : MOBILE_MORE;

  function toggleSidebar() {
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem('mile_nav_collapsed', next ? '1' : '0');
      return next;
    });
  }

  const notifications = useMemo(() => computeNotifications(data, settings), [data, settings, notifTick]);

  useEffect(() => {
    if (!settings?.reminders?.browser || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    let fired = false;
    for (const n of notifications) {
      const key = `os27_notif_${n.id}`;
      if (sessionStorage.getItem(key)) continue;
      sessionStorage.setItem(key, '1');
      fired = true;
      try {
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.ready
            .then((reg) => reg.showNotification(n.title, { body: n.detail, icon: '/icon.svg', tag: n.id, silent: false }))
            .catch(() => new Notification(n.title, { body: n.detail, icon: '/icon.svg', silent: false }));
        } else {
          new Notification(n.title, { body: n.detail, icon: '/icon.svg', silent: false });
        }
      } catch {
        /* ignore */
      }
    }
    if (fired) playReminderChime();
  }, [notifications, settings?.reminders?.browser]);

  function dismiss(id: string) {
    saveSettings({ dismissedNotifications: [...(settings.dismissedNotifications ?? []).slice(-100), id] });
  }

  const showNotifPrompt =
    !notifPromptDismissed &&
    typeof Notification !== 'undefined' &&
    Notification.permission === 'default' &&
    settings?.reminders?.enabled !== false;

  async function enableDeviceReminders() {
    unlockReminderAudio();
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        await saveSettings({ reminders: { ...settings.reminders, enabled: true, browser: true } });
        playReminderChime();
        toast('Reminders & sound enabled on this device', { tone: 'success' });
      } else {
        toast('Notifications blocked in browser settings', { tone: 'error' });
      }
    } catch {
      /* ignore */
    } finally {
      localStorage.setItem('os27_notif_prompt_dismissed', '1');
      setNotifPromptDismissed(true);
    }
  }

  function dismissNotifPrompt() {
    localStorage.setItem('os27_notif_prompt_dismissed', '1');
    setNotifPromptDismissed(true);
  }

  const isMoreActive = moreItems.some((m) => loc.pathname.startsWith(m.to));

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col md:flex-row overflow-x-clip">
      {/* Desktop Sidebar (collapsible) */}
      <aside
        className={`hidden md:flex md:flex-col md:fixed md:inset-y-0 border-r border-line/80 bg-surface/95 backdrop-blur-sm z-30 transition-all duration-200 ${
          collapsed ? 'md:w-[72px]' : 'md:w-60 lg:w-64'
        }`}
      >
        <div className={`pt-6 pb-4 flex items-center ${collapsed ? 'px-3 justify-center flex-col gap-2' : 'px-5 justify-between'}`}>
          <div className="flex items-center gap-2.5">
            <MileMark className="w-8 h-8 rounded-xl" />
            {!collapsed && <p className="text-sm font-semibold leading-tight truncate">the mile</p>}
          </div>
          <div className="flex items-center gap-1">
            {!collapsed && (
              <button
                type="button"
                onClick={() => ui.openQuickAdd()}
                className="w-8 h-8 rounded-full bg-ink text-surface flex items-center justify-center hover:opacity-90 transition"
                title="Quick add task"
              >
                <Plus className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={toggleSidebar}
              className="w-7 h-7 rounded-full hover:bg-muted text-sub hover:text-ink flex items-center justify-center transition"
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <Icon icon={collapsed ? 'solar:alt-arrow-right-linear' : 'solar:alt-arrow-left-linear'} className="w-4 h-4" />
            </button>
          </div>
        </div>

        <nav className="flex-1 px-2.5 py-2 space-y-0.5 overflow-y-auto">
          {navItems.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              title={collapsed ? label : undefined}
              className={({ isActive }) =>
                `flex items-center ${collapsed ? 'justify-center px-2' : 'gap-3 px-3.5'} py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive ? 'bg-ink text-surface shadow-sm' : 'text-sub hover:bg-muted/80 hover:text-ink'
                }`
              }
            >
              <Icon icon={icon} className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{label}</span>}
            </NavLink>
          ))}
        </nav>

        <div className={`p-3 border-t border-line/70 flex items-center ${collapsed ? 'justify-center' : 'justify-between px-4'} text-xs text-sub`}>
          {!collapsed && <span className="truncate">{saving > 0 ? 'Saving…' : 'Synced'}</span>}
          {collapsed && (
            <button
              type="button"
              onClick={() => ui.openQuickAdd()}
              className="w-8 h-8 rounded-full bg-ink text-surface flex items-center justify-center hover:opacity-90 transition"
              title="Quick add task"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
        </div>
      </aside>

      <header className="md:hidden sticky top-0 z-30 bg-canvas/90 backdrop-blur-md px-4 pt-3 pb-1 flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 flex items-center gap-2">
          <h1 className="text-lg font-semibold tracking-tight text-ink truncate">
            {navItems.find((n) => (n.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(n.to)))?.label ?? 'The Mile'}
          </h1>
          {saving > 0 && <span className="text-[11px] text-sub">· Saving…</span>}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <NavLink
            to="/journal?kind=daily"
            className="w-9 h-9 rounded-full bg-surface border border-line/80 text-ink flex items-center justify-center shadow-card"
            aria-label="Daily reflection"
            title="Daily reflection"
          >
            <Icon icon="solar:book-2-bold-duotone" className="w-4 h-4" />
          </NavLink>
          <button
            type="button"
            onClick={toggleTheme}
            className="w-9 h-9 rounded-full bg-surface border border-line/80 text-ink flex items-center justify-center shadow-card"
            aria-label="Toggle light or dark mode"
          >
            <Icon icon={theme === 'dark' ? 'solar:sun-2-bold-duotone' : 'solar:moon-bold-duotone'} className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => ui.toggleNotifications()}
            className="relative w-9 h-9 rounded-full bg-surface border border-line/80 text-ink flex items-center justify-center shadow-card"
            aria-label="Reminders"
          >
            <Icon icon="solar:bell-bold-duotone" className="w-4 h-4" />
            {notifications.length > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className={`flex-1 min-w-0 pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-10 transition-all duration-200 ${collapsed ? 'md:pl-[72px]' : 'md:pl-60 lg:pl-64'}`}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-0 sm:pt-6">
          {showNotifPrompt && (
            <div className="mb-3 rounded-2xl bg-surface border border-line/80 px-3.5 py-2.5 shadow-card flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Icon icon="solar:bell-bold-duotone" className="w-4 h-4 text-ink shrink-0" />
                <p className="text-xs text-ink font-medium truncate">Get task & habit reminders on this device?</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                <button type="button" onClick={dismissNotifPrompt} className="btn-ghost !h-7 !px-2.5 text-[11px]">
                  Not now
                </button>
                <button type="button" onClick={enableDeviceReminders} className="btn-primary !h-7 !px-3 text-[11px]">
                  Enable
                </button>
              </div>
            </div>
          )}
          {children}
        </div>
      </main>

      {/* Mobile Floating Bottom Pill Nav */}
      <div className="md:hidden fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] inset-x-3 z-30 flex items-center justify-center gap-2 pointer-events-none">
        <nav className="pointer-events-auto flex items-center gap-0.5 px-1.5 py-1.5 rounded-full bg-surface/95 backdrop-blur-md border border-line shadow-float">
          {MOBILE_PRIMARY.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center px-3 py-1.5 rounded-full transition ${
                  isActive ? 'bg-ink text-surface' : 'text-sub hover:text-ink'
                }`
              }
            >
              <Icon icon={icon} className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-tight mt-0.5">{label}</span>
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`flex flex-col items-center justify-center px-3 py-1.5 rounded-full transition ${
              isMoreActive ? 'bg-ink text-surface' : 'text-sub hover:text-ink'
            }`}
          >
            <Icon icon="solar:widget-5-bold-duotone" className="w-4 h-4" />
            <span className="text-[10px] font-medium leading-tight mt-0.5">More</span>
          </button>
        </nav>

        <button
          type="button"
          onClick={() => ui.triggerFab()}
          className="pointer-events-auto w-12 h-12 rounded-full bg-ink text-surface shadow-float flex items-center justify-center active:scale-95 transition shrink-0"
          aria-label="Quick add"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      {/* Mobile "More" Bottom Sheet (replaces side menu completely) */}
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-ink/30 backdrop-blur-[2px] flex items-end"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full bg-surface border-t border-line rounded-t-3xl p-5 pb-8 shadow-float space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Workspace & Tools</span>
              <button onClick={() => setMoreOpen(false)} className="p-1.5 rounded-full hover:bg-muted">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {moreItems.map(({ to, label, icon }) => {
                const active = loc.pathname.startsWith(to);
                return (
                  <NavLink
                    key={to}
                    to={to}
                    onClick={() => setMoreOpen(false)}
                    className={`flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-2xl border text-center transition ${
                      active
                        ? 'bg-ink text-surface border-ink'
                        : 'bg-canvas border-line/70 text-ink hover:border-ink/30'
                    }`}
                  >
                    <Icon icon={icon} className="w-5 h-5" />
                    <span className="text-xs font-medium">{label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Notifications Popover (tabbed card like reference UI) */}
      {notifOpen && (
        <div className="fixed inset-0 z-50 bg-ink/20 backdrop-blur-[1px] flex items-start justify-end p-4 sm:p-6 pt-16" onClick={() => ui.toggleNotifications(false)}>
          <div
            className="w-full max-w-sm rounded-3xl bg-surface border border-line shadow-float overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Folder Tabs */}
            <div className="flex items-center justify-between px-4 pt-3 bg-muted/60 border-b border-line/70">
              <div className="flex items-center gap-1">
                {([
                  ['all', 'All'],
                  ['tasks', 'Tasks'],
                  ['reviews', 'Reviews'],
                ] as const).map(([val, lbl]) => {
                  const active = notifTab === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setNotifTab(val)}
                      className={`px-3.5 py-2 rounded-t-2xl text-xs font-semibold transition relative ${
                        active ? 'bg-surface text-ink shadow-sm' : 'text-sub hover:text-ink'
                      }`}
                    >
                      {lbl}
                      {active && <span className="absolute bottom-1 inset-x-3 h-0.5 rounded-full bg-ink" />}
                    </button>
                  );
                })}
              </div>
              <button onClick={() => ui.toggleNotifications(false)} className="p-1.5 rounded-full hover:bg-muted text-sub mb-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Browser Reminder Enable Banner */}
            {typeof Notification !== 'undefined' &&
              (!settings?.reminders?.browser || Notification.permission !== 'granted') &&
              Notification.permission !== 'denied' && (
                <div className="px-4 py-2.5 bg-canvas/80 border-b border-line/60 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-sub">Get browser & OS alerts for reminders</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const perm = await Notification.requestPermission();
                      if (perm === 'granted') {
                        await saveSettings({ reminders: { ...settings.reminders, enabled: true, browser: true } });
                      }
                    }}
                    className="btn-primary !h-7 !px-2.5 text-[11px] shrink-0"
                  >
                    Enable
                  </button>
                </div>
              )}

            {/* Notification List */}
            <div className="max-h-80 overflow-y-auto divide-y divide-line/60">
              {(() => {
                const filtered = notifications.filter((n) => {
                  if (notifTab === 'tasks') return n.kind === 'task' || n.kind === 'deadline' || n.kind === 'habit';
                  if (notifTab === 'reviews') return n.kind === 'review' || n.kind === 'grant' || n.kind === 'clinic' || n.kind === 'event';
                  return true;
                });
                if (filtered.length === 0) {
                  return <p className="text-xs text-sub py-10 text-center">You’re all caught up.</p>;
                }
                return filtered.map((n) => (
                  <div key={n.id} className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-canvas/70 transition">
                    <button
                      type="button"
                      onClick={() => {
                        ui.toggleNotifications(false);
                        navigate(n.route);
                      }}
                      className="flex items-center gap-3 text-left min-w-0 flex-1"
                    >
                      <span className="w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0 text-ink">
                        <Icon
                          icon={
                            n.kind === 'habit'
                              ? 'solar:flame-bold-duotone'
                              : n.kind === 'review'
                                ? 'solar:book-2-bold-duotone'
                                : 'solar:bell-bold-duotone'
                          }
                          className="w-4 h-4"
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-ink truncate">{n.title}</p>
                        <p className="text-[11px] text-sub truncate">{n.detail}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => dismiss(n.id)}
                      className="text-[11px] text-faint hover:text-ink shrink-0"
                    >
                      Dismiss
                    </button>
                  </div>
                ));
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Global Modals */}
      {saving > 0 && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[75] px-3.5 py-1.5 rounded-full bg-ink text-surface text-xs font-medium shadow-float flex items-center gap-2 pointer-events-none">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Saving…</span>
        </div>
      )}
      <QuickAddModal />
      <TaskEditorModal />
      <RecurringEditorModal />
      <ItemDetailModal />
      <ReflectionModal />
      <CelebrationCard />
      <GlobalConfirmModal />
      <GlobalShareModal />
      <ToastContainer />
    </div>
  );
}
