import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Db } from './db.js';

export type SocialProvider = 'youtube' | 'instagram';

function stateSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
    throw new Error('SESSION_SECRET must be set (16+ characters) in production.');
  }
  return 'dev-only-insecure-session-secret-change-me';
}

export function signOAuthState(userId: string, provider: SocialProvider): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, provider, exp: Date.now() + 15 * 60_000 }),
  ).toString('base64url');
  const sig = createHmac('sha256', stateSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyOAuthState(token: string, expectedProvider: SocialProvider): { sub: string } | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = createHmac('sha256', stateSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (
      typeof data.sub !== 'string' ||
      data.provider !== expectedProvider ||
      typeof data.exp !== 'number' ||
      data.exp < Date.now()
    ) {
      return null;
    }
    return { sub: data.sub };
  } catch {
    return null;
  }
}

export function isProviderConfigured(provider: SocialProvider): boolean {
  if (provider === 'youtube') {
    return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  }
  return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);
}

export function callbackUrl(baseUrl: string, provider: SocialProvider): string {
  return `${baseUrl.replace(/\/$/, '')}/api/social/callback/${provider}`;
}

export function buildOAuthUrl(provider: SocialProvider, userId: string, baseUrl: string): string {
  const state = signOAuthState(userId, provider);
  const redirectUri = callbackUrl(baseUrl, provider);
  if (provider === 'youtube') {
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/youtube.readonly',
      access_type: 'offline',
      prompt: 'consent',
      state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }
  const params = new URLSearchParams({
    client_id: process.env.META_APP_ID!,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'instagram_basic,instagram_manage_insights,pages_show_list,pages_read_engagement',
    state,
  });
  return `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`;
}

async function fetchJson(url: string, init?: RequestInit): Promise<any> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || data?.error_description || data?.error || `HTTP ${res.status}`;
    throw new Error(String(msg));
  }
  return data;
}

