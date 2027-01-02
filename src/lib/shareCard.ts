import { toast } from './store';

export type ShareCardTheme = 'white' | 'black';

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

function drawMileMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, bg: string, fg: string) {
  const s = size / 68;
  roundRect(ctx, x, y, size, size, 18 * s);
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(13, 47);
  ctx.bezierCurveTo(19, 24, 27, 24, 32, 40);
  ctx.bezierCurveTo(36, 51, 41, 22, 49, 22);
  ctx.bezierCurveTo(54, 22, 56, 33, 57, 45);
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(49, 13.5, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStackedFolderCard(ctx: CanvasRenderingContext2D, W: number, H: number, payload: ShareCardPayload, dark: boolean) {
  // Outer canvas backdrop
  ctx.fillStyle = dark ? '#09090b' : '#f1f1f3';
  ctx.fillRect(0, 0, W, H);

  const cx = 84;
  const cy = 96;
  const cw = W - 168;
  const ch = H - 192;
  const headerH = 216;
  const bodyY = cy + 172;
  const bodyH = ch - 172;

  // Soft outer shadow
  ctx.save();
  ctx.shadowColor = dark ? 'rgba(0, 0, 0, 0.55)' : 'rgba(24, 24, 27, 0.10)';
  ctx.shadowBlur = 48;
  ctx.shadowOffsetY = 20;
  roundRect(ctx, cx, cy, cw, ch, 56);
  ctx.fillStyle = dark ? '#18181b' : '#e4e4e7';
  ctx.fill();
  ctx.restore();

  // Top folder header band with subtle sheen
  roundRect(ctx, cx, cy, cw, headerH, 56);
  const grad = ctx.createLinearGradient(cx, cy, cx + cw, cy + headerH);
  if (dark) {
    grad.addColorStop(0, '#27272a');
    grad.addColorStop(1, '#18181b');
  } else {
    grad.addColorStop(0, '#e4e4e7');
    grad.addColorStop(1, '#d4d4d8');
  }
  ctx.fillStyle = grad;
  ctx.fill();

  // Top-left header text ("the mile" + subtitle)
  drawMileMark(ctx, cx + 52, cy + 46, 52, dark ? '#fafafa' : '#18181b', dark ? '#09090b' : '#ffffff');
  ctx.fillStyle = dark ? '#fafafa' : '#18181b';
  ctx.font = '600 30px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('the mile', cx + 120, cy + 72);

  ctx.fillStyle = dark ? '#a1a1aa' : '#52525b';
  ctx.font = '500 22px Inter, system-ui, -apple-system, sans-serif';
  const topSub = payload.subtitle || '2027 Personal OS';
  ctx.fillText(wrapLines(ctx, topSub, cw - 360, 1)[0] ?? '', cx + 120, cy + 104);

  // Top-right pill badge ("Done" / "Streak" / etc.)
  ctx.font = '600 24px Inter, system-ui, -apple-system, sans-serif';
  const badgeText = payload.badge;
  const badgeW = Math.max(112, ctx.measureText(badgeText).width + 48);
  roundRect(ctx, cx + cw - 52 - badgeW, cy + 48, badgeW, 52, 26);
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(24,24,27,0.10)';
  ctx.fill();
  ctx.fillStyle = dark ? '#fafafa' : '#18181b';
  const bw = ctx.measureText(badgeText).width;
  ctx.fillText(badgeText, cx + cw - 52 - badgeW + (badgeW - bw) / 2, cy + 82);

  // Main overlapping inner card (rounded top & bottom)
  roundRect(ctx, cx, bodyY, cw, bodyH, 56);
  ctx.fillStyle = dark ? '#111114' : '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = dark ? '#27272a' : 'rgba(24,24,27,0.06)';
  ctx.stroke();

  // Main Bold Heading inside inner card
  let y = bodyY + 106;
  ctx.fillStyle = dark ? '#fafafa' : '#18181b';
  ctx.font = '700 56px Inter, system-ui, -apple-system, sans-serif';
  const titleLines = wrapLines(ctx, payload.title, cw - 112, 2);
  for (const line of titleLines) {
    ctx.fillText(line, cx + 56, y);
    y += 70;
  }

  // Stats pills (when present, e.g. Streaks / Daily win)
  const stats = payload.stats?.slice(0, 3) ?? [];
  if (stats.length > 0) {
    y += 16;
    const gap = 18;
    const totalW = cw - 112;
    const boxW = (totalW - gap * (stats.length - 1)) / stats.length;
    stats.forEach((st, idx) => {
      const bx = cx + 56 + idx * (boxW + gap);
      roundRect(ctx, bx, y, boxW, 128, 24);
      ctx.fillStyle = dark ? '#18181b' : '#f4f4f5';
      ctx.fill();
      ctx.fillStyle = dark ? '#a1a1aa' : '#71717a';
      ctx.font = '500 22px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText(st.label, bx + 24, y + 46);
      ctx.fillStyle = dark ? '#fafafa' : '#18181b';
      ctx.font = '700 38px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText(st.value, bx + 24, y + 98);
    });
    y += 162;
  } else {
    y += 20;
  }

  // Checklist rows (like reference: filled circle with checkmark for done, hollow circle for open)
  const bullets = payload.bullets?.slice(0, 6) ?? [];
  for (const raw of bullets) {
    const isDone = raw.startsWith('✓') || raw.startsWith('[x]');
    const label = raw.replace(/^(✓|○|\[x\]|\[ \])\s*/i, '').trim();

    const circleX = cx + 74;
    const circleY = y - 10;
    const r = 18;

    ctx.beginPath();
    ctx.arc(circleX, circleY, r, 0, Math.PI * 2);
    if (isDone) {
      ctx.fillStyle = dark ? '#fafafa' : '#18181b';
      ctx.fill();
      // Checkmark
      ctx.strokeStyle = dark ? '#09090b' : '#ffffff';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(circleX - 7, circleY + 1);
      ctx.lineTo(circleX - 2, circleY + 6);
      ctx.lineTo(circleX + 8, circleY - 5);
      ctx.stroke();
    } else {
      ctx.strokeStyle = dark ? '#52525b' : '#d4d4d8';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    ctx.fillStyle = isDone
      ? (dark ? '#fafafa' : '#18181b')
      : (dark ? '#a1a1aa' : '#71717a');
    ctx.font = `${isDone ? '500' : '400'} 30px Inter, system-ui, -apple-system, sans-serif`;
    const textLine = wrapLines(ctx, label, cw - 170, 1)[0] ?? '';
    ctx.fillText(textLine, cx + 114, y);
    y += 66;
  }

  // Bottom footer inside inner card
  const footY = bodyY + bodyH - 52;
  ctx.fillStyle = dark ? '#52525b' : '#a1a1aa';
  ctx.font = '500 22px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('the-mile-bice.vercel.app', cx + 56, footY);
}

export function renderShareCardCanvas(payload: ShareCardPayload, theme: ShareCardTheme = 'white'): HTMLCanvasElement {
  const W = 1080;
  const H = 1240;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  drawStackedFolderCard(ctx, W, H, payload, theme === 'black');
  return canvas;
}

export async function exportShareCardImage(payload: ShareCardPayload, format: 'png' | 'jpeg', theme: ShareCardTheme = 'white') {
  const canvas = renderShareCardCanvas(payload, theme);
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

export function exportShareCardPdf(payload: ShareCardPayload, theme: ShareCardTheme = 'white') {
  const canvas = renderShareCardCanvas(payload, theme);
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
    body { margin: 0; display: flex; justify-content: center; align-items: center; min-height: 100vh; background: ${theme === 'black' ? '#09090b' : '#f1f1f3'}; }
    img { max-width: 100%; max-height: 95vh; border-radius: 24px; }
  </style>
</head>
<body>
  <img src="${dataUrl}" onload="setTimeout(() => window.print(), 120)" />
</body>
</html>`);
  win.document.close();
}
