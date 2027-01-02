import React, { useState } from 'react';
import { Award, Calendar, Loader2, Megaphone, Plus, Trash2, Users } from 'lucide-react';
import { Badge, CheckCircle, EmptyState, Modal } from '@/components/ui';
import {
  AD_PLATFORMS,
  CANDIDATE_STAGES,
  CLINIC_STATUSES,
  GRANT_STATUSES,
  NETWORK_TYPES,
  RECRUIT_STATUSES,
  REGISTRATION_STATUSES,
  label,
  naira,
} from '@/lib/constants';
import { fmtDate } from '@/lib/dates';
import { db, toast, useData } from '@/lib/store';
import { ui } from '@/lib/ui';
import type { Row } from '@/lib/types';

/* ==================== GRANTS ==================== */
export function GrantsModule() {
  const data = useData();
  const [modal, setModal] = useState<Partial<Row> | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!modal?.name?.trim()) return;
    const payload = {
      name: modal.name.trim(),
      organisation: modal.organisation || null,
      amount: modal.amount ? Number(modal.amount) : null,
      currency: modal.currency || 'NGN',
      eligibility: modal.eligibility || null,
      link: modal.link || null,
      opening_date: modal.opening_date || null,
      deadline: modal.deadline || null,
      requirements: modal.requirements || null,
      status: modal.status ?? 'researching',
      submission_date: modal.submission_date || null,
      result: modal.result || null,
      notes: modal.notes || null,
    };
    if (modal.id) await db.update('grants', modal.id, payload);
    else await db.insert('grants', payload);
    setModal(null);
    toast('Grant saved', { tone: 'success' });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-sub">Opportunity-based grant tracker — add relevant grants as you discover them.</p>
        <button type="button" onClick={() => setModal({ status: 'researching', currency: 'NGN' })} className="btn-primary text-xs">
          <Plus className="w-4 h-4" /> Add grant
        </button>
      </div>

      {data.grants.length === 0 ? (
        <EmptyState icon={<Award className="w-5 h-5" />} title="No grant opportunities yet" />
      ) : (
        <div className="grid md:grid-cols-2 gap-3">
          {data.grants.map((g) => (
            <div key={g.id} onClick={() => setModal(g)} className="card p-4 cursor-pointer hover:border-ink/30 transition space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-ink">{g.name}</h3>
                  <p className="text-xs text-sub">{g.organisation || 'Organisation'}</p>
                </div>
                <Badge tone={g.status === 'approved' ? 'success' : g.status === 'rejected' ? 'danger' : 'dark'}>
                  {label(GRANT_STATUSES, g.status)}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] text-sub">
                {g.amount && <span>Amount: {g.currency} {Number(g.amount).toLocaleString()}</span>}
                {g.deadline && <span>Deadline: {fmtDate(g.deadline, 'd MMM yyyy')}</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.id ? 'Edit grant' : 'New grant opportunity'} wide>
        {modal && (
          <form onSubmit={save} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-2.5">
              <div><label className="label">Grant name</label><input className="field" required value={modal.name ?? ''} onChange={(e) => setModal({ ...modal, name: e.target.value })} /></div>
              <div><label className="label">Organisation</label><input className="field" value={modal.organisation ?? ''} onChange={(e) => setModal({ ...modal, organisation: e.target.value })} /></div>
            </div>
            <div className="grid sm:grid-cols-3 gap-2.5">
              <div><label className="label">Status</label><select className="field" value={modal.status ?? 'researching'} onChange={(e) => setModal({ ...modal, status: e.target.value })}>{GRANT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></div>
              <div><label className="label">Currency</label><input className="field" value={modal.currency ?? 'NGN'} onChange={(e) => setModal({ ...modal, currency: e.target.value })} /></div>
              <div><label className="label">Funding amount</label><input type="number" min={0} className="field" value={modal.amount ?? ''} onChange={(e) => setModal({ ...modal, amount: e.target.value })} /></div>
            </div>
            <div className="grid sm:grid-cols-3 gap-2.5">
              <div><label className="label">Opening date</label><input type="date" className="field" value={modal.opening_date ?? ''} onChange={(e) => setModal({ ...modal, opening_date: e.target.value })} /></div>
              <div><label className="label">Deadline</label><input type="date" className="field" value={modal.deadline ?? ''} onChange={(e) => setModal({ ...modal, deadline: e.target.value })} /></div>
              <div><label className="label">Submission date</label><input type="date" className="field" value={modal.submission_date ?? ''} onChange={(e) => setModal({ ...modal, submission_date: e.target.value })} /></div>
            </div>
            <div><label className="label">Application link</label><input className="field" value={modal.link ?? ''} onChange={(e) => setModal({ ...modal, link: e.target.value })} /></div>
            <div><label className="label">Eligibility & requirements</label><textarea rows={2} className="field resize-none" value={modal.requirements ?? ''} onChange={(e) => setModal({ ...modal, requirements: e.target.value })} /></div>
            <div><label className="label">Result & notes</label><textarea rows={2} className="field resize-none" value={modal.notes ?? ''} onChange={(e) => setModal({ ...modal, notes: e.target.value })} /></div>
            <div className="flex items-center justify-between pt-2 border-t border-line/60">
              {modal.id ? (
                <button
                  type="button"
                  onClick={() =>
                    ui.askConfirm({
                      title: 'Delete grant?',
                      message: `Are you sure you want to delete "${modal.name || 'this grant'}"?`,
                      onConfirm: async () => {
                        await db.remove('grants', modal.id!);
                        setModal(null);
                        toast('Grant deleted');
                      },
                    })
                  }
                  className="btn-ghost text-xs text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              ) : <span />}
              <div className="flex gap-2"><button type="button" onClick={() => setModal(null)} className="btn-secondary">Cancel</button><button type="submit" className="btn-primary">Save</button></div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

/* ==================== EVENTS & CLINICS ==================== */
export function ClinicsModule() {
  const data = useData();
  const [selected, setSelected] = useState<Row | null>(null);
  const [creating, setCreating] = useState<{ title: string; quarter: number; theme: string; event_date: string } | null>(null);
  const [savingClinic, setSavingClinic] = useState(false);
  const clinics = [...data.product_clinics].sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  const active = selected ? data.product_clinics.find((c) => c.id === selected.id) ?? null : null;

  async function createClinic(e: React.FormEvent) {
    e.preventDefault();
    if (!creating?.title.trim() || savingClinic) return;
    setSavingClinic(true);
    try {
      const nextNum = clinics.reduce((m, c) => Math.max(m, Number(c.number ?? 0)), 0) + 1;
      const row = await db.insert('product_clinics', {
        number: nextNum,
        quarter: creating.quarter,
        title: creating.title.trim(),
        theme: creating.theme.trim() || null,
        event_date: creating.event_date || null,
        status: 'planning',
      });
      if (row) {
        toast('Event added', { tone: 'success' });
        setCreating(null);
      }
    } finally {
      setSavingClinic(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-sub">Workshops, webinars, clinics, or recurring client events</p>
        <button
          type="button"
          onClick={() => setCreating({ title: '', quarter: 1, theme: '', event_date: '' })}
          className="btn-primary text-xs shrink-0"
        >
          <Plus className="w-3.5 h-3.5" /> Add event
        </button>
      </div>

      {clinics.length === 0 ? (
        <EmptyState
          variant="events"
          title="No workshops or clinics yet"
          hint="Create your own workshops, webinars, or client events to plan tasks, registrations, and follow-ups."
          action={
            <button type="button" onClick={() => setCreating({ title: '', quarter: 1, theme: '', event_date: '' })} className="btn-primary text-xs">
              + Add event
            </button>
          }
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {clinics.map((c) => {
            const tasks = data.tasks.filter((t) => t.project_id && t.project_id === c.project_id && !t.parent_id);
            const done = tasks.filter((t) => t.status === 'completed').length;
            return (
              <div key={c.id} onClick={() => setSelected(c)} className="card p-5 cursor-pointer hover:border-ink/30 transition space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold text-sub uppercase">Q{c.quarter} · 2027</span>
                    <h3 className="text-base font-semibold text-ink">{c.title}</h3>
                  </div>
                  <Badge tone={c.status === 'completed' ? 'success' : 'dark'}>{label(CLINIC_STATUSES, c.status)}</Badge>
                </div>
                <p className="text-xs text-sub">{c.theme || 'Set theme, objective and target audience'}</p>
                <div className="flex flex-wrap gap-3 text-[11px] text-sub pt-1">
                  <span>Date: {c.event_date ? fmtDate(c.event_date, 'd MMM yyyy') : 'TBD'}</span>
                  <span>Tasks: {done}/{tasks.length}</span>
                  {c.attendance != null && <span>Attendance: {c.attendance}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={!!creating} onClose={() => !savingClinic && setCreating(null)} title="New workshop or event">
        {creating && (
          <form onSubmit={createClinic} className="space-y-3">
            <div>
              <label className="label">Title</label>
              <input className="field" required disabled={savingClinic} value={creating.title} onChange={(e) => setCreating({ ...creating, title: e.target.value })} placeholder="e.g. Client Workshop 01" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="label">Quarter</label>
                <select className="field" disabled={savingClinic} value={creating.quarter} onChange={(e) => setCreating({ ...creating, quarter: Number(e.target.value) })}>
                  {[1, 2, 3, 4].map((q) => <option key={q} value={q}>Q{q}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Event date</label>
                <input type="date" className="field" disabled={savingClinic} value={creating.event_date} onChange={(e) => setCreating({ ...creating, event_date: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="label">Theme / focus</label>
              <input className="field" disabled={savingClinic} value={creating.theme} onChange={(e) => setCreating({ ...creating, theme: e.target.value })} placeholder="Optional theme" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreating(null)} className="btn-secondary" disabled={savingClinic}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={savingClinic}>
                {savingClinic && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {savingClinic ? 'Adding…' : 'Add event'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!active} onClose={() => setSelected(null)} title={active?.title} subtitle={active ? `Q${active.quarter} Event` : ''} wide>
        {active && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label className="label">Status</label>
                <select className="field" value={active.status} onChange={(e) => db.update('product_clinics', active.id, { status: e.target.value })}>
                  {CLINIC_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Event date</label>
                <input type="date" className="field" value={active.event_date ?? ''} onChange={(e) => db.update('product_clinics', active.id, { event_date: e.target.value || null })} />
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <div><label className="label">Theme</label><input className="field" defaultValue={active.theme ?? ''} onBlur={(e) => db.update('product_clinics', active.id, { theme: e.target.value })} /></div>
              <div><label className="label">Target audience</label><input className="field" defaultValue={active.audience ?? ''} onBlur={(e) => db.update('product_clinics', active.id, { audience: e.target.value })} /></div>
            </div>
            <div><label className="label">Objective</label><textarea rows={2} className="field resize-none" defaultValue={active.objective ?? ''} onBlur={(e) => db.update('product_clinics', active.id, { objective: e.target.value })} /></div>
            <div className="grid grid-cols-3 gap-2.5">
              <div><label className="label">Registration link</label><input className="field" defaultValue={active.registration_link ?? ''} onBlur={(e) => db.update('product_clinics', active.id, { registration_link: e.target.value })} /></div>
              <div><label className="label">Registrations</label><input type="number" min={0} className="field" defaultValue={active.registrations ?? ''} onBlur={(e) => db.update('product_clinics', active.id, { registrations: e.target.value ? Number(e.target.value) : null })} /></div>
              <div><label className="label">Attendance</label><input type="number" min={0} className="field" defaultValue={active.attendance ?? ''} onBlur={(e) => db.update('product_clinics', active.id, { attendance: e.target.value ? Number(e.target.value) : null })} /></div>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <div><label className="label">Feedback</label><textarea rows={2} className="field resize-none" defaultValue={active.feedback ?? ''} onBlur={(e) => db.update('product_clinics', active.id, { feedback: e.target.value })} /></div>
              <div><label className="label">Post-event follow-up & client opportunities</label><textarea rows={2} className="field resize-none" defaultValue={active.opportunities ?? ''} onBlur={(e) => db.update('product_clinics', active.id, { opportunities: e.target.value })} /></div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <p className="label mb-0">Planning tasks</p>
                <button type="button" onClick={() => ui.openQuickAdd({ project_id: active.project_id, category: 'business' })} className="btn-ghost text-xs">+ Add task</button>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {data.tasks.filter((t) => t.project_id === active.project_id && !t.parent_id).map((t) => (
                  <div key={t.id} onClick={() => ui.openItem(`t:${t.id}`)} className="flex items-center justify-between px-3 py-2 rounded-xl bg-canvas border border-line/60 text-xs cursor-pointer">
                    <span className={t.status === 'completed' ? 'line-through text-sub' : 'text-ink'}>{t.title}</span>
                    <span className="text-sub">{t.due_date ?? ''}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-start pt-2 border-t border-line/60">
              <button
                type="button"
                onClick={() =>
                  ui.askConfirm({
                    title: 'Delete event?',
                    message: `Are you sure you want to delete "${active.title}"?`,
                    onConfirm: async () => {
                      await db.remove('product_clinics', active.id);
                      setSelected(null);
                      toast('Event removed');
                    },
                  })
                }
                className="btn-ghost text-xs text-rose-600"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete event
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ==================== NETWORKING ==================== */
export function NetworkingModule() {
  const data = useData();
  const [modal, setModal] = useState<Partial<Row> | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!modal?.name?.trim()) return;
    const payload = {
      name: modal.name.trim(),
      type: modal.type ?? 'startup_event',
      event_date: modal.event_date || null,
      location: modal.location || null,
      link: modal.link || null,
      registration_status: modal.registration_status ?? 'interested',
      contacts: modal.contacts || null,
      follow_up: modal.follow_up || null,
      notes: modal.notes || null,
    };
    if (modal.id) await db.update('networking_events', modal.id, payload);
    else await db.insert('networking_events', payload);
    setModal(null);
    toast('Saved', { tone: 'success' });
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button type="button" onClick={() => setModal({ type: 'startup_event', registration_status: 'interested' })} className="btn-primary text-xs">
          <Plus className="w-4 h-4" /> Add event / partnership
        </button>
      </div>
      {data.networking_events.length === 0 ? (
        <EmptyState icon={<Calendar className="w-5 h-5" />} title="No networking events or partnerships yet" />
      ) : (
        <div className="grid md:grid-cols-2 gap-3">
          {data.networking_events.map((n) => (
            <div key={n.id} onClick={() => setModal(n)} className="card p-4 cursor-pointer hover:border-ink/30 transition space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-ink">{n.name}</h3>
                  <p className="text-xs text-sub">{label(NETWORK_TYPES, n.type)}{n.location ? ` · ${n.location}` : ''}</p>
                </div>
                <Badge>{label(REGISTRATION_STATUSES, n.registration_status)}</Badge>
              </div>
              {n.event_date && <p className="text-[11px] text-sub">{fmtDate(n.event_date, 'EEE, d MMM yyyy')}</p>}
            </div>
          ))}
        </div>
      )}
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.id ? 'Edit event / partnership' : 'New event / partnership'} wide>
        {modal && (
          <form onSubmit={save} className="space-y-3">
            <div><label className="label">Name</label><input className="field" required value={modal.name ?? ''} onChange={(e) => setModal({ ...modal, name: e.target.value })} /></div>
            <div className="grid sm:grid-cols-3 gap-2.5">
              <div><label className="label">Type</label><select className="field" value={modal.type ?? 'startup_event'} onChange={(e) => setModal({ ...modal, type: e.target.value })}>{NETWORK_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></div>
              <div><label className="label">Status</label><select className="field" value={modal.registration_status ?? 'interested'} onChange={(e) => setModal({ ...modal, registration_status: e.target.value })}>{REGISTRATION_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></div>
              <div><label className="label">Date</label><input type="date" className="field" value={modal.event_date ?? ''} onChange={(e) => setModal({ ...modal, event_date: e.target.value })} /></div>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <div><label className="label">Location</label><input className="field" value={modal.location ?? ''} onChange={(e) => setModal({ ...modal, location: e.target.value })} /></div>
              <div><label className="label">Registration link</label><input className="field" value={modal.link ?? ''} onChange={(e) => setModal({ ...modal, link: e.target.value })} /></div>
            </div>
            <div><label className="label">Contacts met</label><textarea rows={2} className="field resize-none" value={modal.contacts ?? ''} onChange={(e) => setModal({ ...modal, contacts: e.target.value })} /></div>
            <div><label className="label">Follow-up notes</label><textarea rows={2} className="field resize-none" value={modal.follow_up ?? ''} onChange={(e) => setModal({ ...modal, follow_up: e.target.value })} /></div>
            <div className="flex items-center justify-between pt-2 border-t border-line/60">
              {modal.id ? (
                <button
                  type="button"
                  onClick={() =>
                    ui.askConfirm({
                      title: 'Delete networking item?',
                      message: `Are you sure you want to delete "${modal.name || 'this item'}"?`,
                      onConfirm: async () => {
                        await db.remove('networking_events', modal.id!);
                        setModal(null);
                        toast('Deleted');
                      },
                    })
                  }
                  className="btn-ghost text-xs text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              ) : <span />}
              <div className="flex gap-2"><button type="button" onClick={() => setModal(null)} className="btn-secondary">Cancel</button><button type="submit" className="btn-primary">Save</button></div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

/* ==================== TEAM EXPANSION ==================== */
export function TeamModule() {
  const data = useData();
  const [candForm, setCandForm] = useState<Record<string, string>>({});
  const [creatingRole, setCreatingRole] = useState<{ title: string; description: string; budget: string; responsibilities: string } | null>(null);
  const [savingRole, setSavingRole] = useState(false);

  async function createRole(e: React.FormEvent) {
    e.preventDefault();
    if (!creatingRole?.title.trim() || savingRole) return;
    setSavingRole(true);
    try {
      const onboarding = ['Sign agreement / contract', 'Share brand & tone guidelines', 'Grant tool access', 'Set 30-day goals', 'Schedule weekly check-ins'].map((l) => ({
        label: l,
        done: false,
      }));
      const row = await db.insert('recruitment_roles', {
        title: creatingRole.title.trim(),
        description: creatingRole.description.trim() || null,
        budget: creatingRole.budget ? Number(creatingRole.budget) : null,
        responsibilities: creatingRole.responsibilities.trim() || null,
        status: 'on_hold',
        onboarding,
      });
      if (row) {
        toast('Role added', { tone: 'success' });
        setCreatingRole(null);
      }
    } finally {
      setSavingRole(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-sub">Add roles you plan to hire for when business needs and capacity align.</p>
        <button
          type="button"
          onClick={() => setCreatingRole({ title: '', description: '', budget: '', responsibilities: '' })}
          className="btn-primary text-xs shrink-0"
        >
          <Plus className="w-3.5 h-3.5" /> Add role
        </button>
      </div>

      {data.recruitment_roles.length === 0 ? (
        <EmptyState
          title="No hiring roles yet"
          hint="Add any role you want to plan, budget, and track candidates for."
          action={
            <button type="button" onClick={() => setCreatingRole({ title: '', description: '', budget: '', responsibilities: '' })} className="btn-primary text-xs">
              + Add role
            </button>
          }
        />
      ) : (
      <div className="grid lg:grid-cols-2 gap-4">
        {data.recruitment_roles.map((r) => {
          const candidates = data.candidates.filter((c) => c.role_id === r.id);
          const onboarding: { label: string; done: boolean }[] = Array.isArray(r.onboarding) ? r.onboarding : [];
          return (
            <div key={r.id} className="card p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-ink">{r.title}</h3>
                  <p className="text-xs text-sub mt-0.5">{r.description}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <select className="field w-auto text-xs" value={r.status} onChange={(e) => db.update('recruitment_roles', r.id, { status: e.target.value })}>
                    {RECRUIT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      ui.askConfirm({
                        title: 'Delete role?',
                        message: `Are you sure you want to delete "${r.title}" and its candidates?`,
                        onConfirm: async () => {
                          await db.remove('recruitment_roles', r.id);
                          toast('Role deleted');
                        },
                      })
                    }
                    className="p-1.5 rounded-full text-faint hover:text-rose-600 transition"
                    aria-label="Delete role"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="label">Monthly budget (₦)</label>
                  <input type="number" min={0} className="field" defaultValue={r.budget ?? ''} onBlur={(e) => db.update('recruitment_roles', r.id, { budget: e.target.value ? Number(e.target.value) : null })} />
                </div>
                <div>
                  <label className="label">Hiring decision</label>
                  <input className="field" defaultValue={r.decision ?? ''} onBlur={(e) => db.update('recruitment_roles', r.id, { decision: e.target.value })} placeholder="Pending capacity" />
                </div>
              </div>
              <div>
                <label className="label">Responsibilities</label>
                <textarea rows={3} className="field resize-none text-xs" defaultValue={r.responsibilities ?? ''} onBlur={(e) => db.update('recruitment_roles', r.id, { responsibilities: e.target.value })} />
              </div>

              {/* Candidates */}
              <div>
                <p className="label">Candidates ({candidates.length})</p>
                <div className="space-y-1.5 mb-2">
                  {candidates.map((c) => (
                    <div key={c.id} className="p-2.5 rounded-xl bg-canvas border border-line/60 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium">{c.name}</span>
                        <div className="flex items-center gap-1.5">
                          <select className="text-[11px] bg-surface border border-line rounded-lg pl-2 pr-6 py-1" value={c.stage} onChange={(e) => db.update('candidates', c.id, { stage: e.target.value })}>
                            {CANDIDATE_STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              ui.askConfirm({
                                title: 'Remove candidate?',
                                message: `Are you sure you want to remove "${c.name}"?`,
                                onConfirm: async () => {
                                  await db.remove('candidates', c.id);
                                },
                              })
                            }
                            className="text-faint hover:text-rose-600 text-xs"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                      <input className="field text-xs py-1" defaultValue={c.interview_notes ?? ''} onBlur={(e) => db.update('candidates', c.id, { interview_notes: e.target.value })} placeholder="Interview notes…" />
                    </div>
                  ))}
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const name = (candForm[r.id] ?? '').trim();
                    if (!name) return;
                    await db.insert('candidates', { role_id: r.id, name, stage: 'applied' });
                    setCandForm((s) => ({ ...s, [r.id]: '' }));
                  }}
                  className="flex gap-2"
                >
                  <input className="field" value={candForm[r.id] ?? ''} onChange={(e) => setCandForm((s) => ({ ...s, [r.id]: e.target.value }))} placeholder="Add candidate name…" />
                  <button type="submit" className="btn-secondary shrink-0 text-xs">Add</button>
                </form>
              </div>

              {/* Onboarding checklist */}
              <div>
                <p className="label">Onboarding checklist</p>
                <div className="space-y-1">
                  {onboarding.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-xs">
                      <CheckCircle
                        size="sm"
                        checked={item.done}
                        category="business"
                        onClick={() => {
                          const next = onboarding.map((x, j) => (j === idx ? { ...x, done: !x.done } : x));
                          db.update('recruitment_roles', r.id, { onboarding: next });
                        }}
                      />
                      <span className={item.done ? 'line-through text-sub' : 'text-ink'}>{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}

      <Modal open={!!creatingRole} onClose={() => !savingRole && setCreatingRole(null)} title="New hiring role">
        {creatingRole && (
          <form onSubmit={createRole} className="space-y-3">
            <div>
              <label className="label">Role title</label>
              <input className="field" required disabled={savingRole} value={creatingRole.title} onChange={(e) => setCreatingRole({ ...creatingRole, title: e.target.value })} placeholder="e.g. Operations Assistant" />
            </div>
            <div>
              <label className="label">Short description</label>
              <input className="field" disabled={savingRole} value={creatingRole.description} onChange={(e) => setCreatingRole({ ...creatingRole, description: e.target.value })} placeholder="What this role supports" />
            </div>
            <div>
              <label className="label">Monthly budget (₦)</label>
              <input type="number" min={0} className="field" disabled={savingRole} value={creatingRole.budget} onChange={(e) => setCreatingRole({ ...creatingRole, budget: e.target.value })} placeholder="Optional" />
            </div>
            <div>
              <label className="label">Responsibilities</label>
              <textarea rows={3} className="field resize-none" disabled={savingRole} value={creatingRole.responsibilities} onChange={(e) => setCreatingRole({ ...creatingRole, responsibilities: e.target.value })} placeholder="Key responsibilities…" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreatingRole(null)} className="btn-secondary" disabled={savingRole}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={savingRole}>
                {savingRole && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {savingRole ? 'Adding…' : 'Add role'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

/* ==================== PAID ADVERTISING ==================== */
export function AdsModule() {
  const data = useData();
  const [modal, setModal] = useState<Partial<Row> | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!modal?.name?.trim()) return;
    const num = (v: unknown) => (v === '' || v == null ? null : Number(v));
    const payload = {
      name: modal.name.trim(),
      platform: modal.platform || AD_PLATFORMS[0],
      objective: modal.objective || null,
      audience: modal.audience || null,
      budget: num(modal.budget),
      spend: num(modal.spend),
      start_date: modal.start_date || null,
      end_date: modal.end_date || null,
      impressions: num(modal.impressions),
      clicks: num(modal.clicks),
      leads: num(modal.leads),
      consultations: num(modal.consultations),
      conversions: num(modal.conversions),
      results: modal.results || null,
    };
    if (modal.id) await db.update('ad_campaigns', modal.id, payload);
    else await db.insert('ad_campaigns', payload);
    setModal(null);
    toast('Campaign saved', { tone: 'success' });
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button type="button" onClick={() => setModal({ platform: AD_PLATFORMS[0] })} className="btn-primary text-xs">
          <Plus className="w-4 h-4" /> New campaign
        </button>
      </div>
      {data.ad_campaigns.length === 0 ? (
        <EmptyState icon={<Megaphone className="w-5 h-5" />} title="No paid ad campaigns yet" hint="Evaluated in Q3 — track budget, leads, cost per lead and conversions here." />
      ) : (
        <div className="grid md:grid-cols-2 gap-3">
          {data.ad_campaigns.map((a) => {
            const spend = Number(a.spend ?? a.budget ?? 0);
            const cpl = a.leads ? Math.round(spend / Number(a.leads)) : null;
            return (
              <div key={a.id} onClick={() => setModal(a)} className="card p-4 cursor-pointer hover:border-ink/30 transition space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">{a.name}</h3>
                    <p className="text-xs text-sub">{a.platform}{a.objective ? ` · ${a.objective}` : ''}</p>
                  </div>
                  <Badge>{naira(a.budget)}</Badge>
                </div>
                <div className="flex flex-wrap gap-3 text-[11px] text-sub">
                  {a.impressions != null && <span>Impr: {a.impressions}</span>}
                  {a.clicks != null && <span>Clicks: {a.clicks}</span>}
                  {a.leads != null && <span>Leads: {a.leads}</span>}
                  {cpl != null && <span>CPL: {naira(cpl)}</span>}
                  {a.conversions != null && <span>Conv: {a.conversions}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.id ? 'Edit campaign' : 'New ad campaign'} wide>
        {modal && (
          <form onSubmit={save} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-2.5">
              <div><label className="label">Campaign name</label><input className="field" required value={modal.name ?? ''} onChange={(e) => setModal({ ...modal, name: e.target.value })} /></div>
              <div><label className="label">Platform</label><select className="field" value={modal.platform ?? AD_PLATFORMS[0]} onChange={(e) => setModal({ ...modal, platform: e.target.value })}>{AD_PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}</select></div>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <div><label className="label">Objective</label><input className="field" value={modal.objective ?? ''} onChange={(e) => setModal({ ...modal, objective: e.target.value })} /></div>
              <div><label className="label">Target audience</label><input className="field" value={modal.audience ?? ''} onChange={(e) => setModal({ ...modal, audience: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div><label className="label">Budget (₦)</label><input type="number" min={0} className="field" value={modal.budget ?? ''} onChange={(e) => setModal({ ...modal, budget: e.target.value })} /></div>
              <div><label className="label">Spend (₦)</label><input type="number" min={0} className="field" value={modal.spend ?? ''} onChange={(e) => setModal({ ...modal, spend: e.target.value })} /></div>
              <div><label className="label">Start date</label><input type="date" className="field" value={modal.start_date ?? ''} onChange={(e) => setModal({ ...modal, start_date: e.target.value })} /></div>
              <div><label className="label">End date</label><input type="date" className="field" value={modal.end_date ?? ''} onChange={(e) => setModal({ ...modal, end_date: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div><label className="label">Impressions</label><input type="number" min={0} className="field" value={modal.impressions ?? ''} onChange={(e) => setModal({ ...modal, impressions: e.target.value })} /></div>
              <div><label className="label">Clicks</label><input type="number" min={0} className="field" value={modal.clicks ?? ''} onChange={(e) => setModal({ ...modal, clicks: e.target.value })} /></div>
              <div><label className="label">Leads</label><input type="number" min={0} className="field" value={modal.leads ?? ''} onChange={(e) => setModal({ ...modal, leads: e.target.value })} /></div>
              <div><label className="label">Consultations</label><input type="number" min={0} className="field" value={modal.consultations ?? ''} onChange={(e) => setModal({ ...modal, consultations: e.target.value })} /></div>
              <div><label className="label">Conversions</label><input type="number" min={0} className="field" value={modal.conversions ?? ''} onChange={(e) => setModal({ ...modal, conversions: e.target.value })} /></div>
            </div>
            <div><label className="label">Results & takeaways</label><textarea rows={2} className="field resize-none" value={modal.results ?? ''} onChange={(e) => setModal({ ...modal, results: e.target.value })} /></div>
            <div className="flex items-center justify-between pt-2 border-t border-line/60">
              {modal.id ? (
                <button
                  type="button"
                  onClick={() =>
                    ui.askConfirm({
                      title: 'Delete campaign?',
                      message: `Are you sure you want to delete "${modal.name || 'this campaign'}"?`,
                      onConfirm: async () => {
                        await db.remove('ad_campaigns', modal.id!);
                        setModal(null);
                        toast('Campaign deleted');
                      },
                    })
                  }
                  className="btn-ghost text-xs text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              ) : <span />}
              <div className="flex gap-2"><button type="button" onClick={() => setModal(null)} className="btn-secondary">Cancel</button><button type="submit" className="btn-primary">Save</button></div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
