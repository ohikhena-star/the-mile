import type { IncomingMessage, ServerResponse } from 'node:http';
import { handle } from '../server/app.js';

/** Vercel Function entry. All /api/* requests are rewritten here (see vercel.json). */
export default async function handler(req: IncomingMessage & { body?: any }, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = url.searchParams.get('path') ?? url.pathname.replace(/^\/api/, '');
  let body = req.body;
  if (body === undefined && req.method !== 'GET' && req.method !== 'HEAD') {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const raw = Buffer.concat(chunks).toString();
    try {
      body = raw ? JSON.parse(raw) : undefined;
    } catch {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Invalid JSON body' }));
      return;
    }
  }
  const query = Object.fromEntries(url.searchParams.entries());
  const result = await handle({
    method: req.method ?? 'GET',
    path,
    query,
    body,
    headers: req.headers as Record<string, string | undefined>,
    secure: true,
  });
  res.statusCode = result.status;
  for (const [k, v] of Object.entries(result.headers ?? {})) res.setHeader(k, v);
  if (result.status >= 300 && result.status < 400) {
    res.end();
    return;
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(result.body));
}
