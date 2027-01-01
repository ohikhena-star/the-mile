import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

/** Serves /api/* in development using the same handler as the Vercel Function. */
function devApi(): Plugin {
  return {
    name: 'os27-dev-api',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        try {
          const mod = await server.ssrLoadModule('/server/app.ts');
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          const raw = Buffer.concat(chunks).toString();
          const url = new URL(req.url, 'http://localhost');
          const result = await mod.handle({
            method: req.method ?? 'GET',
            path: url.pathname.replace(/^\/api/, ''),
            query: Object.fromEntries(url.searchParams.entries()),
            body: raw ? JSON.parse(raw) : undefined,
            headers: req.headers,
            secure: false,
          });
          res.statusCode = result.status;
          for (const [k, v] of Object.entries(result.headers ?? {})) res.setHeader(k, v as string);
          if (result.status >= 300 && result.status < 400) {
            res.end();
            return;
          }
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(result.body));
        } catch (err) {
          console.error(err);
          res.statusCode = 500;
          res.end(JSON.stringify({ error: String(err) }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  for (const k of [
    'DATABASE_URL',
    'SESSION_SECRET',
    'PGLITE_DIR',
    'GOOGLE_CLIENT_ID',
    'GOOGLE_CLIENT_SECRET',
    'META_APP_ID',
    'META_APP_SECRET',
    'APP_URL',
  ]) {
    if (env[k] && !process.env[k]) process.env[k] = env[k];
  }
  return {
    plugins: [react(), devApi()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    ssr: { external: ['@electric-sql/pglite', '@neondatabase/serverless'] },
    server: { port: 5273 },
  };
});
