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

    // Only theta's own fetch helper may use the proxy (blocks cross-site abuse:
    // other origins cannot attach this custom header without a CORS preflight,
    // which this server never grants).
    if (req.headers['x-theta-proxy'] !== '1') {
      res.statusCode = 403;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: { message: 'proxy: forbidden' } }));
      return;
    }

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

    // Buffer the request body (provider payloads are JSON) so we can send an
    // explicit Content-Length instead of a chunked upload — some provider
    // edges reset chunked POSTs.
    const chunks: Buffer[] = [];
    let size = 0;
    let tooBig = false;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > 32 * 1024 * 1024) {
        tooBig = true;
        return;
      }
      chunks.push(c);
    });
    req.on('error', () => {
      /* client went away */
    });
    req.on('end', () => {
      if (tooBig) {
        res.statusCode = 413;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ error: { message: 'proxy: request too large' } }));
        return;
      }
      forward(Buffer.concat(chunks), 0);
    });

    const lib = t.protocol === 'https:' ? https : http;

    function forward(body: Buffer, attempt: number): void {
      const headers: Record<string, any> = { ...req.headers };
      delete headers.host;
      delete headers.origin;
      delete headers.referer;
      delete headers.connection;
      delete headers['transfer-encoding'];
      delete headers['content-length'];
      delete headers['accept-encoding'];
      delete headers['x-theta-proxy'];
      headers.host = t.host;
      headers['accept-encoding'] = 'identity';
      headers.connection = 'close';
      if (body.length > 0 || (req.method !== 'GET' && req.method !== 'HEAD')) {
        headers['content-length'] = String(body.length);
      }

      let settled = false;
      // agent:false → a fresh one-shot connection, never a stale kept-alive socket
      const up = lib.request(
        t,
        { method: req.method, headers, agent: false },
        (upRes: http.IncomingMessage) => {
          settled = true;
          res.statusCode = upRes.statusCode ?? 502;
          for (const [k, v] of Object.entries(upRes.headers)) {
            if (v === undefined) continue;
            const lk = k.toLowerCase();
            if (lk === 'transfer-encoding' || lk === 'connection' || lk === 'keep-alive') {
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

      up.on('error', (err: any) => {
        if (settled) {
          try {
            res.destroy();
          } catch {
            /* ignore */
          }
          return;
        }
        const code = String(err?.code ?? '');
        const retriable =
          attempt === 0 &&
          ['ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'ECONNABORTED', 'EAI_AGAIN'].includes(code);
        if (retriable && !res.headersSent) {
          try {
            up.destroy();
          } catch {
            /* ignore */
          }
          setTimeout(() => forward(body, attempt + 1), 120);
          return;
        }
        if (!res.headersSent) {
          res.statusCode = 502;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ error: { message: `proxy: ${err?.message ?? err}` } }));
        } else {
          try {
            res.destroy();
          } catch {
            /* ignore */
          }
        }
      });

      res.on('close', () => {
        if (!res.writableEnded) {
          settled = true;
          up.destroy();
        }
      });

      up.end(body);
    }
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
