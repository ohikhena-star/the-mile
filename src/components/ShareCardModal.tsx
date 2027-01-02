import React, { useEffect, useState } from 'react';
import { Copy, Download, FileText, Share2 } from 'lucide-react';
import { Modal } from './ui';
import { shareContent } from '@/lib/share';
import {
  exportShareCardImage,
  exportShareCardPdf,
  renderShareCardCanvas,
  type ShareCardPayload,
  type ShareCardTheme,
} from '@/lib/shareCard';

const THEMES: { id: ShareCardTheme; label: string }[] = [
  { id: 'white', label: 'White' },
  { id: 'black', label: 'Black' },
];

export function ShareCardModal({
  payload,
  onClose,
}: {
  payload: ShareCardPayload | null;
  onClose: () => void;
}) {
  const [theme, setTheme] = useState<ShareCardTheme>('white');
  const [previewUrl, setPreviewUrl] = useState<string>('');

  useEffect(() => {
    if (!payload) {
      setPreviewUrl('');
      return;
    }
    let cancelled = false;
    const render = () => {
      if (cancelled) return;
      const canvas = renderShareCardCanvas(payload, theme);
      setPreviewUrl(canvas.toDataURL('image/png'));
    };
    render();
    document.fonts?.ready.then(render);
    return () => {
      cancelled = true;
    };
  }, [payload, theme]);

  return (
    <Modal open={!!payload} onClose={onClose} title="Share card" subtitle="Choose White or Black and export as PNG, JPG, or PDF">
      {payload && (
        <div className="space-y-4">
          <div className="flex items-center justify-center gap-1.5">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTheme(t.id)}
                className={`px-4 py-1.5 rounded-full text-xs font-medium transition ${
                  theme === t.id ? 'bg-ink text-surface' : 'bg-muted text-sub hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {previewUrl && (
            <div className="rounded-2xl overflow-hidden border border-line max-w-[300px] mx-auto shadow-card">
              <img src={previewUrl} alt={payload.title} className="w-full h-auto block" />
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => exportShareCardImage(payload, 'png', theme)}
              className="btn-primary text-xs justify-center"
            >
              <Download className="w-3.5 h-3.5" /> PNG
            </button>
            <button
              type="button"
              onClick={() => exportShareCardImage(payload, 'jpeg', theme)}
              className="btn-secondary text-xs justify-center"
            >
              <Download className="w-3.5 h-3.5" /> JPG
            </button>
            <button
              type="button"
              onClick={() => exportShareCardPdf(payload, theme)}
              className="btn-secondary text-xs justify-center"
            >
              <FileText className="w-3.5 h-3.5" /> PDF
            </button>
            <button
              type="button"
              onClick={() => shareContent(payload.title, payload.textFallback)}
              className="btn-secondary text-xs justify-center"
            >
              <Share2 className="w-3.5 h-3.5" /> Text
            </button>
          </div>

          <button
            type="button"
            onClick={() => shareContent(payload.title, payload.textFallback)}
            className="w-full btn-ghost text-xs justify-center"
          >
            <Copy className="w-3.5 h-3.5" /> Copy summary text
          </button>
        </div>
      )}
    </Modal>
  );
}
