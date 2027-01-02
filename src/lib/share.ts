import { toast } from './store';

/**
 * Shares text via the native Web Share sheet (mobile/supported browsers)
 * and falls back to copying to the clipboard.
 */
export async function shareContent(title: string, text: string) {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return;
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(`${title}\n\n${text}`.trim());
    toast('Copied to clipboard to share', { tone: 'success' });
  } catch {
    toast('Unable to copy share text', { tone: 'error' });
  }
}

export function stripHtml(html: string): string {
  if (!html) return '';
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return (doc.body.textContent ?? '').trim();
  }
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}
