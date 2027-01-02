import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@iconify/react';
import { Bold, Highlighter, Italic, List, ListOrdered, Quote, Underline } from 'lucide-react';

const FONTS = [
  { value: 'sans', label: 'Sans' },
  { value: 'serif', label: 'Serif' },
  { value: 'mono', label: 'Mono' },
  { value: 'hand', label: 'Hand' },
];

const SIZE_ORDER = ['sm', 'md', 'lg'] as const;

const TEXT_COLORS = [
  { label: 'Default', color: 'inherit' },
  { label: 'Slate', color: '#475569' },
  { label: 'Rose', color: '#e11d48' },
  { label: 'Amber', color: '#d97706' },
  { label: 'Emerald', color: '#059669' },
  { label: 'Blue', color: '#2563eb' },
];

const HIGHLIGHTS = [
  { label: 'Yellow', color: '#fef08a' },
  { label: 'Mint', color: '#bbf7d0' },
  { label: 'Pink', color: '#fbcfe8' },
  { label: 'Blue', color: '#bfdbfe' },
  { label: 'Clear', color: 'transparent' },
];

const FONT_CLASS: Record<string, string> = {
  sans: 'font-sans',
  serif: 'font-serif',
  mono: 'font-mono',
  hand: '[font-family:"Segoe_Print","Bradley_Hand","Comic_Sans_MS",cursive]',
};
const SIZE_CLASS: Record<string, string> = {
  sm: 'text-xs leading-relaxed',
  md: 'text-sm leading-relaxed',
  lg: 'text-base leading-relaxed',
};

/** Minimal allow-list sanitizer for stored note HTML. */
export function sanitizeNoteHtml(html: string): string {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const ALLOWED = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'MARK', 'H1', 'H2', 'H3', 'P', 'DIV', 'BR', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'SPAN']);
  function clean(node: Node) {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as HTMLElement;
        if (!ALLOWED.has(el.tagName)) {
          el.replaceWith(...el.childNodes);
        } else {
          const bg = el.style.backgroundColor;
          const fg = el.style.color;
          for (const attr of [...el.attributes]) el.removeAttribute(attr.name);
          if (bg) el.style.backgroundColor = bg;
          if (fg) el.style.color = fg;
          clean(el);
        }
      }
    }
  }
  clean(doc.body);
  return doc.body.innerHTML;
}

