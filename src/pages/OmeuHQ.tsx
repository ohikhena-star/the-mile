import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Loader2, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { Badge, EmptyState, Modal, PageHeader, Tabs } from '@/components/ui';
import { fmtDate } from '@/lib/dates';
import { saveSettings, toast, useSettings } from '@/lib/store';
import { ContentModule } from './omeu/ContentModule';
import { SalesModule } from './omeu/SalesModule';
import { AdsModule, ClinicsModule, GrantsModule, NetworkingModule, TeamModule } from './omeu/OperationsModules';

const BUILTIN_TABS = [
  { value: 'sales', label: 'Sales & CRM' },
  { value: 'content', label: 'Content & Marketing' },
  { value: 'grants', label: 'Grants' },
  { value: 'clinics', label: 'Events & Clinics' },
  { value: 'networking', label: 'Networking' },
  { value: 'team', label: 'Team Expansion' },
  { value: 'ads', label: 'Paid Ads' },
];

export function OmeuHQ() {
  const settings = useSettings();
  const [params, setParams] = useSearchParams();
  const hidden = settings?.hiddenBusinessTabs ?? [];
  const customSections = settings?.customBusinessSections ?? [];

  const visibleTabs = useMemo(() => {
    const builtIn = BUILTIN_TABS.filter((t) => !hidden.includes(t.value));
    const custom = customSections.map((s) => ({ value: `custom:${s.id}`, label: s.label }));
    const all = [...builtIn, ...custom];
    return all.length > 0 ? all : [BUILTIN_TABS[0]];
  }, [hidden, customSections]);

  const paramTab = params.get('tab') || visibleTabs[0].value;
  const [tab, setTab] = useState<string>(paramTab);
  const activeTab = visibleTabs.some((t) => t.value === tab) ? tab : visibleTabs[0].value;

  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [newSectionName, setNewSectionName] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);

  const [itemModal, setItemModal] = useState<{
    sectionId: string;
    id?: string;
    title: string;
    status: string;
    date: string;
    notes: string;
  } | null>(null);

  function select(v: string) {
    setTab(v);
    setParams(v === visibleTabs[0].value ? {} : { tab: v });
  }

  const activeCustomSection = activeTab.startsWith('custom:')
    ? customSections.find((s) => `custom:${s.id}` === activeTab) ?? null
    : null;

  async function toggleBuiltinTab(value: string) {
    const isHidden = hidden.includes(value);
    const nextHidden = isHidden ? hidden.filter((h) => h !== value) : [...hidden, value];
    const remaining = BUILTIN_TABS.filter((t) => !nextHidden.includes(t.value)).length + customSections.length;
    if (remaining === 0) {
      toast('Keep at least one Business tab visible', { tone: 'error' });
      return;
    }
    await saveSettings({ hiddenBusinessTabs: nextHidden });
  }

  async function addCustomSection(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newSectionName.trim();
    if (!trimmed || savingCustom) return;
    setSavingCustom(true);
    try {
      const id = `${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'sec'}_${Date.now().toString(36).slice(-4)}`;
      const next = [...customSections, { id, label: trimmed, items: [] }];
      await saveSettings({ customBusinessSections: next });
      setNewSectionName('');
      select(`custom:${id}`);
      toast('Business section added', { tone: 'success' });
    } finally {
      setSavingCustom(false);
    }
  }

  async function saveCustomItem(e: React.FormEvent) {
    e.preventDefault();
    if (!itemModal?.title.trim() || savingCustom) return;
    setSavingCustom(true);
    try {
      const next = customSections.map((sec) => {
        if (sec.id !== itemModal.sectionId) return sec;
        const entry = {
          id: itemModal.id || `item_${Date.now().toString(36)}`,
          title: itemModal.title.trim(),
          status: itemModal.status || 'active',
          date: itemModal.date || undefined,
          notes: itemModal.notes.trim() || undefined,
        };
        const items = itemModal.id
          ? sec.items.map((it) => (it.id === itemModal.id ? entry : it))
          : [...sec.items, entry];
        return { ...sec, items };
      });
      await saveSettings({ customBusinessSections: next });
      setItemModal(null);
      toast('Saved', { tone: 'success' });
    } finally {
      setSavingCustom(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Business"
        subtitle="Flexible workspace — keep what fits your business and add your own sections"
        actions={
          <button type="button" onClick={() => setCustomizeOpen(true)} className="btn-secondary text-xs">
            <SlidersHorizontal className="w-3.5 h-3.5" /> Customize
          </button>
        }
      />

      <Tabs
        value={activeTab}
        onChange={select}
        options={visibleTabs}
      />

      {activeTab === 'sales' && <SalesModule />}
      {activeTab === 'content' && <ContentModule />}
      {activeTab === 'grants' && <GrantsModule />}
      {activeTab === 'clinics' && <ClinicsModule />}
      {activeTab === 'networking' && <NetworkingModule />}
      {activeTab === 'team' && <TeamModule />}
      {activeTab === 'ads' && <AdsModule />}

      {activeCustomSection && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-sub">Custom tracker for {activeCustomSection.label}</p>
            <button
              type="button"
              onClick={() => setItemModal({ sectionId: activeCustomSection.id, title: '', status: 'active', date: '', notes: '' })}
              className="btn-primary text-xs shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> Add item
            </button>
          </div>
          {activeCustomSection.items.length === 0 ? (
            <EmptyState
              title={`No ${activeCustomSection.label.toLowerCase()} items yet`}
              hint="Add your own items, dates, statuses, and notes here."
              action={
                <button
                  type="button"
                  onClick={() => setItemModal({ sectionId: activeCustomSection.id, title: '', status: 'active', date: '', notes: '' })}
                  className="btn-primary text-xs"
                >
                  + Add item
                </button>
              }
            />
          ) : (
            <div className="grid md:grid-cols-2 gap-3">
              {activeCustomSection.items.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setItemModal({ sectionId: activeCustomSection.id, id: item.id, title: item.title, status: item.status, date: item.date ?? '', notes: item.notes ?? '' })}
                  className="card p-4 cursor-pointer hover:border-ink/30 transition space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-ink">{item.title}</h3>
                    <Badge tone={item.status === 'done' ? 'success' : 'dark'}>{item.status}</Badge>
                  </div>
                  {item.notes && <p className="text-xs text-sub line-clamp-2">{item.notes}</p>}
                  {item.date && <p className="text-[11px] text-sub">{fmtDate(item.date, 'd MMM yyyy')}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Customize Business Sections Modal */}
      <Modal open={customizeOpen} onClose={() => setCustomizeOpen(false)} title="Customize Business workspace" wide>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <p className="label">Visible sections</p>
            <div className="grid sm:grid-cols-2 gap-1.5">
              {BUILTIN_TABS.map((t) => {
                const checked = !hidden.includes(t.value);
                return (
                  <label key={t.value} className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-canvas border border-line/60 text-xs cursor-pointer">
                    <input type="checkbox" checked={checked} onChange={() => toggleBuiltinTab(t.value)} />
                    <span className="text-ink font-medium">{t.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {customSections.length > 0 && (
            <div className="space-y-1.5">
              <p className="label">Your custom sections</p>
              <div className="space-y-1.5">
                {customSections.map((sec) => (
                  <div key={sec.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-canvas border border-line/60 text-xs">
                    <span className="font-medium text-ink">{sec.label} ({sec.items.length})</span>
                    <button
                      type="button"
                      onClick={async () => {
                        const next = customSections.filter((s) => s.id !== sec.id);
                        await saveSettings({ customBusinessSections: next });
                        if (activeTab === `custom:${sec.id}`) select(BUILTIN_TABS[0].value);
                        toast('Section removed');
                      }}
                      className="text-faint hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={addCustomSection} className="space-y-2.5 pt-2 border-t border-line/60">
            <label className="label">Add a custom section</label>
            <div className="flex gap-2">
              <input
                className="field"
                required
                value={newSectionName}
                onChange={(e) => setNewSectionName(e.target.value)}
                placeholder="e.g. Suppliers, Inventory, Client Projects"
              />
              <button type="submit" className="btn-primary shrink-0 text-xs" disabled={savingCustom}>
                {savingCustom && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Add
              </button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Custom Section Item Modal */}
      <Modal open={!!itemModal} onClose={() => !savingCustom && setItemModal(null)} title={itemModal?.id ? 'Edit item' : 'New item'}>
        {itemModal && (
          <form onSubmit={saveCustomItem} className="space-y-3">
            <div>
              <label className="label">Title</label>
              <input className="field" required value={itemModal.title} onChange={(e) => setItemModal({ ...itemModal, title: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="label">Status</label>
                <select className="field" value={itemModal.status} onChange={(e) => setItemModal({ ...itemModal, status: e.target.value })}>
                  <option value="active">Active</option>
                  <option value="pending">Pending</option>
                  <option value="done">Done</option>
                </select>
              </div>
              <div>
                <label className="label">Date</label>
                <input type="date" className="field" value={itemModal.date} onChange={(e) => setItemModal({ ...itemModal, date: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="label">Notes</label>
              <textarea rows={3} className="field resize-none" value={itemModal.notes} onChange={(e) => setItemModal({ ...itemModal, notes: e.target.value })} />
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-line/60">
              {itemModal.id ? (
                <button
                  type="button"
                  onClick={async () => {
                    const next = customSections.map((sec) =>
                      sec.id === itemModal.sectionId ? { ...sec, items: sec.items.filter((it) => it.id !== itemModal.id) } : sec,
                    );
                    await saveSettings({ customBusinessSections: next });
                    setItemModal(null);
                    toast('Item removed');
                  }}
                  className="btn-ghost text-xs text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button type="button" onClick={() => setItemModal(null)} className="btn-secondary" disabled={savingCustom}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={savingCustom}>
                  {savingCustom && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {savingCustom ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
