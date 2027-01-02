import { toast } from './store';

export type ShareCardTheme = 'white' | 'black';

export interface ShareCardWeekDay {
  label: string;
  dayNum: number;
  done: boolean;
  isToday?: boolean;
}

export interface ShareCardPayload {
  kind: 'streak' | 'win' | 'task' | 'note';
  badge: string;
  title: string;
  subtitle?: string;
  stats?: { label: string; value: string }[];
  bullets?: string[];
  weekDays?: ShareCardWeekDay[];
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

const FONT = '"Inter Variable", Inter, ui-sans-serif, system-ui, sans-serif';

function drawFlameIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string) {
  const s = size / 24;
  ctx.save();
  ctx.translate(cx - 12 * s, cy - 12 * s);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(8.5, 14.5);
  ctx.bezierCurveTo(8.5, 12.2, 10, 10.5, 11.5, 9);
  ctx.bezierCurveTo(12.2, 8.3, 12.8, 7.2, 13, 6);
  ctx.bezierCurveTo(15.6, 7.8, 17.5, 10.6, 17.5, 13.8);
  ctx.bezierCurveTo(17.5, 17.3, 15, 20, 12, 20);
  ctx.bezierCurveTo(9, 20, 6.5, 17.5, 6.5, 14.2);
  ctx.bezierCurveTo(6.5, 12.5, 7.2, 11, 8, 9.8);
  ctx.bezierCurveTo(8.1, 11.4, 8.5, 13, 8.5, 14.5);
  ctx.stroke();
  ctx.restore();
}