export function NoteEditor({
  value,
  onChange,
  font,
  onFontChange,
  size,
  onSizeChange,
  lined,
  onLinedChange,
  header,
  footer,
  insertSignal,
  fullPage,
}: {
  value: string;
  onChange: (html: string) => void;
  font: string;
  onFontChange: (f: string) => void;
  size: string;
  onSizeChange: (s: string) => void;
  lined?: boolean;
  onLinedChange?: (v: boolean) => void;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  insertSignal?: { id: number; html: string } | null;
  fullPage?: boolean;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const fontBtnRef = useRef<HTMLButtonElement>(null);
  const fontPopRef = useRef<HTMLDivElement>(null);
  const colorBtnRef = useRef<HTMLButtonElement>(null);
  const colorPopRef = useRef<HTMLDivElement>(null);
  const [fontOpen, setFontOpen] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const [fontPos, setFontPos] = useState({ top: 0, left: 0 });
  const [colorPos, setColorPos] = useState({ top: 0, left: 0 });
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  function syncToolbarArrows() {
    const el = toolbarRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }

  useEffect(() => {
    syncToolbarArrows();
    window.addEventListener('resize', syncToolbarArrows);
    return () => window.removeEventListener('resize', syncToolbarArrows);
  }, []);

  function nudgeToolbar(dir: -1 | 1) {
    toolbarRef.current?.scrollBy({ left: dir * 140, behavior: 'smooth' });
  }

  useEffect(() => {
    if (!fontOpen) return;
    const rect = fontBtnRef.current?.getBoundingClientRect();
    if (rect) {
      setFontPos({
        top: rect.bottom + 6,
        left: Math.max(12, Math.min(rect.left, window.innerWidth - 130)),
      });
    }
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!fontBtnRef.current?.contains(t) && !fontPopRef.current?.contains(t)) setFontOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [fontOpen]);

  useEffect(() => {
    if (!colorOpen) return;
    const rect = colorBtnRef.current?.getBoundingClientRect();
    if (rect) {
      setColorPos({
        top: rect.bottom + 6,
        left: Math.max(12, Math.min(rect.left, window.innerWidth - 180)),
      });
    }
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!colorBtnRef.current?.contains(t) && !colorPopRef.current?.contains(t)) setColorOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [colorOpen]);

  const sizeIdx = Math.max(0, SIZE_ORDER.indexOf(size as (typeof SIZE_ORDER)[number]));
  function stepSize(delta: -1 | 1) {
    const next = SIZE_ORDER[Math.max(0, Math.min(SIZE_ORDER.length - 1, sizeIdx + delta))];
    onSizeChange(next);
  }

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (document.activeElement === el) return;
    const clean = sanitizeNoteHtml(value);
    if (el.innerHTML !== clean) el.innerHTML = clean;
  }, [value]);

  useEffect(() => {
    if (!insertSignal || !editorRef.current) return;
    editorRef.current.focus();
    document.execCommand('insertHTML', false, insertSignal.html);
    onChange(editorRef.current.innerHTML);
  }, [insertSignal?.id]);

  function exec(cmd: string, arg?: string) {
    editorRef.current?.focus();
    document.execCommand(cmd, false, arg);
    if (editorRef.current) onChange(editorRef.current.innerHTML);
  }

  return (
    <div className="w-full min-w-0 max-w-full rounded-2xl border border-line/70 bg-surface">
      {/* Clean editorial header at the top of the Note Sheet */}
      {header && <div className="px-4 sm:px-5 pt-4 pb-3 rounded-t-2xl bg-surface min-w-0">{header}</div>}

      {/* Single-row scrollable Formatting Toolbar (sticks cleanly at top-0 inside the note page) */}
      <div className={`relative w-full min-w-0 flex items-center border-y border-line/60 bg-surface ${fullPage ? 'sticky top-0 z-20' : ''}`}>
        {canLeft && (
          <button
            type="button"
            onClick={() => nudgeToolbar(-1)}
            aria-label="Scroll formatting left"
            className="w-7 h-7 ml-1 rounded-full bg-surface border border-line/70 text-ink shadow-sm flex items-center justify-center shrink-0 hover:bg-muted transition"
          >
            <Icon icon="solar:alt-arrow-left-linear" className="w-3.5 h-3.5" />
          </button>
        )}
        <div
          ref={toolbarRef}
          onScroll={syncToolbarArrows}
          className="min-w-0 flex-1 flex items-center gap-1 px-3 py-2 overflow-x-auto no-scrollbar whitespace-nowrap"
        >
        {/* Font family (Aa) */}
        <button
          ref={fontBtnRef}
          type="button"
          onClick={() => setFontOpen((o) => !o)}
          title={`Font: ${FONTS.find((f) => f.value === font)?.label ?? 'Sans'}`}
          className={`px-2 h-7 rounded-lg text-xs font-semibold text-ink hover:bg-muted transition shrink-0 ${FONT_CLASS[font] ?? 'font-sans'}`}
        >
          Aa
        </button>
        {fontOpen &&
          createPortal(
            <div
              ref={fontPopRef}
              style={{ top: fontPos.top, left: fontPos.left }}
              className="fixed z-[80] w-28 rounded-xl bg-surface border border-line shadow-float p-1 space-y-0.5"
            >
              {FONTS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => {
                    onFontChange(f.value);
                    setFontOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition flex items-center justify-between ${
                    font === f.value ? 'bg-ink text-surface font-medium' : 'text-ink hover:bg-muted'
                  } ${FONT_CLASS[f.value] ?? 'font-sans'}`}
                >
                  <span>{f.label}</span>
                  <span className="text-[11px] opacity-75">Aa</span>
                </button>
              ))}
            </div>,
            document.body,
          )}

        {/* Font size (A- / A+) */}
        <button
          type="button"
          onClick={() => stepSize(-1)}
          disabled={sizeIdx === 0}
          title="Smaller text"
          className="px-1.5 h-7 rounded-lg text-[11px] font-semibold text-sub hover:bg-muted hover:text-ink disabled:opacity-35 transition shrink-0"
        >
          A-
        </button>
        <button
          type="button"
          onClick={() => stepSize(1)}
          disabled={sizeIdx === SIZE_ORDER.length - 1}
          title="Larger text"
          className="px-1.5 h-7 rounded-lg text-xs font-semibold text-sub hover:bg-muted hover:text-ink disabled:opacity-35 transition shrink-0"
        >
          A+
        </button>

        <span className="w-px h-4 bg-line mx-0.5 shrink-0" />

        <button type="button" onClick={() => exec('formatBlock', '<h3>')} className="px-2 h-7 rounded-lg text-xs font-semibold text-sub hover:bg-muted hover:text-ink transition shrink-0" title="Heading">
          H
        </button>
        <button type="button" onClick={() => exec('bold')} className="w-7 h-7 rounded-lg flex items-center justify-center text-sub hover:bg-muted hover:text-ink transition shrink-0" title="Bold">
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => exec('italic')} className="w-7 h-7 rounded-lg flex items-center justify-center text-sub hover:bg-muted hover:text-ink transition shrink-0" title="Italic">
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => exec('underline')} className="w-7 h-7 rounded-lg flex items-center justify-center text-sub hover:bg-muted hover:text-ink transition shrink-0" title="Underline">
          <Underline className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-4 bg-line mx-0.5 shrink-0" />

        <button type="button" onClick={() => exec('insertUnorderedList')} className="w-7 h-7 rounded-lg flex items-center justify-center text-sub hover:bg-muted hover:text-ink transition shrink-0" title="Bullet list">
          <List className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => exec('insertOrderedList')} className="w-7 h-7 rounded-lg flex items-center justify-center text-sub hover:bg-muted hover:text-ink transition shrink-0" title="Numbered list">
          <ListOrdered className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => exec('formatBlock', '<blockquote>')} className="w-7 h-7 rounded-lg flex items-center justify-center text-sub hover:bg-muted hover:text-ink transition shrink-0" title="Quote">
          <Quote className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-4 bg-line mx-0.5 shrink-0" />

        <span className="w-px h-4 bg-line mx-0.5 shrink-0" />

        {/* Font Color */}
        <button
          ref={colorBtnRef}
          type="button"
          onClick={() => setColorOpen((o) => !o)}
          title="Text color"
          className="px-2 h-7 rounded-lg flex flex-col items-center justify-center text-ink hover:bg-muted transition shrink-0"
        >
          <span className="text-xs font-semibold leading-none">A</span>
          <span className="w-3.5 h-0.5 rounded-full bg-gradient-to-r from-rose-500 via-amber-500 to-blue-500 mt-0.5" />
        </button>
        {colorOpen &&
          createPortal(
            <div
              ref={colorPopRef}
              style={{ top: colorPos.top, left: colorPos.left }}
              className="fixed z-[80] flex items-center gap-1.5 rounded-xl bg-surface border border-line shadow-float p-2"
            >
              {TEXT_COLORS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  title={`Text color: ${c.label}`}
                  onClick={() => {
                    if (c.color === 'inherit') exec('removeFormat');
                    else exec('foreColor', c.color);
                    setColorOpen(false);
                  }}
                  className="w-5 h-5 rounded-full border border-line hover:scale-110 transition flex items-center justify-center text-[10px] font-bold"
                  style={{
                    backgroundColor: c.color === 'inherit' ? 'rgb(var(--surface))' : c.color,
                    color: c.color === 'inherit' ? 'rgb(var(--ink))' : '#fff',
                  }}
                >
                  {c.color === 'inherit' ? 'A' : ''}
                </button>
              ))}
            </div>,
            document.body,
          )}

        <div className="inline-flex items-center gap-1 pl-0.5 shrink-0" title="Highlight">
          <Highlighter className="w-3.5 h-3.5 text-sub mr-0.5" />
          {HIGHLIGHTS.map((h) => (
            <button
              key={h.label}
              type="button"
              onClick={() => exec('hiliteColor', h.color)}
              title={`Highlight: ${h.label}`}
              className="w-4 h-4 rounded-full border border-line hover:scale-110 transition"
              style={{ backgroundColor: h.color === 'transparent' ? 'rgb(var(--surface))' : h.color }}
            />
          ))}
        </div>
        </div>
        {canRight && (
          <button
            type="button"
            onClick={() => nudgeToolbar(1)}
            aria-label="Scroll formatting right"
            className="w-7 h-7 mr-1 rounded-full bg-surface border border-line/70 text-ink shadow-sm flex items-center justify-center shrink-0 hover:bg-muted transition"
          >
            <Icon icon="solar:alt-arrow-right-linear" className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Editable Canvas (supports ruled notebook paper with subtle margin line) */}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={() => editorRef.current && onChange(editorRef.current.innerHTML)}
        data-placeholder="Start writing your note…"
        style={
          lined
            ? {
                backgroundImage:
                  'linear-gradient(to right, transparent 42px, rgba(217, 119, 6, 0.22) 42px, rgba(217, 119, 6, 0.22) 43px, transparent 43px), repeating-linear-gradient(to bottom, transparent, transparent 31px, rgb(var(--line) / 0.55) 31px, rgb(var(--line) / 0.55) 32px)',
                backgroundPosition: '0 8px',
                lineHeight: '32px',
              }
            : undefined
        }
        className={`${fullPage ? 'min-h-[45vh]' : 'min-h-[320px] sm:min-h-[380px] max-h-[55vh] overflow-y-auto'} py-2 ${lined ? 'pl-12 sm:pl-14 pr-4' : 'p-4 sm:p-5'} ${footer ? '' : 'rounded-b-2xl'} text-ink break-words [overflow-wrap:anywhere] focus:outline-none [&_h3]:text-base [&_h3]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-ink/40 [&_blockquote]:pl-3 [&_blockquote]:text-sub [&_blockquote]:italic empty:before:content-[attr(data-placeholder)] empty:before:text-faint ${FONT_CLASS[font] ?? 'font-sans'} ${SIZE_CLASS[size] ?? 'text-sm leading-relaxed'}`}
      />

      {/* Attachments inside the note page */}
      {footer && (
        <div className={`px-4 sm:px-5 pb-4 pt-1 rounded-b-2xl bg-surface min-w-0 overflow-hidden ${lined ? 'sm:pl-14' : ''}`}>
          {footer}
        </div>
      )}
    </div>
  );
}

export function noteStyleClasses(answers?: Record<string, any>) {
  const font = answers?.__font ?? 'sans';
  const size = answers?.__size ?? 'md';
  return `${FONT_CLASS[font] ?? 'font-sans'} ${SIZE_CLASS[size] ?? 'text-sm leading-relaxed'}`;
}
