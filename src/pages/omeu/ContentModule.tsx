import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Loader2, Plus, RefreshCw, Trash2, Unlink, Video } from 'lucide-react';
import { Badge, EmptyState, Modal, ProgressBar } from '@/components/ui';
import { Select } from '@/components/Select';
import { CONTENT_FORMATS, CONTENT_STATUSES, PLATFORMS, label } from '@/lib/constants';
import { addDaysStr, fmtDate, today, weekStart } from '@/lib/dates';
import { api } from '@/lib/api';
import { db, refresh, saveSettings, toast, useData, useSettings } from '@/lib/store';
import type { Row } from '@/lib/types';

type SocialProvider = 'youtube' | 'instagram';
type SocialInfo = { configured: boolean; connected: boolean; accountName: string | null; lastSyncedAt: string | null; callbackUrl: string };

export function ContentModule() {
  const data = useData();
  const settings = useSettings();
  const [params, setParams] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState('all');
  const [editor, setEditor] = useState<Partial<Row> | null>(null);
  const [targetModal, setTargetModal] = useState<{ reels: string; carousels: string } | null>(null);
  const [savingTargets, setSavingTargets] = useState(false);
  const [social, setSocial] = useState<Record<SocialProvider, SocialInfo> | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [connecting, setConnecting] = useState<SocialProvider | null>(null);

  async function loadSocial() {
    try {
      const res = await api.socialStatus();
      setSocial(res.providers);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    loadSocial();
    const socialState = params.get('social');
    if (socialState === 'connected') {
      const prov = params.get('provider');
      toast(`${prov === 'youtube' ? 'YouTube' : 'Instagram'} connected!`, { tone: 'success' });
      const next = new URLSearchParams(params);
      next.delete('social');
      next.delete('provider');
      setParams(next, { replace: true });
      refresh();
    } else if (socialState === 'error') {
      toast(params.get('message') || 'Could not connect social account', { tone: 'error' });
      const next = new URLSearchParams(params);
      next.delete('social');
      next.delete('message');
      setParams(next, { replace: true });
    }
  }, []);

  async function connectProvider(provider: SocialProvider) {
    setConnecting(provider);
    try {
      const res = await api.socialConnect(provider);
      window.location.href = res.url;
    } catch (err: any) {
      toast(err?.message || 'Unable to start connection', { tone: 'error' });
      setConnecting(null);
    }
  }

  async function runSync(provider?: SocialProvider) {
    setSyncing(true);
    try {
      const res = await api.socialSync(provider);
      const errMsgs = Object.values(res.errors ?? {});
      if (errMsgs.length > 0) {
        toast(errMsgs[0], { tone: 'error' });
      } else {
        toast(`Synced ${res.synced} post${res.synced === 1 ? '' : 's'} & metrics`, { tone: 'success' });
      }
      await Promise.all([loadSocial(), refresh()]);
    } catch (err: any) {
      toast(err?.message || 'Sync failed', { tone: 'error' });
    } finally {
      setSyncing(false);
    }
  }

  const wStart = weekStart(today());
  const wEnd = addDaysStr(wStart, 6);
  const weekItems = data.content_items.filter((c) => {
    const d = c.published_at || c.publish_date;
    return d && d >= wStart && d <= wEnd;
  });
  const reelsThisWeek = weekItems.filter((c) => c.format === 'reel').length;
  const carouselsThisWeek = weekItems.filter((c) => c.format === 'carousel').length;
  const reelTarget = settings?.contentTargets?.reels ?? 2;
  const carTarget = settings?.contentTargets?.carousels ?? 3;

  const list = useMemo(
    () =>
      data.content_items
        .filter((c) => statusFilter === 'all' || c.status === statusFilter)
        .sort((a, b) => (a.publish_date ?? '9999').localeCompare(b.publish_date ?? '9999')),
    [data.content_items, statusFilter],
  );

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editor?.title?.trim()) return;
    const payload = {
      title: editor.title.trim(),
      format: editor.format ?? 'reel',
      platforms: Array.isArray(editor.platforms) ? editor.platforms : [],
      status: editor.status ?? 'idea',
      idea_notes: editor.idea_notes ?? null,
      caption: editor.caption ?? null,
      shoot_date: editor.shoot_date || null,
      edit_date: editor.edit_date || null,
      publish_date: editor.publish_date || null,
      published_at: editor.status === 'published' ? editor.published_at || editor.publish_date || today() : null,
      metrics: editor.metrics ?? {},
      notes: editor.notes ?? null,
    };
    if (editor.id) await db.update('content_items', editor.id, payload);
    else await db.insert('content_items', payload);
    setEditor(null);
    toast('Content saved', { tone: 'success' });
  }

  return (
    <div className="space-y-5">
      {/* Weekly Content Targets */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-sub">Weekly targets</span>
          <button
            type="button"
            onClick={() => setTargetModal({ reels: String(reelTarget), carousels: String(carTarget) })}
            className="text-[11px] text-sub hover:text-ink underline"
          >
            Edit targets
          </button>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="card p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-sub">Weekly Reels target</span>
              <span className="font-semibold text-ink">{reelsThisWeek} / {reelTarget}</span>
            </div>
            <ProgressBar value={(reelsThisWeek / Math.max(1, reelTarget)) * 100} className="h-1.5" />
          </div>
          <div className="card p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-sub">Weekly Carousels target</span>
              <span className="font-semibold text-ink">{carouselsThisWeek} / {carTarget}</span>
            </div>
            <ProgressBar value={(carouselsThisWeek / Math.max(1, carTarget)) * 100} className="h-1.5" />
          </div>
        </div>
      </div>

      {/* Social Auto-Sync */}
      {social && (
        <div className="card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink">Auto-sync views & reach</h3>
              <p className="text-[11px] text-sub">Connect YouTube or Instagram Business to pull published posts, views, reach, and engagement automatically.</p>
            </div>
            {(social.youtube.connected || social.instagram.connected) && (
              <button type="button" onClick={() => runSync()} disabled={syncing} className="btn-primary text-xs shrink-0">
                {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                {syncing ? 'Syncing…' : 'Sync now'}
              </button>
            )}
          </div>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {(['youtube', 'instagram'] as SocialProvider[]).map((prov) => {
              const info = social[prov];
              const title = prov === 'youtube' ? 'YouTube' : 'Instagram Business';
              return (
                <div key={prov} className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-canvas border border-line/70">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ink truncate">
                      {title}
                      {info.connected && info.accountName ? ` · ${info.accountName}` : ''}
                    </p>
                    <p className="text-[11px] text-sub truncate">
                      {info.connected
                        ? info.lastSyncedAt
                          ? `Synced ${fmtDate(info.lastSyncedAt.slice(0, 10), 'd MMM')}`
                          : 'Connected · Ready to sync'
                        : info.configured
                          ? 'Not connected'
                          : `Needs ${prov === 'youtube' ? 'GOOGLE_CLIENT_ID/SECRET' : 'META_APP_ID/SECRET'} in Vercel`}
                    </p>
                  </div>
                  {info.connected ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.socialDisconnect(prov);
                        toast(`${title} disconnected`);
                        loadSocial();
                      }}
                      className="btn-ghost text-xs text-sub hover:text-rose-500 shrink-0"
                      title={`Disconnect ${title}`}
                    >
                      <Unlink className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={connecting === prov}
                      onClick={() => connectProvider(prov)}
                      className="btn-secondary text-xs shrink-0"
                    >
                      {connecting === prov && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Connect
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Select
          value={statusFilter}
          onChange={setStatusFilter}
          className="w-auto min-w-[170px]"
          options={[{ value: 'all', label: `All statuses (${data.content_items.length})` }, ...CONTENT_STATUSES]}
        />
        <button
          type="button"
          onClick={() => setEditor({ format: 'reel', status: 'idea', platforms: ['Instagram'] })}
          className="btn-primary text-xs"
        >
          <Plus className="w-4 h-4" /> New content
        </button>
      </div>

      {/* Content List */}
      {list.length === 0 ? (
        <EmptyState icon={<Video className="w-5 h-5" />} title="No content items yet" hint="Plan your Reels, carousels, captions, shooting & editing dates here." />
      ) : (
        <div className="grid md:grid-cols-2 gap-3">
          {list.map((c) => (
            <div key={c.id} onClick={() => setEditor(c)} className="card p-4 cursor-pointer hover:border-ink/30 transition space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-ink">{c.title}</h3>
                  <p className="text-xs text-sub mt-0.5">
                    {label(CONTENT_FORMATS, c.format)}
                    {Array.isArray(c.platforms) && c.platforms.length > 0 && ` · ${c.platforms.join(', ')}`}
                  </p>
                </div>
                <Badge tone={c.status === 'published' ? 'success' : c.status === 'scheduled' ? 'dark' : 'neutral'}>
                  {label(CONTENT_STATUSES, c.status)}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] text-sub">
                {c.shoot_date && <span>Shoot: {fmtDate(c.shoot_date, 'd MMM')}</span>}
                {c.edit_date && <span>Edit: {fmtDate(c.edit_date, 'd MMM')}</span>}
                {c.publish_date && <span>Publish: {fmtDate(c.publish_date, 'd MMM')}</span>}
                {c.metrics?.views != null && c.metrics?.views !== '' && <span>Views: {Number(c.metrics.views).toLocaleString()}</span>}
                {c.metrics?.reach != null && c.metrics?.reach !== '' && <span>Reach: {Number(c.metrics.reach).toLocaleString()}</span>}
                {c.metrics?.engagement != null && c.metrics?.engagement !== '' && <span>Engagement: {Number(c.metrics.engagement).toLocaleString()}</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Editor Modal */}
      <Modal open={!!editor} onClose={() => setEditor(null)} title={editor?.id ? 'Edit content' : 'New content item'} wide>
        {editor && (
          <form onSubmit={save} className="space-y-3.5">
            <div>
              <label className="label">Title / hook</label>
              <input className="field font-medium" required value={editor.title ?? ''} onChange={(e) => setEditor({ ...editor, title: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="label">Format</label>
                <select className="field" value={editor.format ?? 'reel'} onChange={(e) => setEditor({ ...editor, format: e.target.value })}>
                  {CONTENT_FORMATS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Status</label>
                <select className="field" value={editor.status ?? 'idea'} onChange={(e) => setEditor({ ...editor, status: e.target.value })}>
                  {CONTENT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="label">Platforms</label>
              <div className="flex flex-wrap gap-1.5">
                {PLATFORMS.map((p) => {
                  const arr: string[] = Array.isArray(editor.platforms) ? editor.platforms : [];
                  const active = arr.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setEditor({ ...editor, platforms: active ? arr.filter((x) => x !== p) : [...arr, p] })}
                      className={`px-2.5 py-1 rounded-full text-xs border ${active ? 'bg-ink text-surface border-ink' : 'bg-canvas text-sub border-line'}`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="label">Shooting date</label>
                <input type="date" className="field" value={editor.shoot_date ?? ''} onChange={(e) => setEditor({ ...editor, shoot_date: e.target.value })} />
              </div>
              <div>
                <label className="label">Editing date</label>
                <input type="date" className="field" value={editor.edit_date ?? ''} onChange={(e) => setEditor({ ...editor, edit_date: e.target.value })} />
              </div>
              <div>
                <label className="label">Publishing date</label>
                <input type="date" className="field" value={editor.publish_date ?? ''} onChange={(e) => setEditor({ ...editor, publish_date: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="label">Caption</label>
              <textarea rows={3} className="field resize-none" value={editor.caption ?? ''} onChange={(e) => setEditor({ ...editor, caption: e.target.value })} />
            </div>
            <div>
              <label className="label">Idea notes / script</label>
              <textarea rows={2} className="field resize-none" value={editor.idea_notes ?? ''} onChange={(e) => setEditor({ ...editor, idea_notes: e.target.value })} />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="label">Views / reach</label>
                <input type="number" min={0} className="field" value={editor.metrics?.views ?? ''} onChange={(e) => setEditor({ ...editor, metrics: { ...(editor.metrics ?? {}), views: e.target.value } })} />
              </div>
              <div>
                <label className="label">Likes / saves</label>
                <input type="number" min={0} className="field" value={editor.metrics?.engagement ?? ''} onChange={(e) => setEditor({ ...editor, metrics: { ...(editor.metrics ?? {}), engagement: e.target.value } })} />
              </div>
              <div>
                <label className="label">Leads / DMs</label>
                <input type="number" min={0} className="field" value={editor.metrics?.leads ?? ''} onChange={(e) => setEditor({ ...editor, metrics: { ...(editor.metrics ?? {}), leads: e.target.value } })} />
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-line/60">
              {editor.id ? (
                <button type="button" onClick={async () => { await db.remove('content_items', editor.id!); setEditor(null); }} className="btn-ghost text-xs text-rose-600">
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              ) : <span />}
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditor(null)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Save</button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!targetModal} onClose={() => !savingTargets && setTargetModal(null)} title="Weekly content targets">
        {targetModal && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingTargets) return;
              setSavingTargets(true);
              try {
                await saveSettings({
                  contentTargets: {
                    reels: Math.max(0, Number(targetModal.reels || 0)),
                    carousels: Math.max(0, Number(targetModal.carousels || 0)),
                  },
                });
                setTargetModal(null);
                toast('Content targets updated', { tone: 'success' });
              } finally {
                setSavingTargets(false);
              }
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="label">Reels per week</label>
                <input type="number" min={0} className="field" value={targetModal.reels} onChange={(e) => setTargetModal({ ...targetModal, reels: e.target.value })} />
              </div>
              <div>
                <label className="label">Carousels per week</label>
                <input type="number" min={0} className="field" value={targetModal.carousels} onChange={(e) => setTargetModal({ ...targetModal, carousels: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setTargetModal(null)} className="btn-secondary" disabled={savingTargets}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={savingTargets}>
                {savingTargets && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {savingTargets ? 'Saving…' : 'Save targets'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
