import React, { useEffect, useState } from 'react';
import { Copy, Download, FileText, Share2 } from 'lucide-react';
import { Modal } from './ui';
import { shareContent } from '@/lib/share';
import {
  exportShareCardImage,
  exportShareCardPdf,
  renderShareCardCanvas,
  type ShareCardPayload,
} from '@/lib/shareCard';

export function ShareCardModal({
  payload,
  onClose,
}: {
  payload: ShareCardPayload | null;
  onClose: () => void;
}) {
  const [previewUrl, setPreviewUrl] = useState<string>('');

  useEffect(() => {
    if (!payload) {
      setPreviewUrl('');
      return;
    }
    const canvas = renderShareCardCanvas(payload);
    setPreviewUrl(canvas.toDataURL('image/png'));
  }, [payload]);

  return (
    <Modal open={!!payload} onClose={onClose} title="Share card" subtitle="Export as PNG, JPG, PDF, or copy text">
      {payload && (
        <div className="space-y-4">
          {previewUrl && (
            <div className="rounded-2xl overflow-hidden border border-line bg-[#09090b] max-w-[300px] mx-auto shadow-card">
              <img src={previewUrl} alt={payload.title} className="w-full h-auto block" />
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => exportShareCardImage(payload, 'png')}
              className="btn-primary text-xs justify-center"
            >
              <Download className="w-3.5 h-3.5" /> PNG
            </button>
            <button
              type="button"
              onClick={() => exportShareCardImage(payload, 'jpeg')}
              className="btn-secondary text-xs justify-center"
            >
              <Download className="w-3.5 h-3.5" /> JPG
            </button>
            <button
              type="button"
              onClick={() => exportShareCardPdf(payload)}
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
