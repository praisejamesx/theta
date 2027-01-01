import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import https from 'node:https';

/* ------------------------------------------------------------------ */
/* Local credential discovery                                          */
/*                                                                     */
/* Finds API keys the user already has on this machine (environment    */
/* variables, opencode, codex) so theta can offer/import them without  */
/* any setup. Values are only returned to theta's own page (custom     */
/* header guard), never logged, and get sealed in the device vault.    */
/* ------------------------------------------------------------------ */
interface LocalCredential {
  provider: string;
  key: string;
  source: string;
}

const ENV_KEYS: [string, string][] = [
  ['OPENROUTER_API_KEY', 'openrouter'],
  ['NVIDIA_API_KEY', 'nvidia'],
  ['NVIDIA_NIM_API_KEY', 'nvidia'],
  ['OPENAI_API_KEY', 'openai'],
  ['ANTHROPIC_API_KEY', 'anthropic'],
  ['GEMINI_API_KEY', 'google'],
  ['GOOGLE_API_KEY', 'google'],
  ['DEEPSEEK_API_KEY', 'deepseek'],
  ['XAI_API_KEY', 'xai'],
  ['GROQ_API_KEY', 'groq'],
  ['MISTRAL_API_KEY', 'mistral'],
  ['CEREBRAS_API_KEY', 'cerebras'],
  ['TOGETHER_API_KEY', 'together'],
  ['FIREWORKS_API_KEY', 'fireworks'],
  ['PERPLEXITY_API_KEY', 'perplexity'],
  ['SAMBANOVA_API_KEY', 'sambanova'],
];

const KNOWN_PROVIDERS = new Set([
  'anthropic',
  'openai',
  'google',
  'deepseek',
  'xai',
  'mistral',
  'nvidia',
  'openrouter',
  'groq',
  'cerebras',
  'together',
  'fireworks',
  'perplexity',
  'sambanova',
  'ollama',
  'lmstudio',
  'custom',
]);

const PROVIDER_ALIASES: Record<string, string> = {
  google: 'google',
  gemini: 'google',
  'google-ai': 'google',
  nvidia: 'nvidia',
  'nvidia-nim': 'nvidia',
  openrouter: 'openrouter',
  openai: 'openai',
  anthropic: 'anthropic',
  deepseek: 'deepseek',
  xai: 'xai',
  groq: 'groq',
  mistral: 'mistral',
  cerebras: 'cerebras',
  together: 'together',
  fireworks: 'fireworks',
  perplexity: 'perplexity',
  sambanova: 'sambanova',
};

function readJsonFile(file: string): any {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function parseJsonc(text: string): any {
  let out = '';
  let inStr = false;
  let esc = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const nx = text[i + 1];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      out += ch;
      continue;
    }
    if (ch === '/' && nx === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
      continue;
    }
    if (ch === '/' && nx === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i++;
      continue;
    }
    out += ch;
  }
  out = out.replace(/,\s*([}\]])/g, '$1');
  try {
    return JSON.parse(out);
  } catch {
    return null;
  }
}

function resolveSecretRef(v: unknown): string {
  if (typeof v !== 'string') return '';
  const s = v.trim();
  const env = /^\{env:([A-Za-z0-9_]+)\}$/.exec(s);
  if (env) return (process.env[env[1]] ?? '').trim();
  const file = /^\{file:(.+)\}$/.exec(s);
  if (file) {
    try {
      return fs.readFileSync(file[1].trim(), 'utf8').trim();
    } catch {
      return '';
    }
  }
  if (s.startsWith('{')) return '';
  return s;
}

function collectLocalCredentials(): LocalCredential[] {
  const found: LocalCredential[] = [];
  const add = (rawId: string, key: string, source: string) => {
    const provider = PROVIDER_ALIASES[rawId.toLowerCase()] ?? rawId.toLowerCase();
    const value = (key ?? '').trim();
    if (!KNOWN_PROVIDERS.has(provider) || !value) return;
    if (found.some((c) => c.provider === provider)) return;
    found.push({ provider, key: value, source });
  };

  for (const [envName, provider] of ENV_KEYS) {
    const val = (process.env[envName] ?? '').trim();
    if (val) add(provider, val, 'environment');
  }

  const home = os.homedir();

  // opencode auth files (api-type credentials)
  const opencodeAuthPaths = [
    path.join(home, '.local', 'share', 'opencode', 'auth.json'),
    path.join(home, '.config', 'opencode', 'auth.json'),
    process.env.APPDATA ? path.join(process.env.APPDATA, 'opencode', 'auth.json') : '',
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'opencode', 'auth.json') : '',
  ].filter(Boolean);
  for (const p of opencodeAuthPaths) {
    if (!fs.existsSync(p)) continue;
    const j = readJsonFile(p);
    if (!j || typeof j !== 'object') continue;
    for (const [rawId, entry] of Object.entries<any>(j)) {
      if (!entry || typeof entry !== 'object') continue;
      if (entry.type === 'api' && typeof entry.key === 'string') add(rawId, entry.key, 'opencode');
    }
  }

  // opencode config providers (literal or {env:…}/{file:…} apiKey)
  const opencodeConfigPaths = [
    path.join(home, '.config', 'opencode', 'opencode.jsonc'),
    path.join(home, '.config', 'opencode', 'opencode.json'),
    process.env.APPDATA ? path.join(process.env.APPDATA, 'opencode', 'opencode.json') : '',
  ].filter(Boolean);
  for (const p of opencodeConfigPaths) {
    if (!fs.existsSync(p)) continue;
    let parsed: any = null;
    try {
      parsed = parseJsonc(fs.readFileSync(p, 'utf8'));
    } catch {
      parsed = null;
    }
    const blocks = parsed?.provider;
    if (!blocks || typeof blocks !== 'object') continue;
    for (const [rawId, cfg] of Object.entries<any>(blocks)) {
      const key = resolveSecretRef(cfg?.options?.apiKey);
      if (key) add(rawId, key, 'opencode');
    }
  }

  // codex CLI auth (API key mode only)
  const codexAuth = path.join(home, '.codex', 'auth.json');
  if (fs.existsSync(codexAuth)) {
    const j = readJsonFile(codexAuth);
    if (j && typeof j.OPENAI_API_KEY === 'string') add('openai', j.OPENAI_API_KEY, 'codex');
  }

  return found;
}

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

  const LOCAL_AUTH = '/__theta/local-auth';
  const localAuthMiddleware = (req: any, res: any, next: () => void) => {
    if (!req.url || !req.url.startsWith(LOCAL_AUTH)) return next();
    if (req.headers['x-theta-local'] !== '1') {
      res.statusCode = 403;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: { message: 'forbidden' } }));
      return;
    }
    res.statusCode = 200;
    res.setHeader('content-type', 'application/json');
    res.setHeader('cache-control', 'no-store');
    res.end(JSON.stringify({ credentials: collectLocalCredentials() }));
  };

  return {
    name: 'theta-provider-proxy-and-local-auth',
    configureServer(server) {
      server.middlewares.use(localAuthMiddleware as any);
      server.middlewares.use(middleware as any);
    },
    configurePreviewServer(server) {
      server.middlewares.use(localAuthMiddleware as any);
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