export async function handleOAuthCallback(
  db: Db,
  provider: SocialProvider,
  code: string,
  state: string,
  baseUrl: string,
): Promise<{ userId: string; accountName: string }> {
  const verified = verifyOAuthState(state, provider);
  if (!verified) throw new Error('Invalid or expired OAuth state. Please try connecting again.');
  if (!isProviderConfigured(provider)) throw new Error(`${provider} OAuth credentials are not configured.`);

  const redirectUri = callbackUrl(baseUrl, provider);

  if (provider === 'youtube') {
    const tokenData = await fetchJson('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const accessToken = String(tokenData.access_token);
    const refreshToken = tokenData.refresh_token ? String(tokenData.refresh_token) : null;
    const expiresAt = tokenData.expires_in
      ? new Date(Date.now() + Number(tokenData.expires_in) * 1000).toISOString()
      : null;

    const chanData = await fetchJson(
      'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    const ch = chanData?.items?.[0];
    if (!ch?.id) throw new Error('No YouTube channel found on this Google account.');
    const accountName = String(ch.snippet?.title ?? 'YouTube Channel');

    await db.query(
      `insert into social_connections (user_id, provider, account_id, account_name, access_token, refresh_token, expires_at)
       values ($1, 'youtube', $2, $3, $4, $5, $6)
       on conflict (user_id, provider) do update set
         account_id = excluded.account_id,
         account_name = excluded.account_name,
         access_token = excluded.access_token,
         refresh_token = coalesce(excluded.refresh_token, social_connections.refresh_token),
         expires_at = excluded.expires_at,
         updated_at = now()`,
      [verified.sub, String(ch.id), accountName, accessToken, refreshToken, expiresAt],
    );
    return { userId: verified.sub, accountName };
  }

  // Instagram Business / Creator via Meta Graph API
  const shortTok = await fetchJson(
    `https://graph.facebook.com/v21.0/oauth/access_token?${new URLSearchParams({
      client_id: process.env.META_APP_ID!,
      client_secret: process.env.META_APP_SECRET!,
      redirect_uri: redirectUri,
      code,
    }).toString()}`,
  );
  let accessToken = String(shortTok.access_token);
  let expiresIn = Number(shortTok.expires_in ?? 3600);

  try {
    const longTok = await fetchJson(
      `https://graph.facebook.com/v21.0/oauth/access_token?${new URLSearchParams({
        grant_type: 'fb_exchange_token',
        client_id: process.env.META_APP_ID!,
        client_secret: process.env.META_APP_SECRET!,
        fb_exchange_token: accessToken,
      }).toString()}`,
    );
    if (longTok.access_token) {
      accessToken = String(longTok.access_token);
      expiresIn = Number(longTok.expires_in ?? 60 * 86400);
    }
  } catch {
    /* keep short-lived token if exchange fails */
  }

  const pages = await fetchJson(
    `https://graph.facebook.com/v21.0/me/accounts?fields=instagram_business_account{id,username}&access_token=${encodeURIComponent(accessToken)}`,
  );
  const ig = (pages?.data ?? []).find((p: any) => p.instagram_business_account?.id)?.instagram_business_account;
  if (!ig?.id) {
    throw new Error('No Instagram Business or Creator account linked to your Facebook Pages was found.');
  }
  const accountName = ig.username ? `@${ig.username}` : 'Instagram Business';
  const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();

  await db.query(
    `insert into social_connections (user_id, provider, account_id, account_name, access_token, expires_at)
     values ($1, 'instagram', $2, $3, $4, $5)
     on conflict (user_id, provider) do update set
       account_id = excluded.account_id,
       account_name = excluded.account_name,
       access_token = excluded.access_token,
       expires_at = excluded.expires_at,
       updated_at = now()`,
    [verified.sub, String(ig.id), accountName, accessToken, expiresAt],
  );
  return { userId: verified.sub, accountName };
}

async function ensureValidYoutubeToken(db: Db, conn: any): Promise<string> {
  const exp = conn.expires_at ? new Date(conn.expires_at).getTime() : 0;
  if (!exp || exp - Date.now() > 60_000) return conn.access_token;
  if (!conn.refresh_token || !isProviderConfigured('youtube')) return conn.access_token;
  const refreshed = await fetchJson('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: conn.refresh_token,
      grant_type: 'refresh_token',
    }),
  });
  const nextTok = String(refreshed.access_token);
  const nextExp = refreshed.expires_in ? new Date(Date.now() + Number(refreshed.expires_in) * 1000).toISOString() : null;
  await db.query(
    'update social_connections set access_token = $2, expires_at = $3, updated_at = now() where id = $1',
    [conn.id, nextTok, nextExp],
  );
  return nextTok;
}

async function upsertSyncedContent(
  db: Db,
  userId: string,
  marker: string,
  item: {
    title: string;
    format: string;
    platform: string;
    publishedAt: string;
    metrics: Record<string, string | number>;
    caption?: string | null;
  },
) {
  const existing = await db.query<{ id: string; metrics: any }>(
    `select id, metrics from content_items where user_id = $1 and notes like $2 limit 1`,
    [userId, `%${marker}%`],
  );
  if (existing[0]) {
    const mergedMetrics = { ...(existing[0].metrics ?? {}), ...item.metrics };
    await db.query(
      `update content_items set title = $2, status = 'published', published_at = coalesce(published_at, $3::date), metrics = $4::jsonb, updated_at = now() where id = $1`,
      [existing[0].id, item.title, item.publishedAt, JSON.stringify(mergedMetrics)],
    );
    return;
  }
  await db.query(
    `insert into content_items (user_id, title, format, platforms, status, caption, publish_date, published_at, metrics, notes)
     values ($1, $2, $3, $4::jsonb, 'published', $5, $6::date, $6::date, $7::jsonb, $8)`,
    [
      userId,
      item.title,
      item.format,
      JSON.stringify([item.platform]),
      item.caption ?? null,
      item.publishedAt,
      JSON.stringify(item.metrics),
      `Synced ${marker}`,
    ],
  );
}

