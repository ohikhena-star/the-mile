import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { ArrowLeft, Check, Edit3, Loader2, MessageSquarePlus, Plus, Search, Share2, Square, Trash2, X } from 'lucide-react';
import { NoteEditor, noteStyleClasses, sanitizeNoteHtml } from '@/components/NoteEditor';
import { ShareCardModal } from '@/components/ShareCardModal';
import { Badge, EmptyState, PageHeader, Tabs } from '@/components/ui';
import { fmtDate, today } from '@/lib/dates';
import { stripHtml } from '@/lib/share';
import type { ShareCardPayload } from '@/lib/shareCard';
import { JOURNAL_KINDS, journalKind, reflectionKind, type JournalKind } from '@/lib/prompts';
import { db, toast, useData } from '@/lib/store';
import { ui } from '@/lib/ui';
import type { Row } from '@/lib/types';

type NoteMedia = { id: string; kind: 'image' | 'video' | 'audio'; name: string; dataUrl: string };

export function Journal() {
  const data = useData();
  const [params] = useSearchParams();
  const initial = (params.get('kind') as JournalKind | 'task_reflections') || 'daily';
  const [tab, setTab] = useState<JournalKind | 'task_reflections'>(initial);
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState<Partial<Row> | null>(null);
  const [insertSignal, setInsertSignal] = useState<{ id: number; html: string } | null>(null);
  const [promptsOpen, setPromptsOpen] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [recording, setRecording] = useState(false);
  const [sharePayload, setSharePayload] = useState<ShareCardPayload | null>(null);
  const promptRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  function appendMedia(item: NoteMedia) {
    setEditor((ed) => {
      if (!ed) return ed;
      const existing: NoteMedia[] = Array.isArray(ed.answers?.__media) ? ed.answers.__media : [];
      return { ...ed, answers: { ...(ed.answers ?? {}), __media: [...existing, item] } };
    });
  }

  function removeMedia(id: string) {
    setEditor((ed) => {
      if (!ed) return ed;
      const existing: NoteMedia[] = Array.isArray(ed.answers?.__media) ? ed.answers.__media : [];
      return { ...ed, answers: { ...(ed.answers ?? {}), __media: existing.filter((m) => m.id !== id) } };
    });
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>, kind: NoteMedia['kind']) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      toast('Please choose a file under 6 MB', { tone: 'error' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        appendMedia({ id: crypto.randomUUID(), kind, name: file.name, dataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  }

  async function toggleVoiceRecord() {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      audioInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            appendMedia({
              id: crypto.randomUUID(),
              kind: 'audio',
              name: `Voice note · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
              dataUrl: reader.result,
            });
          }
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      audioInputRef.current?.click();
    }
  }

  useEffect(() => {
    if (!promptsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!promptRef.current?.contains(e.target as Node)) setPromptsOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [promptsOpen]);

  useEffect(() => {
    ui.setFabAction(() => (tab === 'task_reflections' ? ui.openReflection(null) : openNew(tab)));
    return () => ui.setFabAction(null);
  }, [tab]);

  const entries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.journal_entries
      .filter((e) => e.kind === tab)
      .filter((e) => !q || (e.title ?? '').toLowerCase().includes(q) || (e.body ?? '').toLowerCase().includes(q) || JSON.stringify(e.answers).toLowerCase().includes(q))
      .sort((a, b) => b.period_date.localeCompare(a.period_date));
  }, [data.journal_entries, tab, search]);

  const taskReflections = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.reflections
      .filter((r) => !q || r.title.toLowerCase().includes(q) || (r.note ?? '').toLowerCase().includes(q) || JSON.stringify(r.answers).toLowerCase().includes(q))
      .sort((a, b) => b.entry_date.localeCompare(a.entry_date));
  }, [data.reflections, search]);

  function openNew(kind: JournalKind) {
    setEditor({
      kind,
      period_date: today(),
      title: kind === 'private' ? '' : `${journalKind(kind).label} — ${fmtDate(today(), 'd MMM yyyy')}`,
      answers: { __font: 'sans', __size: 'md', __lined: true },
      body: '',
    });
  }

  async function saveEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!editor) return;
    setSavingNote(true);
    try {
      const payload = {
        kind: editor.kind ?? 'daily',
        period_date: editor.period_date || today(),
        title: editor.title?.trim() || journalKind(editor.kind ?? 'daily').label,
        answers: editor.answers ?? {},
        body: editor.body ? sanitizeNoteHtml(editor.body) : null,
      };
      if (editor.id) await db.update('journal_entries', editor.id, payload);
      else await db.insert('journal_entries', payload);
      setEditor(null);
      toast('Note saved', { tone: 'success' });
    } finally {
      setSavingNote(false);
    }
  }

  if (editor) {
    const kindMeta = journalKind(editor.kind ?? 'daily');
    const mediaList: NoteMedia[] = Array.isArray(editor.answers?.__media) ? editor.answers.__media : [];
    return (
      <form onSubmit={saveEntry} className="fixed inset-0 z-40 bg-canvas flex flex-col overflow-x-hidden">
        {/* Pinned Top Bar: Back + Kind on left, Cancel & Save icons on right */}
        <div className="shrink-0 border-b border-line/60 bg-surface px-4 sm:px-6 py-3">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setEditor(null)}
                disabled={savingNote}
                className="w-9 h-9 rounded-full bg-canvas border border-line text-ink hover:bg-muted transition flex items-center justify-center shrink-0"
                aria-label="Back to notes"
                title="Back to notes"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-medium text-sub truncate">{kindMeta.label}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const plain = stripHtml(editor.body ?? '');
                  setSharePayload({
                    kind: 'note',
                    badge: kindMeta.label,
                    title: editor.title?.trim() || kindMeta.label,
                    subtitle: editor.answers?.__subtitle || fmtDate(editor.period_date || today(), 'EEE, d MMM yyyy'),
                    bullets: plain
                      .split(/\n+/)
                      .map((l) => l.trim())
                      .filter(Boolean)
                      .slice(0, 5),
                    textFallback: `${editor.title?.trim() || kindMeta.label}\n${editor.answers?.__subtitle ? `${editor.answers.__subtitle}\n` : ''}\n${plain}`.trim(),
                  });
                }}
                disabled={savingNote}
                className="w-9 h-9 rounded-full bg-canvas border border-line text-sub hover:text-ink hover:bg-muted transition flex items-center justify-center"
                aria-label="Share note"
                title="Share note"
              >
                <Share2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setEditor(null)}
                disabled={savingNote}
                className="w-9 h-9 rounded-full bg-canvas border border-line text-sub hover:text-ink hover:bg-muted transition flex items-center justify-center"
                aria-label="Cancel"
                title="Cancel"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                type="submit"
                disabled={savingNote}
                className="w-9 h-9 rounded-full bg-ink text-surface hover:opacity-90 transition flex items-center justify-center"
                aria-label="Save note"
                title="Save note"
              >
                {savingNote ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Middle Note Sheet (toolbar sticks cleanly at top-0 inside this container) */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-4">
          <div className="max-w-3xl mx-auto">
            <NoteEditor
              key={editor.id ?? editor.kind ?? 'new'}
              fullPage
              value={editor.body ?? ''}
              onChange={(html) => setEditor((ed) => (ed ? { ...ed, body: html } : ed))}
              font={editor.answers?.__font ?? 'sans'}
              onFontChange={(f) => setEditor((ed) => (ed ? { ...ed, answers: { ...(ed.answers ?? {}), __font: f } } : ed))}
              size={editor.answers?.__size ?? 'md'}
              onSizeChange={(s) => setEditor((ed) => (ed ? { ...ed, answers: { ...(ed.answers ?? {}), __size: s } } : ed))}
              lined={editor.answers?.__lined !== false}
              onLinedChange={(l) => setEditor((ed) => (ed ? { ...ed, answers: { ...(ed.answers ?? {}), __lined: l } } : ed))}
              insertSignal={insertSignal}
              header={
                <div className="space-y-1">
                  <input
                    className="w-full bg-transparent text-xl sm:text-2xl font-bold tracking-tight text-ink placeholder:text-faint focus:outline-none leading-snug"
                    value={editor.title ?? ''}
                    onChange={(e) => setEditor({ ...editor, title: e.target.value })}
                    placeholder="Note title…"
                  />
                  <input
                    className="w-full bg-transparent text-sm text-sub placeholder:text-faint focus:outline-none"
                    value={editor.answers?.__subtitle ?? ''}
                    onChange={(e) => setEditor({ ...editor, answers: { ...(editor.answers ?? {}), __subtitle: e.target.value } })}
                    placeholder="Subtitle or takeaway…"
                  />
                </div>
              }
              footer={
                mediaList.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full min-w-0">
                    {mediaList.map((m) => (
                      <div key={m.id} className="relative min-w-0 overflow-hidden rounded-xl border border-line/70 bg-canvas/50 p-2 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <span className="text-[11px] font-medium text-sub truncate min-w-0 flex-1">{m.name}</span>
                          <button
                            type="button"
                            onClick={() => removeMedia(m.id)}
                            className="w-5 h-5 rounded-full hover:bg-muted text-sub hover:text-rose-600 flex items-center justify-center shrink-0"
                            aria-label="Remove attachment"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                        {m.kind === 'image' && (
                          <img src={m.dataUrl} alt={m.name} className="w-full max-w-full max-h-56 object-cover rounded-lg" />
                        )}
                        {m.kind === 'video' && (
                          <video src={m.dataUrl} controls className="w-full max-w-full max-h-56 rounded-lg bg-black" />
                        )}
                        {m.kind === 'audio' && (
                          <audio src={m.dataUrl} controls className="w-full max-w-full h-9" />
                        )}
                      </div>
                    ))}
                  </div>
                ) : undefined
              }
            />
          </div>
        </div>

        {/* Hidden file inputs for Image, Video & Audio */}
        <input ref={imageInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => handleFileUpload(e, 'image')} />
        <input ref={videoInputRef} type="file" accept="video/*" className="hidden" onChange={(e) => handleFileUpload(e, 'video')} />
        <input ref={audioInputRef} type="file" accept="audio/*" className="hidden" onChange={(e) => handleFileUpload(e, 'audio')} />

        {/* Pinned Bottom Bar */}
        <div className="shrink-0 border-t border-line/60 bg-surface px-4 sm:px-6 py-2.5">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {kindMeta.prompts.length > 0 && (
                <div ref={promptRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setPromptsOpen((o) => !o)}
                    className="btn-secondary !h-9 !px-3 !text-xs"
                  >
                    <Icon icon="solar:stars-minimalistic-bold-duotone" className="w-4 h-4" /> Prompts
                  </button>
                  {promptsOpen && (
                    <div className="absolute left-0 bottom-11 z-50 w-72 rounded-2xl bg-surface border border-line shadow-float p-1.5 space-y-0.5">
                      {kindMeta.prompts.map((p) => (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => {
                            setInsertSignal({ id: Date.now(), html: `<h3>${p.label}</h3><p><br></p>` });
                            setPromptsOpen(false);
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl text-xs text-ink hover:bg-muted transition"
                        >
                          + {p.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() =>
                  setEditor((ed) =>
                    ed ? { ...ed, answers: { ...(ed.answers ?? {}), __lined: ed.answers?.__lined === false } } : ed,
                  )
                }
                title={editor.answers?.__lined !== false ? 'Switch to plain paper' : 'Switch to lined paper'}
                aria-label="Toggle lined paper"
                className={`w-9 h-9 rounded-full border flex items-center justify-center transition ${
                  editor.answers?.__lined !== false
                    ? 'bg-ink text-surface border-ink'
                    : 'bg-surface text-sub border-line hover:text-ink hover:bg-muted'
                }`}
              >
                <Icon icon="solar:document-text-bold-duotone" className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                title="Add image"
                aria-label="Add image"
                className="w-9 h-9 rounded-full border border-line bg-surface text-sub hover:text-ink hover:bg-muted flex items-center justify-center transition"
              >
                <Icon icon="solar:gallery-bold-duotone" className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                title="Add video"
                aria-label="Add video"
                className="w-9 h-9 rounded-full border border-line bg-surface text-sub hover:text-ink hover:bg-muted flex items-center justify-center transition"
              >
                <Icon icon="solar:videocamera-record-bold-duotone" className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={toggleVoiceRecord}
              title={recording ? 'Stop recording voice note' : 'Record voice note'}
              aria-label={recording ? 'Stop recording voice note' : 'Record voice note'}
              className={`w-10 h-10 rounded-full flex items-center justify-center shadow-card transition ${
                recording
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'bg-rose-700 text-white hover:opacity-90'
              }`}
            >
              {recording ? <Square className="w-4 h-4 fill-current" /> : <Icon icon="solar:microphone-3-bold-duotone" className="w-5 h-5" />}
            </button>
          </div>
        </div>
        <ShareCardModal payload={sharePayload} onClose={() => setSharePayload(null)} />
      </form>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notes"
        subtitle="Daily, weekly, monthly and quarterly notes, private entries, and task reflections"
        actions={
          tab === 'task_reflections' ? (
            <button type="button" onClick={() => ui.openReflection(null)} className="btn-primary hidden md:inline-flex">
              <MessageSquarePlus className="w-4 h-4" /> New reflection
            </button>
          ) : (
            <button type="button" onClick={() => openNew(tab)} className="btn-primary hidden md:inline-flex">
              <Plus className="w-4 h-4" /> New note
            </button>
          )
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          ...JOURNAL_KINDS.map((k) => ({
            value: k.value,
            label: k.label,
            count: data.journal_entries.filter((e) => e.kind === k.value).length,
          })),
          { value: 'task_reflections', label: 'Task reflections', count: data.reflections.length },
        ]}
      />

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-sub absolute left-3 top-1/2 -translate-y-1/2" />
        <input className="field pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search notes and reflections…" />
      </div>

      {/* Task Reflections History */}
      {tab === 'task_reflections' ? (
        taskReflections.length === 0 ? (
          <EmptyState
            variant="journal"
            title="No task reflections yet"
            hint="When you complete a task, you can record a reflection right away — it will appear here and on the task."
          />
        ) : (
          <div className="space-y-3">
            {taskReflections.map((r) => {
              const meta = reflectionKind(r.kind);
              const linkedKey = r.task_id ? `t:${r.task_id}` : r.recurring_id ? `r:${r.recurring_id}:${r.entry_date}` : null;
              const plainNote = (r.note ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
              const answerSummary = meta.prompts
                .map((p) => (r.answers?.[p.key] ? `${p.label}: ${String(r.answers[p.key])}` : ''))
                .filter(Boolean)
                .join(' · ');
              const preview = plainNote || answerSummary;
              return (
                <div
                  key={r.id}
                  onClick={() => ui.openReflection(linkedKey, { reflectionId: r.id })}
                  className="card p-4 sm:p-5 hover:border-ink/25 transition cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-medium text-sub truncate">
                      {fmtDate(r.entry_date, 'EEE, d MMM yyyy')} · {meta.label}
                    </p>
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      {linkedKey && (
                        <button type="button" onClick={() => ui.openItem(linkedKey)} className="btn-ghost !h-7 !px-2 text-[11px]">
                          View task
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          ui.askConfirm({
                            title: 'Delete reflection?',
                            message: `Are you sure you want to delete "${r.title || 'this reflection'}"?`,
                            onConfirm: async () => {
                              await db.remove('reflections', r.id);
                              toast('Reflection deleted');
                            },
                          })
                        }
                        className="text-faint hover:text-rose-600 p-1 rounded-full"
                        aria-label="Delete reflection"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <h3 className={`text-sm sm:text-[15px] font-semibold text-ink leading-snug ${noteStyleClasses(r.answers)}`}>
                    {r.title}
                  </h3>
                  {r.answers?.__subtitle && (
                    <p className="text-xs font-medium text-sub">{String(r.answers.__subtitle)}</p>
                  )}
                  {preview && (
                    <p className="text-xs text-sub leading-relaxed line-clamp-3">{preview}</p>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : entries.length === 0 ? (
        <EmptyState
          variant="journal"
          title={`No ${journalKind(tab).label.toLowerCase()} notes yet`}
          hint="Write freely with rich formatting, highlights, fonts, and optional guided prompts."
          action={<button type="button" onClick={() => openNew(tab)} className="btn-primary">Write a note</button>}
        />
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => {
            const meta = journalKind(entry.kind);
            const plainPreview = (entry.body ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            const media: NoteMedia[] = Array.isArray(entry.answers?.__media) ? entry.answers.__media : [];
            return (
              <div
                key={entry.id}
                onClick={() => setEditor(entry)}
                className="card p-4 sm:p-5 hover:border-ink/25 transition cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-sub">
                    {fmtDate(entry.period_date, 'EEE, d MMM yyyy')} · {meta.label}
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      ui.askConfirm({
                        title: 'Delete note?',
                        message: `Are you sure you want to delete "${entry.title || meta.label}"?`,
                        onConfirm: async () => {
                          await db.remove('journal_entries', entry.id);
                          toast('Note deleted');
                        },
                      });
                    }}
                    className="text-faint hover:text-rose-600 p-1 rounded-full"
                    aria-label="Delete note"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <h3 className={`text-sm sm:text-[15px] font-semibold text-ink leading-snug ${noteStyleClasses(entry.answers)}`}>
                  {entry.title || meta.label}
                </h3>
                {entry.answers?.__subtitle && (
                  <p className="text-xs font-medium text-sub">{entry.answers.__subtitle}</p>
                )}
                {plainPreview && (
                  <p className="text-xs text-sub leading-relaxed line-clamp-3">{plainPreview}</p>
                )}
                {media.length > 0 && (
                  <div className="flex items-center gap-2 pt-1 flex-wrap" onClick={(e) => e.stopPropagation()}>
                    {media.slice(0, 3).map((m) =>
                      m.kind === 'image' ? (
                        <img key={m.id} src={m.dataUrl} alt={m.name} className="w-12 h-12 rounded-xl object-cover border border-line" />
                      ) : m.kind === 'audio' ? (
                        <span key={m.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-muted text-xs text-ink">
                          <Icon icon="solar:microphone-3-bold-duotone" className="w-3.5 h-3.5 text-rose-600" />
                          <span>Voice note</span>
                        </span>
                      ) : (
                        <span key={m.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-muted text-xs text-ink">
                          <Icon icon="solar:videocamera-record-bold-duotone" className="w-3.5 h-3.5" />
                          <span>Video</span>
                        </span>
                      ),
                    )}
                    {media.length > 3 && <span className="text-[11px] text-sub">+{media.length - 3} more</span>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
