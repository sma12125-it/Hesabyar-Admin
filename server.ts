import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import compression from 'compression';
import authRoutes from './server/routes/auth.ts';
import adminRoutes from './server/routes/admin.ts';
import accountDeletionPublicRoutes from './server/routes/accountDeletionPublic.ts';
import deleteAccountApiRoutes from './server/routes/deleteAccountApi.ts';
import { getAllowedCorsOrigins, HESABYAR_PAGES_ORIGIN } from './server/config.ts';
import { ensureSettingsLoaded } from './server/settingsStore.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const parsedPort = Number.parseInt(process.env.PORT || '3000', 10);
const PORT = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000;
const isProd = process.env.NODE_ENV === 'production';

function buildContentSecurityPolicy(): string {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self' blob:",
  ].join('; ');
}

async function startServer() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.disable('etag');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (isProd) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      res.setHeader('Content-Security-Policy', buildContentSecurityPolicy());
    }
    next();
  });

  app.get(['/health', '/api/health'], (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '32kb' }));

  // Never allow caching on sensitive admin/auth API responses + strict CORS allowlist (never *)
  app.use('/api', async (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');

    try {
      await ensureSettingsLoaded();
    } catch {
      // Keep serving with environment fallbacks if persisted settings cannot be loaded.
    }

    const origin = req.headers.origin;
    if (origin && typeof origin === 'string') {
      const normalized = origin.trim().replace(/\/+$/, '');
      const allowedOrigins = getAllowedCorsOrigins();
      const deleteAccountApi = (req.originalUrl || '').startsWith('/api/v1/auth/delete-account');
      if (allowedOrigins.includes(normalized) || (deleteAccountApi && normalized === HESABYAR_PAGES_ORIGIN)) {
        res.setHeader('Access-Control-Allow-Origin', normalized);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Cache-Control, X-Requested-With');
        res.setHeader('Access-Control-Expose-Headers', 'X-Cache');
        res.setHeader('Access-Control-Max-Age', '600');
      }
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/v1/auth/delete-account', deleteAccountApiRoutes);
  app.use(accountDeletionPublicRoutes);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'مسیر API مورد نظر یافت نشد.' });
  });

  const httpServer = http.createServer(app);

  if (!isProd) {
    // Vite 8 still injects /@vite/client with a WebSocket transport to port 24678
    // even when hmr:false / ws:false in middlewareMode. Serve a minimal no-WS
    // compatible module in dev so CSS injection and module loading work cleanly
    // without triggering WebSocket connection errors in proxied preview iframes.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.send(`
const sheetsMap = new Map();
let lastInsertedStyle;

export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}

export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}

export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}

export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}

export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders(res, filePath) {
          // Express 4 / send still uses mime 1.x, which does not map .webmanifest.
          // Production also sends X-Content-Type-Options: nosniff, so the
          // manifest must be served as application/manifest+json.
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      // Keep missing static assets as 404 instead of returning the SPA shell.
      if (path.extname(req.path)) {
        res.status(404).end();
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(503).send('Build output not found.');
      }
    });
  }

  // Centralized error handler (never leaks stack traces or secrets)
  app.use(
    (
      err: Error & { type?: string },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (err?.type === 'entity.parse.failed') {
        res.status(400).json({ error: 'فرمت JSON درخواست نامعتبر است.' });
        return;
      }
      res.status(500).json({
        error: 'خطای داخلی سرور رخ داده است. لطفاً دوباره تلاش کنید.',
      });
    }
  );

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`HesabYar Admin server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start HesabYar Admin server:', err);
  process.exit(1);
});