function drawCollectibleBadgeCard(ctx: CanvasRenderingContext2D, W: number, H: number, payload: ShareCardPayload, dark: boolean) {
  const backdrop = dark ? '#09090b' : '#f1f1f3';
  const cardBg = dark ? '#111114' : '#ffffff';
  const cardBorder = dark ? '#27272a' : 'rgba(24,24,27,0.08)';
  const ink = dark ? '#fafafa' : '#18181b';
  const sub = dark ? '#a1a1aa' : '#71717a';
  const mutedBg = dark ? '#18181b' : '#f4f4f5';

  // Outer canvas backdrop
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, W, H);

  const cx = 104;
  const cy = 152;
  const cw = W - 208;
  const ch = H - 248;
  const notchY = cy + ch * 0.5;
  const notchR = 34;

  // Soft outer shadow
  ctx.save();
  ctx.shadowColor = dark ? 'rgba(0, 0, 0, 0.65)' : 'rgba(24, 24, 27, 0.12)';
  ctx.shadowBlur = 54;
  ctx.shadowOffsetY = 24;
  roundRect(ctx, cx, cy, cw, ch, 64);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.restore();

  // Card border
  roundRect(ctx, cx, cy, cw, ch, 64);
  ctx.lineWidth = 2;
  ctx.strokeStyle = cardBorder;
  ctx.stroke();

  // Clip inner decorative orbit lines to card bounds
  ctx.save();
  roundRect(ctx, cx, cy, cw, ch, 64);
  ctx.clip();

  // Inner geometric orbit lines
  const orbitX = W / 2;
  const orbitY = cy + 360;
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.055)' : 'rgba(24,24,27,0.055)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(orbitX, orbitY, 290, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.arc(orbitX, orbitY, 200, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(orbitX, cy + 40);
  ctx.lineTo(orbitX, cy + 680);
  ctx.moveTo(cx + 56, orbitY);
  ctx.lineTo(cx + cw - 56, orbitY);
  ctx.stroke();
  ctx.restore();

  // Side ticket notches (carved semicircles)
  for (const nx of [cx, cx + cw]) {
    ctx.beginPath();
    ctx.arc(nx, notchY, notchR, 0, Math.PI * 2);
    ctx.fillStyle = backdrop;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = cardBorder;
    ctx.stroke();
  }

  // Top overlapping circular seal
  const sealR = 72;
  const sealX = W / 2;
  const sealY = cy;

  ctx.save();
  ctx.shadowColor = dark ? 'rgba(0,0,0,0.5)' : 'rgba(24,24,27,0.14)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.beginPath();
  ctx.arc(sealX, sealY, sealR + 8, 0, Math.PI * 2);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(sealX, sealY, sealR, 0, Math.PI * 2);
  ctx.fillStyle = ink;
  ctx.fill();

  const sealLabel = (payload.kind === 'win' ? 'DONE' : payload.badge).toUpperCase().slice(0, 8);
  const sealMain =
    payload.kind === 'win' && payload.stats?.[0]?.value
      ? `#${payload.stats[0].value.replace(/^#/, '')}`
      : payload.stats?.[0]?.value || '★';

  ctx.fillStyle = dark ? '#52525b' : '#a1a1aa';
  ctx.font = `700 17px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(sealLabel, sealX, sealY - 12);

  ctx.fillStyle = dark ? '#09090b' : '#ffffff';
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText(sealMain, sealX, sealY + 28);

  // Header label & Title
  let y = cy + 126;
  ctx.fillStyle = sub;
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText(`THE MILE  ·  ${payload.badge.toUpperCase()}`, W / 2, y);

  y += 62;
  ctx.fillStyle = ink;
  ctx.font = `800 54px ${FONT}`;
  const titleLines = wrapLines(ctx, payload.title, cw - 120, 2);
  for (const line of titleLines) {
    ctx.fillText(line, W / 2, y);
    y += 64;
  }

  // Centerpiece Mile Medallion
  y += 18;
  const medSize = 180;
  const medX = (W - medSize) / 2;
  const medY = y;

  ctx.save();
  ctx.shadowColor = dark ? 'rgba(255,255,255,0.08)' : 'rgba(24,24,27,0.18)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 14;
  roundRect(ctx, medX, medY, medSize, medSize, 46);
  const medGrad = ctx.createLinearGradient(medX, medY, medX + medSize, medY + medSize);
  if (dark) {
    medGrad.addColorStop(0, '#fafafa');
    medGrad.addColorStop(1, '#d4d4d8');
  } else {
    medGrad.addColorStop(0, '#27272a');
    medGrad.addColorStop(1, '#09090b');
  }
  ctx.fillStyle = medGrad;
  ctx.fill();
  ctx.restore();

  // Subtle diagonal gloss on medallion
  ctx.save();
  roundRect(ctx, medX, medY, medSize, medSize, 46);
  ctx.clip();
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.moveTo(medX - 20, medY + medSize * 0.55);
  ctx.lineTo(medX + medSize * 0.6, medY - 20);
  ctx.lineTo(medX + medSize * 0.9, medY - 20);
  ctx.lineTo(medX - 20, medY + medSize * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Draw Mile mark inside medallion
  drawMileMark(ctx, medX + 26, medY + 26, medSize - 52, 'transparent', dark ? '#09090b' : '#ffffff');

  y = medY + medSize + 52;

  // Subtitle
  if (payload.subtitle) {
    ctx.fillStyle = sub;
    ctx.font = `500 28px ${FONT}`;
    const subLines = wrapLines(ctx, payload.subtitle, cw - 128, 2);
    for (const line of subLines) {
      ctx.fillText(line, W / 2, y);
      y += 38;
    }
    y += 10;
  }

  // Amber highlight pill (date / streak / kind)
  const streakStat = payload.stats?.find((s) => /streak/i.test(s.label));
  const pillText = streakStat
    ? `🔥 ${streakStat.value} streak  ·  ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
    : new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  ctx.font = `600 22px ${FONT}`;
  const pillW = Math.min(cw - 120, ctx.measureText(pillText).width + 56);
  roundRect(ctx, (W - pillW) / 2, y - 28, pillW, 46, 23);
  ctx.fillStyle = dark ? 'rgba(251, 191, 36, 0.16)' : 'rgba(245, 158, 11, 0.14)';
  ctx.fill();
  ctx.fillStyle = dark ? '#fbbf24' : '#b45309';
  ctx.fillText(pillText, W / 2, y + 3);
  y += 46;

  // Dashed divider
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + 56, y);
  ctx.lineTo(cx + cw - 56, y);
  ctx.stroke();
  ctx.restore();
  y += 42;

  // 7-day week strip (matching CelebrationCard) or fallback stats strip
  const weekDays = payload.weekDays?.slice(0, 7) ?? [];
  if (weekDays.length > 0) {
    const stripW = cw - 88;
    const colW = stripW / weekDays.length;
    const startX = cx + 44;
    weekDays.forEach((d, idx) => {
      const colX = startX + idx * colW + colW / 2;
      ctx.textAlign = 'center';
      ctx.fillStyle = d.isToday ? ink : sub;
      ctx.font = `${d.isToday ? '700' : '500'} 22px ${FONT}`;
      ctx.fillText(d.label, colX, y + 6);

      const iconY = y + 64;
      if (d.done) {
        ctx.beginPath();
        ctx.arc(colX, iconY, 30, 0, Math.PI * 2);
        ctx.fillStyle = d.isToday
          ? (dark ? 'rgba(251, 191, 36, 0.20)' : 'rgba(245, 158, 11, 0.16)')
          : mutedBg;
        ctx.fill();
        drawFlameIcon(
          ctx,
          colX,
          iconY,
          30,
          d.isToday ? (dark ? '#fbbf24' : '#d97706') : sub,
        );
      } else {
        ctx.fillStyle = ink;
        ctx.font = `700 26px ${FONT}`;
        ctx.fillText(String(d.dayNum), colX, iconY + 9);
      }
    });
    y += 126;
  } else {
    const stats = payload.stats?.slice(0, 3) ?? [];
    if (stats.length > 0) {
      const gap = 18;
      const totalW = cw - 112;
      const boxW = (totalW - gap * (stats.length - 1)) / stats.length;
      stats.forEach((st, idx) => {
        const bx = cx + 56 + idx * (boxW + gap);
        roundRect(ctx, bx, y, boxW, 112, 24);
        ctx.fillStyle = mutedBg;
        ctx.fill();

        ctx.textAlign = 'center';
        ctx.fillStyle = sub;
        ctx.font = `600 18px ${FONT}`;
        ctx.fillText(st.label.toUpperCase(), bx + boxW / 2, y + 38);
        ctx.fillStyle = ink;
        ctx.font = `800 38px ${FONT}`;
        ctx.fillText(st.value, bx + boxW / 2, y + 86);
      });
      y += 140;
    }
  }

  // Checklist / note bullets (left-aligned inside centered block)
  const bullets = payload.bullets?.slice(0, 4) ?? [];
  if (bullets.length > 0) {
    ctx.textAlign = 'left';
    for (const raw of bullets) {
      if (y > cy + ch - 95) break;
      const isDone = raw.startsWith('✓') || raw.startsWith('[x]');
      const label = raw.replace(/^(✓|○|\[x\]|\[ \])\s*/i, '').trim();

      const circleX = cx + 76;
      const circleY = y - 9;
      const r = 15;

      ctx.beginPath();
      ctx.arc(circleX, circleY, r, 0, Math.PI * 2);
      if (isDone) {
        ctx.fillStyle = ink;
        ctx.fill();
        ctx.strokeStyle = dark ? '#09090b' : '#ffffff';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(circleX - 6, circleY + 1);
        ctx.lineTo(circleX - 1, circleY + 5);
        ctx.lineTo(circleX + 7, circleY - 5);
        ctx.stroke();
      } else {
        ctx.strokeStyle = dark ? '#52525b' : '#d4d4d8';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      ctx.fillStyle = isDone ? ink : sub;
      ctx.font = `${isDone ? '600' : '400'} 26px Inter, system-ui, -apple-system, sans-serif`;
      const textLine = wrapLines(ctx, label, cw - 170, 1)[0] ?? '';
      ctx.fillText(textLine, cx + 110, y);
      y += 52;
    }
  }

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = dark ? '#52525b' : '#a1a1aa';
  ctx.font = '500 20px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('the-mile-bice.vercel.app', W / 2, cy + ch - 42);
}

function drawStackedFolderCard(ctx: CanvasRenderingContext2D, W: number, payload: ShareCardPayload, dark: boolean): number {
  const backdrop = dark ? '#09090b' : '#f4f4f6';
  const cardBg = dark ? '#111114' : '#ffffff';
  const ink = dark ? '#fafafa' : '#18181b';
  const sub = dark ? '#a1a1aa' : '#71717a';
  const muted = dark ? '#52525b' : '#a1a1aa';
  const border = dark ? 'rgba(255,255,255,0.08)' : 'rgba(24,24,27,0.08)';
  const hairline = dark ? 'rgba(255,255,255,0.06)' : 'rgba(24,24,27,0.06)';

  const cx = 48;
  const cy = 48;
  const cw = W - 96;
  const R = 56;
  const bodyY = cy + 148;

  // Pre-measure title & items to compute exact, balanced card height
  ctx.font = `800 54px ${FONT}`;
  const titleLines = wrapLines(ctx, payload.title, cw - 104, 2);
  const rawBullets = payload.bullets ?? [];
  const bullets =
    rawBullets.length > 0
      ? rawBullets.slice(0, 7)
      : [`${/completed/i.test(payload.badge) ? '✓' : '○'} ${payload.title}`];
  const extraCount = Math.max(0, rawBullets.length - 7);
  const stats = payload.stats?.slice(0, 3) ?? [];

  const eyebrowY = bodyY + 66;
  const titleStartY = eyebrowY + 56;
  const listStartY = titleStartY + titleLines.length * 64 + 14;
  const listEndY = listStartY + (bullets.length - 1) * 68 + 20 + (extraCount > 0 ? 40 : 0);
  const pillY = stats.length > 0 ? listEndY + 28 : listEndY;
  const dividerY = stats.length > 0 ? pillY + 42 + 30 : listEndY + 28;
  const footY = dividerY + 44;
  const ch = footY + 38 - cy;
  const H = cy + ch + 48;

  // Resize canvas to exact height before drawing
  ctx.canvas.height = H;

  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, W, H);

  const bodyH = ch - 148;

  // Outer card drop shadow
  ctx.save();
  ctx.shadowColor = dark ? 'rgba(0, 0, 0, 0.7)' : 'rgba(24, 24, 27, 0.12)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 18;
  roundRect(ctx, cx, cy, cw, ch, R);
  ctx.fillStyle = dark ? '#1c1c20' : '#e4e4e7';
  ctx.fill();
  ctx.restore();

  // Clip everything inside the outer rounded silhouette so edges are 100% smooth
  ctx.save();
  roundRect(ctx, cx, cy, cw, ch, R);
  ctx.clip();

  // Tactile gradient folder header band (extends behind bodyY for seamless overlap)
  const headerGrad = ctx.createLinearGradient(cx, cy, cx + cw, bodyY + 60);
  if (dark) {
    headerGrad.addColorStop(0, '#27272a');
    headerGrad.addColorStop(0.5, '#1f1f23');
    headerGrad.addColorStop(1, '#18181b');
  } else {
    headerGrad.addColorStop(0, '#d4d4d8');
    headerGrad.addColorStop(0.5, '#e4e4e7');
    headerGrad.addColorStop(1, '#d4d4d8');
  }
  ctx.fillStyle = headerGrad;
  ctx.fillRect(cx, cy, cw, 240);

  // Subtle top sheen on folder header
  const sheen = ctx.createRadialGradient(cx + cw * 0.35, cy, 10, cx + cw * 0.35, cy, cw * 0.65);
  sheen.addColorStop(0, dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.55)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(cx, cy, cw, 240);

  // Top-left brand & subtitle
  ctx.textAlign = 'left';
  ctx.fillStyle = ink;
  ctx.font = `700 28px ${FONT}`;
  ctx.fillText('The Mile', cx + 48, cy + 64);

  ctx.fillStyle = dark ? '#a1a1aa' : '#52525b';
  ctx.font = `500 22px ${FONT}`;
  const topSub = payload.subtitle || '2027 Personal OS';
  ctx.fillText(wrapLines(ctx, topSub, cw - 320, 1)[0] ?? '', cx + 48, cy + 98);

  // Top-right frosted pill
  ctx.font = `600 22px ${FONT}`;
  const badgeText = payload.badge;
  const badgeW = Math.max(112, ctx.measureText(badgeText).width + 44);
  roundRect(ctx, cx + cw - 48 - badgeW, cy + 44, badgeW, 48, 24);
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.65)';
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, cx + cw - 48 - badgeW / 2, cy + 76);

  // Seamless overlapping inner sheet
  ctx.save();
  ctx.shadowColor = dark ? 'rgba(0,0,0,0.45)' : 'rgba(24,24,27,0.08)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = -6;
  roundRect(ctx, cx, bodyY, cw, bodyH + R, R);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.restore();

  // Crisp 1px top highlight along inner sheet curve
  roundRect(ctx, cx, bodyY, cw, bodyH + R, R);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.9)';
  ctx.stroke();

  // Eyebrow + Hero Title inside inner sheet
  ctx.textAlign = 'left';
  ctx.fillStyle = muted;
  ctx.font = `700 18px ${FONT}`;
  ctx.fillText(payload.kind === 'note' ? 'REFLECTION & NOTE' : 'TASK CHECKLIST', cx + 52, eyebrowY);

  let y = titleStartY;
  ctx.fillStyle = ink;
  ctx.font = `800 54px ${FONT}`;
  for (const line of titleLines) {
    ctx.fillText(line, cx + 52, y);
    y += 64;
  }

  // Checklist rows with subtle hairline dividers
  y = listStartY;
  bullets.forEach((raw, idx) => {
    const isDone = raw.startsWith('✓') || raw.startsWith('[x]');
    const label = raw.replace(/^(✓|○|\[x\]|\[ \])\s*/i, '').trim();

    if (idx > 0) {
      ctx.strokeStyle = hairline;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + 52, y - 42);
      ctx.lineTo(cx + cw - 52, y - 42);
      ctx.stroke();
    }

    const circleX = cx + 70;
    const circleY = y - 10;
    const r = 17;

    ctx.beginPath();
    ctx.arc(circleX, circleY, r, 0, Math.PI * 2);
    if (isDone) {
      ctx.fillStyle = ink;
      ctx.fill();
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

    ctx.fillStyle = isDone ? ink : sub;
    ctx.font = `${isDone ? '600' : '400'} 28px ${FONT}`;
    const textLine = wrapLines(ctx, label, cw - 168, 1)[0] ?? '';
    ctx.fillText(textLine, cx + 108, y);
    y += 68;
  });

  if (extraCount > 0) {
    ctx.fillStyle = muted;
    ctx.font = `500 22px ${FONT}`;
    ctx.fillText(`+${extraCount} more`, cx + 108, y - 14);
  }

  // Compact metadata pills cleanly spaced below list
  if (stats.length > 0) {
    let px = cx + 52;
    for (const st of stats) {
      const txt = `${st.label}: ${st.value}`;
      ctx.font = `600 20px ${FONT}`;
      const pw = ctx.measureText(txt).width + 34;
      if (px + pw > cx + cw - 52) break;
      roundRect(ctx, px, pillY, pw, 42, 21);
      ctx.fillStyle = dark ? '#18181b' : '#f4f4f5';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = border;
      ctx.stroke();
      ctx.fillStyle = sub;
      ctx.fillText(txt, px + 17, pillY + 27);
      px += pw + 12;
    }
  }

  // Footer divider + brand mark
  ctx.strokeStyle = hairline;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx + 52, dividerY);
  ctx.lineTo(cx + cw - 52, dividerY);
  ctx.stroke();

  ctx.fillStyle = muted;
  ctx.font = `500 20px ${FONT}`;
  ctx.fillText('the-mile-bice.vercel.app', cx + 52, footY);
  drawMileMark(ctx, cx + cw - 86, footY - 24, 34, ink, dark ? '#09090b' : '#ffffff');

  ctx.restore(); // end outer silhouette clip

  // Outer crisp 1px border
  roundRect(ctx, cx, cy, cw, ch, R);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = border;
  ctx.stroke();
  return H;
}

export function renderShareCardCanvas(payload: ShareCardPayload, theme: ShareCardTheme = 'white'): HTMLCanvasElement {
  const isStreakCard = payload.kind === 'streak' || payload.kind === 'win';
  const W = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = isStreakCard ? 1320 : 1000;
  const ctx = canvas.getContext('2d')!;

  if (isStreakCard) {
    drawCollectibleBadgeCard(ctx, W, 1320, payload, theme === 'black');
  } else {
    drawStackedFolderCard(ctx, W, payload, theme === 'black');
  }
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