export async function syncSocialMetrics(
  db: Db,
  userId: string,
  provider?: SocialProvider,
): Promise<{ synced: number; errors: Record<string, string> }> {
  const conns = await db.query<any>(
    provider
      ? 'select * from social_connections where user_id = $1 and provider = $2'
      : 'select * from social_connections where user_id = $1',
    provider ? [userId, provider] : [userId],
  );
  let synced = 0;
  const errors: Record<string, string> = {};

  for (const conn of conns) {
    try {
      if (conn.provider === 'youtube') {
        const token = await ensureValidYoutubeToken(db, conn);
        const chan = await fetchJson(
          'https://www.googleapis.com/youtube/v3/channels?part=contentDetails&mine=true',
          { headers: { Authorization: `Bearer ${token}` } },
        );
        const uploadsId = chan?.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
        if (uploadsId) {
          const pl = await fetchJson(
            `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=20&playlistId=${encodeURIComponent(uploadsId)}`,
            { headers: { Authorization: `Bearer ${token}` } },
          );
          const ids = (pl?.items ?? []).map((i: any) => i.contentDetails?.videoId).filter(Boolean);
          if (ids.length > 0) {
            const vids = await fetchJson(
              `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(ids.join(','))}`,
              { headers: { Authorization: `Bearer ${token}` } },
            );
            for (const v of vids?.items ?? []) {
              const views = Number(v.statistics?.viewCount ?? 0);
              const likes = Number(v.statistics?.likeCount ?? 0);
              const comments = Number(v.statistics?.commentCount ?? 0);
              const publishedAt = String(v.snippet?.publishedAt ?? new Date().toISOString()).slice(0, 10);
              await upsertSyncedContent(db, userId, `[yt:${v.id}]`, {
                title: String(v.snippet?.title ?? 'YouTube Video').slice(0, 180),
                format: 'video',
                platform: 'YouTube',
                publishedAt,
                metrics: { views, engagement: likes + comments, likes, comments },
              });
              synced++;
            }
          }
        }
      } else if (conn.provider === 'instagram') {
        const media = await fetchJson(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(conn.account_id)}/media?fields=id,caption,media_type,media_product_type,timestamp,like_count,comments_count&limit=20&access_token=${encodeURIComponent(conn.access_token)}`,
        );
        for (const m of media?.data ?? []) {
          let views: number | undefined;
          let reach: number | undefined;
          try {
            const ins = await fetchJson(
              `https://graph.facebook.com/v21.0/${encodeURIComponent(m.id)}/insights?metric=reach,views&access_token=${encodeURIComponent(conn.access_token)}`,
            );
            for (const row of ins?.data ?? []) {
              const val = Number(row.values?.[0]?.value ?? 0);
              if (row.name === 'views') views = val;
              if (row.name === 'reach') reach = val;
            }
          } catch {
            /* insights may be unavailable on some media types */
          }
          const likes = Number(m.like_count ?? 0);
          const comments = Number(m.comments_count ?? 0);
          const firstLine = String(m.caption ?? 'Instagram Post').split('\n')[0].trim().slice(0, 140) || 'Instagram Post';
          const format = m.media_product_type === 'REELS' ? 'reel' : m.media_type === 'CAROUSEL_ALBUM' ? 'carousel' : 'post';
          const publishedAt = String(m.timestamp ?? new Date().toISOString()).slice(0, 10);
          const metrics: Record<string, string | number> = {
            engagement: likes + comments,
            likes,
            comments,
            ...(views !== undefined ? { views } : {}),
            ...(reach !== undefined ? { reach } : {}),
          };
          await upsertSyncedContent(db, userId, `[ig:${m.id}]`, {
            title: firstLine,
            format,
            platform: 'Instagram',
            publishedAt,
            caption: m.caption ?? null,
            metrics,
          });
          synced++;
        }
      }
      await db.query('update social_connections set last_synced_at = now(), updated_at = now() where id = $1', [conn.id]);
    } catch (err: any) {
      errors[conn.provider] = err?.message || 'Sync failed';
    }
  }
  return { synced, errors };
}
