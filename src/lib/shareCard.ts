import { toast } from './store';

export interface ShareCardPayload {
  kind: 'streak' | 'win' | 'task' | 'note';
  badge: string;
  title: string;
  subtitle?: string;
  stats?: { label: string; value: string }[];
  bullets?: string[];
  textFallback: string;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth) {
      cur = test;
    } else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length === maxLines) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines && words.length > 0) {
    const last = lines[maxLines - 1];
    if (ctx.measureText(last).width > maxWidth - 20) {
      lines[maxLines - 1] = `${last.slice(0, Math.max(1, last.length - 3))}…`;
    }
  }
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderShareCardCanvas(payload: ShareCardPayload): HTMLCanvasElement {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Background
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, W, H);

  // Subtle radial glow
  const glow = ctx.createRadialGradient(W / 2, 340, 40, W / 2, 340, 620);
  glow.addColorStop(0, 'rgba(255,255,255,0.08)');
  glow.addColorStop(1, 'rgba(9,9,11,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Outer card frame
  roundRect(ctx, 56, 56, W - 112, H - 112, 48);
  ctx.fillStyle = '#111114';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#27272a';
  ctx.stroke();

  // Top brand mark ("M" + dot)
  roundRect(ctx, 112, 116, 68, 68, 18);
  ctx.fillStyle = '#fafafa';
  ctx.fill();

  ctx.save();
  ctx.translate(112, 116);
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(13, 47);
  ctx.bezierCurveTo(19, 24, 27, 24, 32, 40);
  ctx.bezierCurveTo(36, 51, 41, 22, 49, 22);
  ctx.bezierCurveTo(54, 22, 56, 33, 57, 45);
  ctx.stroke();
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(49, 13.5, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#fafafa';
  ctx.font = '600 32px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('the mile', 200, 161);

  // Badge pill top-right
  ctx.font = '600 22px Inter, system-ui, -apple-system, sans-serif';
  const badgeText = payload.badge.toUpperCase();
  const badgeW = ctx.measureText(badgeText).width + 44;
  roundRect(ctx, W - 112 - badgeW, 126, badgeW, 48, 24);
  ctx.fillStyle = payload.kind === 'streak' || payload.kind === 'win' ? 'rgba(245, 158, 11, 0.16)' : '#1f1f24';
  ctx.fill();
  ctx.fillStyle = payload.kind === 'streak' || payload.kind === 'win' ? '#fbbf24' : '#d4d4d8';
  ctx.fillText(badgeText, W - 112 - badgeW + 22, 158);

  // Main Title
  let cursorY = 300;
  ctx.fillStyle = '#fafafa';
  ctx.font = '700 62px Inter, system-ui, -apple-system, sans-serif';
  const titleLines = wrapLines(ctx, payload.title, W - 224, 3);
  for (const line of titleLines) {
    ctx.fillText(line, 112, cursorY);
    cursorY += 78;
  }

  // Subtitle
  if (payload.subtitle) {
    cursorY += 8;
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '400 32px Inter, system-ui, -apple-system, sans-serif';
    const subLines = wrapLines(ctx, payload.subtitle, W - 224, 3);
    for (const line of subLines) {
      ctx.fillText(line, 112, cursorY);
      cursorY += 46;
    }
  }

  // Stats grid
  const stats = payload.stats?.slice(0, 3) ?? [];
  if (stats.length > 0) {
    cursorY += 44;
    const gap = 24;
    const totalW = W - 224;
    const boxW = (totalW - gap * (stats.length - 1)) / stats.length;
    stats.forEach((st, idx) => {
      const bx = 112 + idx * (boxW + gap);
      roundRect(ctx, bx, cursorY, boxW, 150, 28);
      ctx.fillStyle = '#18181b';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#27272a';
      ctx.stroke();

      ctx.fillStyle = '#a1a1aa';
      ctx.font = '500 24px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText(st.label, bx + 28, cursorY + 52);

      ctx.fillStyle = '#fafafa';
      ctx.font = '700 44px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText(st.value, bx + 28, cursorY + 112);
    });
    cursorY += 180;
  }

  // Bullet items (subtasks / highlights)
  const bullets = payload.bullets?.slice(0, 5) ?? [];
  if (bullets.length > 0) {
    cursorY += 28;
    for (const b of bullets) {
      roundRect(ctx, 112, cursorY, W - 224, 68, 20);
      ctx.fillStyle = '#18181b';
      ctx.fill();
      ctx.fillStyle = '#e4e4e7';
      ctx.font = '500 26px Inter, system-ui, -apple-system, sans-serif';
      const line = wrapLines(ctx, `•  ${b}`, W - 280, 1)[0] ?? '';
      ctx.fillText(line, 140, cursorY + 43);
      cursorY += 84;
    }
  }

  // Footer
  ctx.strokeStyle = '#27272a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(112, H - 156);
  ctx.lineTo(W - 112, H - 156);
  ctx.stroke();

  ctx.fillStyle = '#71717a';
  ctx.font = '500 24px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('2027 Personal OS', 112, H - 104);

  ctx.fillStyle = '#a1a1aa';
  const urlText = 'the-mile-bice.vercel.app';
  const urlW = ctx.measureText(urlText).width;
  ctx.fillText(urlText, W - 112 - urlW, H - 104);

  return canvas;
}

export async function exportShareCardImage(payload: ShareCardPayload, format: 'png' | 'jpeg') {
  const canvas = renderShareCardCanvas(payload);
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const ext = format === 'png' ? 'png' : 'jpg';
  const filename = `the-mile-${payload.kind}-${Date.now().toString(36)}.${ext}`;

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.95));
  if (!blob) {
    toast('Could not generate image', { tone: 'error' });
    return;
  }

  const file = new File([blob], filename, { type: mime });
  if (typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: payload.title });
      return;
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  toast(`Downloaded ${ext.toUpperCase()} card`, { tone: 'success' });
}

export function exportShareCardPdf(payload: ShareCardPayload) {
  const canvas = renderShareCardCanvas(payload);
  const dataUrl = canvas.toDataURL('image/png');
  const win = window.open('', '_blank', 'width=720,height=900');
  if (!win) {
    toast('Allow pop-ups to save as PDF', { tone: 'error' });
    return;
  }
  win.document.write(`<!doctype html>
<html>
<head>
  <title>${payload.title.replace(/</g, '&lt;')}</title>
  <style>
    @page { size: auto; margin: 12mm; }
    body { margin: 0; display: flex; justify-content: center; align-items: center; min-height: 100vh; background: #09090b; }
    img { max-width: 100%; max-height: 95vh; border-radius: 16px; }
  </style>
</head>
<body>
  <img src="${dataUrl}" onload="setTimeout(() => window.print(), 120)" />
</body>
</html>`);
  win.document.close();
}
