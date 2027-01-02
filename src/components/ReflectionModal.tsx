import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { Loader2, Trash2 } from 'lucide-react';
import { Modal } from './ui';
import { NoteEditor, sanitizeNoteHtml } from './NoteEditor';
import { Select } from './Select';
import { appStore, db, toast, useData } from '@/lib/store';
import { ui, useUi } from '@/lib/ui';
import { findItem } from '@/lib/items';
import { saveReflection, setStatus } from '@/lib/actions';
import { kindForCategory, promptsForTask, REFLECTION_KINDS, reflectionKind } from '@/lib/prompts';
import { today } from '@/lib/dates';

export function ReflectionModal() {
  const req = useUi((s) => s.reflection);
  const data = useData();
  const item = req?.itemKey ? findItem(data, req.itemKey) : null;
  const existing = req?.reflectionId ? data.reflections.find((r) => r.id === req.reflectionId) : null;

  const initialKind = existing?.kind ?? (item ? kindForCategory(item.category, item.reflectionKind, item.title) : 'general');
  const [kind, setKind] = useState(initialKind);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [body, setBody] = useState('');
  const [font, setFont] = useState('sans');
  const [size, setSize] = useState('md');
  const [lined, setLined] = useState(true);
  const [promptsOpen, setPromptsOpen] = useState(false);
  const [insertSignal, setInsertSignal] = useState<{ id: number; html: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const promptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!promptsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!promptRef.current?.contains(e.target as Node)) setPromptsOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [promptsOpen]);

  useEffect(() => {
    if (!req) {
      setTitle('');
      setSubtitle('');
      setBody('');
      setPromptsOpen(false);
      return;
    }
    const k = existing?.kind ?? (item ? kindForCategory(item.category, item.reflectionKind, item.title) : 'general');
    setKind(k);
    setTitle(existing?.title ?? item?.title ?? '');
    setSubtitle(String(existing?.answers?.__subtitle ?? ''));
    setFont(String(existing?.answers?.__font ?? 'sans'));
    setSize(String(existing?.answers?.__size ?? 'md'));
    setLined(existing?.answers?.__lined !== false);

    // If editing a legacy prompt-form reflection without HTML note, convert its answers into clean note HTML
    let initialBody = existing?.note ?? '';
    if (!initialBody && existing?.answers) {
      const meta = reflectionKind(k);
      const blocks = meta.prompts
        .map((p) => (existing.answers?.[p.key] ? `<h3>${p.label}</h3><p>${String(existing.answers[p.key])}</p>` : ''))
        .filter(Boolean);
      if (blocks.length) initialBody = blocks.join('');
    }
    setBody(initialBody);
    setPromptsOpen(false);
  }, [req?.itemKey, req?.reflectionId, !!req]);

  if (!req) return null;
  const prompts = promptsForTask(kind, item?.title);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const plainBody = body.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
      const hasContent = Boolean(plainBody || subtitle.trim());

      if (req?.completing && item && item.status !== 'completed') {
        await setStatus(item, 'completed');
      }
      if (req?.completing && !hasContent) {
        ui.closeReflection();
        return;
      }
      const freshItem = item ? findItem(appStore.get().data, item.key) ?? item : null;
      await saveReflection(freshItem, {
        kind,
        answers: {
          __font: font,
          __size: size,
          __lined: lined,
          ...(subtitle.trim() ? { __subtitle: subtitle.trim() } : {}),
        },
        note: body ? sanitizeNoteHtml(body) : undefined,
        title: title.trim() || item?.title || 'Task reflection',
        entryDate: existing?.entry_date ?? item?.date ?? today(),
        existingId: existing?.id,
      });
      ui.closeReflection();
    } finally {
      setBusy(false);
    }
  }

  async function completeWithoutReflection() {
    if (!item) return ui.closeReflection();
    setBusy(true);
    try {
      await setStatus(item, 'completed');
      ui.closeReflection();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={!!req}
      onClose={() => ui.closeReflection()}
      title={req.completing ? 'Task completed — reflect' : existing ? 'Edit reflection' : 'Task reflection'}
      subtitle={item ? `${item.title} · ${item.date}` : 'Write freely or insert guided prompts'}
      wide
    >
      <form onSubmit={save} className="space-y-4">
        <NoteEditor
          key={`${req.itemKey ?? 'new'}-${req.reflectionId ?? 'new'}`}
          value={body}
          onChange={setBody}
          font={font}
          onFontChange={setFont}
          size={size}
          onSizeChange={setSize}
          lined={lined}
          onLinedChange={setLined}
          insertSignal={insertSignal}
          header={
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <input
                    className="w-full bg-transparent text-lg sm:text-xl font-bold tracking-tight text-ink placeholder:text-faint focus:outline-none leading-snug"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Reflection title…"
                  />
                  <input
                    className="w-full bg-transparent text-xs sm:text-sm text-sub placeholder:text-faint focus:outline-none"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Key takeaway or summary…"
                  />
                </div>
                <div className="shrink-0">
                  <Select
                    compact
                    value={kind}
                    onChange={setKind}
                    options={REFLECTION_KINDS.map((k) => ({ value: k.value, label: k.label }))}
                    ariaLabel="Reflection template"
                  />
                </div>
              </div>
            </div>
          }
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line/60">
          <div className="flex items-center gap-1.5">
            <div ref={promptRef} className="relative">
              <button
                type="button"
                onClick={() => setPromptsOpen((o) => !o)}
                className="btn-secondary !h-9 !px-3 !text-xs"
              >
                <Icon icon="solar:stars-minimalistic-bold-duotone" className="w-4 h-4" /> Prompts
              </button>
              {promptsOpen && (
                <div className="absolute left-0 bottom-11 z-40 w-[min(18rem,calc(100vw-3rem))] rounded-2xl bg-surface border border-line shadow-float p-1.5 space-y-0.5 max-h-64 overflow-y-auto">
                  {prompts.map((p) => (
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
            <button
              type="button"
              onClick={() => setLined((l) => !l)}
              title={lined ? 'Switch to plain paper' : 'Switch to lined paper'}
              aria-label="Toggle lined paper"
              className={`w-9 h-9 rounded-full border flex items-center justify-center transition ${
                lined
                  ? 'bg-ink text-surface border-ink'
                  : 'bg-surface text-sub border-line hover:text-ink hover:bg-muted'
              }`}
            >
              <Icon icon="solar:document-text-bold-duotone" className="w-4 h-4" />
            </button>
            {req.completing && (
              <button type="button" onClick={completeWithoutReflection} disabled={busy} className="btn-ghost text-xs">
                Skip
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {existing && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  ui.askConfirm({
                    title: 'Delete reflection?',
                    message: `Are you sure you want to delete "${existing.title || 'this reflection'}"?`,
                    onConfirm: async () => {
                      await db.remove('reflections', existing.id);
                      toast('Reflection deleted');
                      ui.closeReflection();
                    },
                  })
                }
                className="btn-ghost text-xs text-rose-600"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            )}
            <button type="button" onClick={() => ui.closeReflection()} className="btn-secondary" disabled={busy}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {busy ? 'Saving…' : req.completing ? 'Complete & save' : 'Save reflection'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
