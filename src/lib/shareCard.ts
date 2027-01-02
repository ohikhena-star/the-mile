import { toast } from './store';

export type ShareCardTheme = 'ticket' | 'glow' | 'dark';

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

function drawTicketCard(ctx: CanvasRenderingContext2D, W: number, H: number, payload: ShareCardPayload) {
  // Deep charcoal backdrop behind the yellow ticket
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, W, H);

  const tx = 136;
  const ty = 96;
  const tw = W - 272;
  const th = H - 192;

  // Ticket body
  roundRect(ctx, tx, ty, tw, th, 28);
  ctx.fillStyle = '#facc15';
  ctx.fill();

  // Scalloped top & bottom perforations
  ctx.fillStyle = '#18181b';
  const scallopR = 20;
  const count = 9;
  const step = tw / (count + 1);
  for (let i = 1; i <= count; i++) {
    const cx = tx + i * step;
    ctx.beginPath();
    ctx.arc(cx, ty, scallopR, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, ty + th, scallopR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Side ticket notches near bottom stamp
  const notchY = ty + th - 210;
  ctx.beginPath();
  ctx.arc(tx, notchY, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(tx + tw, notchY, 30, 0, Math.PI * 2);
  ctx.fill();

  // Centered logo mark + "the mile"
  ctx.font = '700 34px Inter, system-ui, -apple-system, sans-serif';
  const logoText = 'the mile';
  const logoW = 48 + 14 + ctx.measureText(logoText).width;
  const logoX = (W - logoW) / 2;
  drawMileMark(ctx, logoX, ty + 84, 48, '#09090b', '#facc15');
  ctx.fillStyle = '#09090b';
  ctx.fillText(logoText, logoX + 62, ty + 119);

  // Centered Title
  ctx.textAlign = 'center';
  ctx.fillStyle = '#09090b';
  ctx.font = '700 56px Inter, system-ui, -apple-system, sans-serif';
  let y = ty + 240;
  const titleLines = wrapLines(ctx, payload.title, tw - 110, 3);
  for (const line of titleLines) {
    ctx.fillText(line, W / 2, y);
    y += 70;
  }

  // Subtitle
  if (payload.subtitle) {
    y += 8;
    ctx.fillStyle = 'rgba(9,9,11,0.68)';
    ctx.font = '500 28px Inter, system-ui, -apple-system, sans-serif';
    const subLines = wrapLines(ctx, payload.subtitle, tw - 120, 2);
    for (const line of subLines) {
      ctx.fillText(line, W / 2, y);
      y += 40;
    }
  }

  // Dotted-leader key/value rows (like reference ticket!)
  ctx.textAlign = 'left';
  const rows: { label: string; value: string }[] = [
    ...(payload.stats ?? []),
  ];
  y = Math.max(y + 44, ty + 520);
  const leftX = tx + 64;
  const rightX = tx + tw - 64;

  for (const r of rows.slice(0, 4)) {
    ctx.font = '500 26px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(9,9,11,0.65)';
    ctx.fillText(r.label, leftX, y);
    const lw = ctx.measureText(r.label).width;

    ctx.font = '700 26px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#09090b';
    const vw = ctx.measureText(r.value).width;
    ctx.fillText(r.value, rightX - vw, y);

    // Dotted leader
    ctx.strokeStyle = 'rgba(9,9,11,0.28)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(leftX + lw + 16, y - 8);
    ctx.lineTo(rightX - vw - 16, y - 8);
    ctx.stroke();
    ctx.setLineDash([]);
    y += 52;
  }

  // Optional bullets (up to 4)
  const bullets = payload.bullets?.slice(0, 4) ?? [];
  if (bullets.length > 0) {
    y += 12;
    ctx.font = '500 24px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#09090b';
    for (const b of bullets) {
      const line = wrapLines(ctx, b, tw - 128, 1)[0] ?? '';
      ctx.fillText(line, leftX, y);
      y += 40;
    }
  }

  // Perforated tear line & big stamp at bottom
  ctx.strokeStyle = 'rgba(9,9,11,0.22)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 10]);
  ctx.beginPath();
  ctx.moveTo(tx + 44, notchY);
  ctx.lineTo(tx + tw - 44, notchY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(9,9,11,0.22)';
  ctx.font = '800 84px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(payload.badge.toUpperCase().slice(0, 12), W / 2, notchY + 118);
  ctx.textAlign = 'left';
}

function drawWarmGlowCard(ctx: CanvasRenderingContext2D, W: number, H: number, payload: ShareCardPayload) {
  // Warm cream background
  ctx.fillStyle = '#faf8f5';
  ctx.fillRect(0, 0, W, H);

  // Soft amber/orange radial glow in the lower half (like reference 2)
  const glow1 = ctx.createRadialGradient(W * 0.52, H * 0.78, 30, W * 0.52, H * 0.78, 520);
  glow1.addColorStop(0, 'rgba(249, 115, 22, 0.72)');
  glow1.addColorStop(0.45, 'rgba(251, 191, 36, 0.42)');
  glow1.addColorStop(1, 'rgba(250, 248, 245, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  // White elevated card on top
  const cx = 88;
  const cy = 96;
  const cw = W - 176;
  const ch = 760;

  ctx.save();
  ctx.shadowColor = 'rgba(24, 24, 27, 0.08)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 16;
  roundRect(ctx, cx, cy, cw, ch, 44);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(24,24,27,0.08)';
  roundRect(ctx, cx, cy, cw, ch, 44);
  ctx.stroke();

  // Top subtle metadata line
  ctx.fillStyle = '#a1a1aa';
  ctx.font = '500 26px Inter, system-ui, -apple-system, sans-serif';
  const metaParts = [payload.badge.toLowerCase(), ...(payload.stats?.map((s) => `${s.label.toLowerCase()}: ${s.value}`) ?? [])];
  ctx.fillText(metaParts.slice(0, 3).join(' · '), cx + 56, cy + 78);

  // Title
  ctx.fillStyle = '#09090b';
  ctx.font = '600 58px Inter, system-ui, -apple-system, sans-serif';
  let y = cy + 200;
  const titleLines = wrapLines(ctx, payload.title, cw - 112, 3);
  for (const line of titleLines) {
    ctx.fillText(line, cx + 56, y);
    y += 72;
  }

  // Subtitle + dot
  if (payload.subtitle) {
    y += 10;
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(cx + 66, y - 10, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#52525b';
    ctx.font = '500 28px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(wrapLines(ctx, payload.subtitle, cw - 150, 1)[0] ?? '', cx + 92, y);
    y += 54;
  }

  // Bullets inside card
  const bullets = payload.bullets?.slice(0, 4) ?? [];
  if (bullets.length > 0) {
    y += 12;
    ctx.fillStyle = '#27272a';
    ctx.font = '500 25px Inter, system-ui, -apple-system, sans-serif';
    for (const b of bullets) {
      ctx.fillText(wrapLines(ctx, b, cw - 112, 1)[0] ?? '', cx + 56, y);
      y += 42;
    }
  }

  // Cute minimal eyes/dot accent in the warm glow (nod to reference)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  roundRect(ctx, W * 0.44 - 22, H * 0.77, 42, 64, 21);
  ctx.fill();
  roundRect(ctx, W * 0.56 - 20, H * 0.77, 42, 64, 21);
  ctx.fill();

  // Bottom brand signature
  drawMileMark(ctx, 88, H - 140, 52, '#09090b', '#ffffff');
  ctx.fillStyle = '#09090b';
  ctx.font = '600 26px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('the mile', 156, H - 106);

  ctx.fillStyle = '#71717a';
  ctx.font = '500 22px Inter, system-ui, -apple-system, sans-serif';
  const url = 'the-mile-bice.vercel.app';
  ctx.fillText(url, W - 88 - ctx.measureText(url).width, H - 106);
}

function drawDarkCard(ctx: CanvasRenderingContext2D, W: number, H: number, payload: ShareCardPayload) {
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W / 2, 340, 40, W / 2, 340, 620);
  glow.addColorStop(0, 'rgba(255,255,255,0.08)');
  glow.addColorStop(1, 'rgba(9,9,11,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  roundRect(ctx, 56, 56, W - 112, H - 112, 48);
  ctx.fillStyle = '#111114';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#27272a';
  ctx.stroke();

  drawMileMark(ctx, 112, 116, 68, '#fafafa', '#09090b');

  ctx.fillStyle = '#fafafa';
  ctx.font = '600 32px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('the mile', 200, 161);

  ctx.font = '600 22px Inter, system-ui, -apple-system, sans-serif';
  const badgeText = payload.badge.toUpperCase();
  const badgeW = ctx.measureText(badgeText).width + 44;
  roundRect(ctx, W - 112 - badgeW, 126, badgeW, 48, 24);
  ctx.fillStyle = payload.kind === 'streak' || payload.kind === 'win' ? 'rgba(245, 158, 11, 0.16)' : '#1f1f24';
  ctx.fill();
  ctx.fillStyle = payload.kind === 'streak' || payload.kind === 'win' ? '#fbbf24' : '#d4d4d8';
  ctx.fillText(badgeText, W - 112 - badgeW + 22, 158);

  let cursorY = 300;
  ctx.fillStyle = '#fafafa';
  ctx.font = '700 62px Inter, system-ui, -apple-system, sans-serif';
  const titleLines = wrapLines(ctx, payload.title, W - 224, 3);
  for (const line of titleLines) {
    ctx.fillText(line, 112, cursorY);
    cursorY += 78;
  }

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
}

export function renderShareCardCanvas(payload: ShareCardPayload, theme: ShareCardTheme = 'ticket'): HTMLCanvasElement {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  if (theme === 'ticket') drawTicketCard(ctx, W, H, payload);
  else if (theme === 'glow') drawWarmGlowCard(ctx, W, H, payload);
  else drawDarkCard(ctx, W, H, payload);

  return canvas;
}

export async function exportShareCardImage(payload: ShareCardPayload, format: 'png' | 'jpeg', theme: ShareCardTheme = 'ticket') {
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

export function exportShareCardPdf(payload: ShareCardPayload, theme: ShareCardTheme = 'ticket') {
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
