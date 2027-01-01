import React, { useMemo, useState } from 'react';
import { Briefcase, Plus, Trash2 } from 'lucide-react';
import { Badge, EmptyState, Modal } from '@/components/ui';
import { Select } from '@/components/Select';
import { DateField } from '@/components/DateTimePickers';
import { COMPANY_STAGES, LEAD_SOURCES, OUTREACH_TYPES, PIPELINE, label, naira } from '@/lib/constants';
import { addDaysStr, fmtDate, today, weekStart } from '@/lib/dates';
import { outreachTotals, pct, revenueTotal } from '@/lib/stats';
import { db, toast, useData } from '@/lib/store';
import type { Row } from '@/lib/types';

export function SalesModule() {
  const data = useData();
  const t = today();
  const wStart = weekStart(t);
  const wEnd = addDaysStr(wStart, 6);

  const [stageFilter, setStageFilter] = useState('all');
  const [leadModal, setLeadModal] = useState<Partial<Row> | null>(null);
  const [outreachForm, setOutreachForm] = useState({ activity_date: t, type: 'cold_dm', count: 1, responses: 0, notes: '' });
  const [revModal, setRevModal] = useState(false);
  const [revForm, setRevForm] = useState({ entry_date: t, amount: '', client: '', description: '' });

  const todayOut = useMemo(() => outreachTotals(data, t, t), [data, t]);
  const weekOut = useMemo(() => outreachTotals(data, wStart, wEnd), [data, wStart, wEnd]);
  const totalRev = useMemo(() => revenueTotal(data, '2027-01-01', '2027-12-31'), [data]);
  const wonCount = data.leads.filter((l) => l.status === 'won').length;

  const leads = useMemo(
    () =>
      data.leads
        .filter((l) => stageFilter === 'all' || l.status === stageFilter)
        .sort((a, b) => (a.next_follow_up ?? '9999').localeCompare(b.next_follow_up ?? '9999')),
    [data.leads, stageFilter],
  );

  async function logOutreach(e: React.FormEvent) {
    e.preventDefault();
    await db.insert('outreach_activities', {
      activity_date: outreachForm.activity_date,
      type: outreachForm.type,
      count: Number(outreachForm.count || 0),
      responses: Number(outreachForm.responses || 0),
      notes: outreachForm.notes || null,
    });
    setOutreachForm((s) => ({ ...s, count: 1, responses: 0, notes: '' }));
    toast('Outreach logged', { tone: 'success' });
  }

  async function saveLead(e: React.FormEvent) {
    e.preventDefault();
    if (!leadModal?.name?.trim()) return;
    const payload = {
      name: leadModal.name.trim(),
      company: leadModal.company || null,
      email: leadModal.email || null,
      phone: leadModal.phone || null,
      company_stage: leadModal.company_stage || null,
      industry: leadModal.industry || null,
      website: leadModal.website || null,
      social: leadModal.social || null,
      need: leadModal.need || null,
      service_opportunity: leadModal.service_opportunity || null,
      source: leadModal.source || null,
      last_contact: leadModal.last_contact || null,
      next_follow_up: leadModal.next_follow_up || null,
      status: leadModal.status ?? 'identified',
      deal_value: leadModal.deal_value ? Number(leadModal.deal_value) : null,
      notes: leadModal.notes || null,
    };
    if (leadModal.id) await db.update('leads', leadModal.id, payload);
    else await db.insert('leads', payload);
    setLeadModal(null);
    toast('Lead saved', { tone: 'success' });
  }

  async function saveRevenue(e: React.FormEvent) {
    e.preventDefault();
    if (!revForm.amount) return;
    await db.insert('revenue_entries', {
      entry_date: revForm.entry_date,
      amount: Number(revForm.amount),
      client: revForm.client || null,
      description: revForm.description || null,
    });
    setRevModal(false);
    setRevForm({ entry_date: t, amount: '', client: '', description: '' });
    toast('Revenue recorded', { tone: 'success' });
  }

  return (
    <div className="space-y-5">
      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card p-4">
          <p className="text-xs text-sub">Today’s outreach</p>
          <p className="text-xl font-semibold mt-1">{todayOut.total}</p>
          <p className="text-[11px] text-sub mt-0.5">{todayOut.responses} responses</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-sub">This week’s outreach</p>
          <p className="text-xl font-semibold mt-1">{weekOut.total}</p>
          <p className="text-[11px] text-sub mt-0.5">{pct(weekOut.responses, weekOut.total)}% response rate</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-sub">Pipeline leads</p>
          <p className="text-xl font-semibold mt-1">{data.leads.length}</p>
          <p className="text-[11px] text-sub mt-0.5">{wonCount} won · {pct(wonCount, data.leads.length)}% conversion</p>
        </div>
        <div className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-sub">2027 Revenue</p>
            <button type="button" onClick={() => setRevModal(true)} className="text-[11px] underline text-ink">+ Add</button>
          </div>
          <p className="text-xl font-semibold mt-1">{naira(totalRev)}</p>
          <p className="text-[11px] text-sub mt-0.5">{data.revenue_entries.length} entries</p>
        </div>
      </div>

      {/* Quick Daily Outreach Logger */}
      <form onSubmit={logOutreach} className="card p-4 space-y-3">
        <h3 className="text-sm font-semibold">Log outreach & business development activity</h3>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end">
          <div>
            <label className="label">Activity</label>
            <Select value={outreachForm.type} onChange={(v) => setOutreachForm({ ...outreachForm, type: v })} options={OUTREACH_TYPES} />
          </div>
          <div>
            <label className="label">Count</label>
            <input type="number" min={1} className="field" value={outreachForm.count} onChange={(e) => setOutreachForm({ ...outreachForm, count: Number(e.target.value) })} placeholder="Count" />
          </div>
          <div>
            <label className="label">Responses</label>
            <input type="number" min={0} className="field" value={outreachForm.responses} onChange={(e) => setOutreachForm({ ...outreachForm, responses: Number(e.target.value) })} placeholder="Responses" />
          </div>
          <div>
            <label className="label">Date</label>
            <DateField value={outreachForm.activity_date} onChange={(v) => setOutreachForm({ ...outreachForm, activity_date: v })} />
          </div>
          <button type="submit" className="btn-primary text-xs col-span-2 sm:col-span-1 h-[38px]">Log activity</button>
        </div>
      </form>

      {/* CRM Pipeline */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Select
          value={stageFilter}
          onChange={setStageFilter}
          className="w-auto min-w-[200px]"
          options={[{ value: 'all', label: `All pipeline stages (${data.leads.length})` }, ...PIPELINE]}
        />
        <button type="button" onClick={() => setLeadModal({ status: 'identified', last_contact: t })} className="btn-primary text-xs">
          <Plus className="w-4 h-4" /> Add lead / prospect
        </button>
      </div>

      {leads.length === 0 ? (
        <EmptyState icon={<Briefcase className="w-5 h-5" />} title="No leads in this stage" hint="Add founders and companies you contact to track follow-ups and deals." />
      ) : (
        <div className="grid md:grid-cols-2 gap-3">
          {leads.map((l) => (
            <div key={l.id} onClick={() => setLeadModal(l)} className="card p-4 cursor-pointer hover:border-ink/30 transition space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-ink">{l.name}{l.company ? ` · ${l.company}` : ''}</h3>
                  <p className="text-xs text-sub">{[l.industry, l.company_stage, l.service_opportunity].filter(Boolean).join(' · ') || 'Prospect'}</p>
                </div>
                <Badge tone={l.status === 'won' ? 'success' : l.status === 'lost' ? 'danger' : 'dark'}>
                  {label(PIPELINE, l.status)}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] text-sub">
                {l.next_follow_up && <span>Follow-up: {fmtDate(l.next_follow_up, 'd MMM')}</span>}
                {l.deal_value && <span>Value: {naira(l.deal_value)}</span>}
                {l.source && <span>Source: {l.source}</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lead Modal */}
      <Modal open={!!leadModal} onClose={() => setLeadModal(null)} title={leadModal?.id ? 'Edit lead' : 'New lead'} wide>
        {leadModal && (
          <form onSubmit={saveLead} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-2.5">
              <div><label className="label">Founder / contact name</label><input className="field" required value={leadModal.name ?? ''} onChange={(e) => setLeadModal({ ...leadModal, name: e.target.value })} /></div>
              <div><label className="label">Company</label><input className="field" value={leadModal.company ?? ''} onChange={(e) => setLeadModal({ ...leadModal, company: e.target.value })} /></div>
            </div>
            <div className="grid sm:grid-cols-3 gap-2.5">
              <div><label className="label">Pipeline stage</label><select className="field" value={leadModal.status ?? 'identified'} onChange={(e) => setLeadModal({ ...leadModal, status: e.target.value })}>{PIPELINE.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></div>
              <div><label className="label">Company stage</label><select className="field" value={leadModal.company_stage ?? ''} onChange={(e) => setLeadModal({ ...leadModal, company_stage: e.target.value })}><option value="">Select</option>{COMPANY_STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></div>
              <div><label className="label">Lead source</label><select className="field" value={leadModal.source ?? ''} onChange={(e) => setLeadModal({ ...leadModal, source: e.target.value })}><option value="">Select</option>{LEAD_SOURCES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></div>
            </div>
            <div className="grid sm:grid-cols-3 gap-2.5">
              <div><label className="label">Email</label><input className="field" value={leadModal.email ?? ''} onChange={(e) => setLeadModal({ ...leadModal, email: e.target.value })} /></div>
              <div><label className="label">Phone</label><input className="field" value={leadModal.phone ?? ''} onChange={(e) => setLeadModal({ ...leadModal, phone: e.target.value })} /></div>
              <div><label className="label">Industry</label><input className="field" value={leadModal.industry ?? ''} onChange={(e) => setLeadModal({ ...leadModal, industry: e.target.value })} /></div>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <div><label className="label">Website</label><input className="field" value={leadModal.website ?? ''} onChange={(e) => setLeadModal({ ...leadModal, website: e.target.value })} /></div>
              <div><label className="label">Social profile</label><input className="field" value={leadModal.social ?? ''} onChange={(e) => setLeadModal({ ...leadModal, social: e.target.value })} /></div>
            </div>
            <div className="grid sm:grid-cols-3 gap-2.5">
              <div><label className="label">Service opportunity</label><input className="field" value={leadModal.service_opportunity ?? ''} onChange={(e) => setLeadModal({ ...leadModal, service_opportunity: e.target.value })} /></div>
              <div><label className="label">Last contact</label><input type="date" className="field" value={leadModal.last_contact ?? ''} onChange={(e) => setLeadModal({ ...leadModal, last_contact: e.target.value })} /></div>
              <div><label className="label">Next follow-up</label><input type="date" className="field" value={leadModal.next_follow_up ?? ''} onChange={(e) => setLeadModal({ ...leadModal, next_follow_up: e.target.value })} /></div>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <div><label className="label">Potential business need</label><input className="field" value={leadModal.need ?? ''} onChange={(e) => setLeadModal({ ...leadModal, need: e.target.value })} /></div>
              <div><label className="label">Deal value (₦)</label><input type="number" min={0} className="field" value={leadModal.deal_value ?? ''} onChange={(e) => setLeadModal({ ...leadModal, deal_value: e.target.value })} /></div>
            </div>
            <div><label className="label">Notes</label><textarea rows={2} className="field resize-none" value={leadModal.notes ?? ''} onChange={(e) => setLeadModal({ ...leadModal, notes: e.target.value })} /></div>
            <div className="flex items-center justify-between pt-2 border-t border-line/60">
              {leadModal.id ? (
                <button type="button" onClick={async () => { await db.remove('leads', leadModal.id!); setLeadModal(null); }} className="btn-ghost text-xs text-rose-600"><Trash2 className="w-3.5 h-3.5" /> Delete</button>
              ) : <span />}
              <div className="flex gap-2">
                <button type="button" onClick={() => setLeadModal(null)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Save lead</button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Revenue Modal */}
      <Modal open={revModal} onClose={() => setRevModal(false)} title="Record business revenue">
        <form onSubmit={saveRevenue} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div><label className="label">Date</label><input type="date" className="field" required value={revForm.entry_date} onChange={(e) => setRevForm({ ...revForm, entry_date: e.target.value })} /></div>
            <div><label className="label">Amount (₦)</label><input type="number" min={1} className="field" required value={revForm.amount} onChange={(e) => setRevForm({ ...revForm, amount: e.target.value })} /></div>
          </div>
          <div><label className="label">Client</label><input className="field" value={revForm.client} onChange={(e) => setRevForm({ ...revForm, client: e.target.value })} /></div>
          <div><label className="label">Description</label><input className="field" value={revForm.description} onChange={(e) => setRevForm({ ...revForm, description: e.target.value })} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRevModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save revenue</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
