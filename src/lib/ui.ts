import { useSyncExternalStore } from 'react';
import type { Row } from './types';
import type { ShareCardPayload } from './shareCard';

/** Global UI state for sheets/modals that can be opened from anywhere. */
export interface QuickAddDefaults {
  date?: string;
  start_time?: string;
  goal_id?: string;
  project_id?: string;
  category?: string;
  parent_id?: string;
}
export interface ConfirmState {
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => Promise<void> | void;
}
interface UiState {
  quickAdd: QuickAddDefaults | null;
  editTask: Row | null; // full task editing
  editRecurring: Row | null;
  itemKey: string | null; // detail sheet
  reflection: { itemKey: string | null; reflectionId?: string; completing?: boolean } | null;
  notifications: boolean;
  fabAction: (() => void) | null;
  celebration: { title: string; doneCount: number; totalCount: number } | null;
  confirm: ConfirmState | null;
  share: ShareCardPayload | null;
}

let state: UiState = { quickAdd: null, editTask: null, editRecurring: null, itemKey: null, reflection: null, notifications: false, fabAction: null, celebration: null, confirm: null, share: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<UiState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export const ui = {
  openQuickAdd: (d: QuickAddDefaults = {}) => set({ quickAdd: d }),
  closeQuickAdd: () => set({ quickAdd: null }),
  openTaskEditor: (t: Row) => set({ editTask: t }),
  closeTaskEditor: () => set({ editTask: null }),
  openRecurringEditor: (r: Row) => set({ editRecurring: r }),
  closeRecurringEditor: () => set({ editRecurring: null }),
  openItem: (key: string) => set({ itemKey: key }),
  closeItem: () => set({ itemKey: null }),
  openReflection: (itemKey: string | null, opts: { reflectionId?: string; completing?: boolean } = {}) => set({ reflection: { itemKey, ...opts } }),
  closeReflection: () => set({ reflection: null }),
  toggleNotifications: (v?: boolean) => set({ notifications: v ?? !state.notifications }),
  setFabAction: (fn: (() => void) | null) => set({ fabAction: fn }),
  triggerFab: () => (state.fabAction ? state.fabAction() : set({ quickAdd: {} })),
  showCelebration: (c: { title: string; doneCount: number; totalCount: number }) => {
    set({ celebration: c });
    setTimeout(() => {
      if (state.celebration?.title === c.title) set({ celebration: null });
    }, 3500);
  },
  closeCelebration: () => set({ celebration: null }),
  askConfirm: (c: ConfirmState) => set({ confirm: c }),
  closeConfirm: () => set({ confirm: null }),
  openShare: (s: ShareCardPayload) => set({ share: s }),
  closeShare: () => set({ share: null }),
};

export function useUi<T>(sel: (s: UiState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => sel(state),
  );
}
