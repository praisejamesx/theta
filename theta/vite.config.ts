import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import http from 'node:http';
import https from 'node:https';

/**
 * Provider proxy — routes AI provider requests through the local dev server so
 * browser CORS restrictions never get in the way (several providers, including
 * NVIDIA NIM, do not send Access-Control-Allow-Origin headers).
 *
 * GET/POST /__theta/proxy?url=<encoded target url>
 * Method, headers and body are forwarded to the target; the response (including
 * SSE streams) is piped straight back to the page.
 */
function providerProxy(): Plugin {
  const PREFIX = '/__theta/proxy';
  const middleware = (req: any, res: any, next: () => void) => {
    if (!req.url || !req.url.startsWith(PREFIX)) return next();

    const target = new URL(req.url, 'http://localhost').searchParams.get('url');
    if (!target) {
      res.statusCode = 400;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: { message: 'proxy: missing url' } }));
      return;
    }

    let t: URL;
    try {
      t = new URL(target);
    } catch {
      res.statusCode = 400;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: { message: 'proxy: invalid url' } }));
      return;
    }
    if (t.protocol !== 'http:' && t.protocol !== 'https:') {
      res.statusCode = 400;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: { message: 'proxy: unsupported protocol' } }));
      return;
    }

    const headers: Record<string, any> = { ...req.headers };
    delete headers.host;
    delete headers.origin;
    delete headers.referer;
    delete headers.connection;
    delete headers['accept-encoding'];
    delete headers['content-length'];
    headers.host = t.host;

    const lib = t.protocol === 'https:' ? https : http;
    const up = lib.request(
      t,
      { method: req.method, headers },
      (upRes: http.IncomingMessage) => {
        res.statusCode = upRes.statusCode ?? 502;
        for (const [k, v] of Object.entries(upRes.headers)) {
          if (v === undefined) continue;
          const lk = k.toLowerCase();
          if (
            lk === 'transfer-encoding' ||
            lk === 'connection' ||
            lk === 'keep-alive' ||
            lk === 'content-length' ||
            lk === 'content-encoding'
          ) {
            continue;
          }
          try {
            res.setHeader(k, v as any);
          } catch {
            /* skip invalid header */
          }
        }
        res.setHeader('x-theta-proxy', '1');
        res.setHeader('cache-control', 'no-cache');
        if (typeof res.flushHeaders === 'function') res.flushHeaders();
        upRes.pipe(res);
        upRes.on('error', () => {
          try {
            res.destroy();
          } catch {
            /* ignore */
          }
        });
      },
    );

    up.on('error', (err: Error) => {
      if (!res.headersSent) {
        res.statusCode = 502;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ error: { message: `proxy: ${err.message}` } }));
      } else {
        try {
          res.destroy();
        } catch {
          /* ignore */
        }
      }
    });

    req.on('aborted', () => up.destroy());
    res.on('close', () => {
      if (!res.writableEnded) up.destroy();
    });

    req.pipe(up);
  };

  return {
    name: 'theta-provider-proxy',
    configureServer(server) {
      server.middlewares.use(middleware as any);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware as any);
    },
  };
}

export default defineConfig({
  plugins: [react(), providerProxy()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
  server: {
    port: 1420,
    strictPort: true,
  },
});
