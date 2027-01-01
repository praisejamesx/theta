/**
 * Provider catalog — bring your own key or endpoint.
 * Every provider speaks one of three wire protocols:
 *   openai    → POST {base}/chat/completions    (OpenAI, NVIDIA NIM, OpenRouter, Groq, …)
 *   anthropic → POST {base}/messages            (Claude)
 *   google    → POST {base}/models/{m}:streamGenerateContent (Gemini)
 * Any OpenAI-/Anthropic-/Google-compatible server (proxy, gateway, local runtime)
 * works through the "custom" provider by changing base URL and wire.
 *
 * Requests are routed through the local dev-server proxy (/__theta/proxy) so
 * providers that omit CORS headers (NVIDIA NIM, many gateways) still work in
 * the browser. The key only travels to the provider you configure.
 */

export type Wire = 'openai' | 'anthropic' | 'google';

export interface ProviderConfig {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  wire?: Wire; // used by the custom provider only
}

export interface ProviderDef {
  id: string;
  label: string;
  group: 'labs' | 'gateways' | 'local' | 'custom';
  wire: Wire;
  baseUrl: string;
  /** example ids shown before a live model list is fetched */
  modelsHint: string[];
  keyUrl?: string;
  keyOptional?: boolean;
  /** model listing is public, so verify the key with a tiny chat ping instead */
  verifyKey?: boolean;
  customWire?: boolean;
  note: string;
}

export const PROVIDERS: ProviderDef[] = [
  /* ——— labs ——— */
  {
    id: 'anthropic',
    label: 'Anthropic · Claude',
    group: 'labs',
    wire: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    modelsHint: ['claude-sonnet-4-5', 'claude-haiku-4-5', 'claude-opus-4-1'],
    keyUrl: 'https://console.anthropic.com/settings/keys',
    note: 'Claude models directly through the Anthropic API.',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    group: 'labs',
    wire: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    modelsHint: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini', 'o4-mini'],
    keyUrl: 'https://platform.openai.com/api-keys',
    note: 'GPT models — bring a key from the OpenAI platform.',
  },
  {
    id: 'google',
    label: 'Google · Gemini',
    group: 'labs',
    wire: 'google',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    modelsHint: ['gemini-2.5-flash', 'gemini-2.5-pro'],
    keyUrl: 'https://aistudio.google.com/apikey',
    note: 'Gemini models via Google AI Studio.',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    group: 'labs',
    wire: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    modelsHint: ['deepseek-chat', 'deepseek-reasoner'],
    keyUrl: 'https://platform.deepseek.com/api_keys',
    note: 'DeepSeek chat and reasoner models.',
  },
  {
    id: 'xai',
    label: 'xAI · Grok',
    group: 'labs',
    wire: 'openai',
    baseUrl: 'https://api.x.ai/v1',
    modelsHint: ['grok-4', 'grok-3-mini'],
    keyUrl: 'https://console.x.ai',
    note: 'Grok models from xAI.',
  },
  {
    id: 'mistral',
    label: 'Mistral',
    group: 'labs',
    wire: 'openai',
    baseUrl: 'https://api.mistral.ai/v1',
    modelsHint: ['mistral-small-latest', 'mistral-large-latest'],
    keyUrl: 'https://console.mistral.ai/api-keys',
    note: 'Mistral and Codestral models.',
  },

  /* ——— gateways & clouds ——— */
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    group: 'gateways',
    wire: 'openai',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    modelsHint: [
      'z-ai/glm-5.3-flash',
      'minimaxai/minimax-m3.1-flash',
      'qwen/qwen4-35b-a3b',
      'moonshotai/kimi-k3.1-pro',
      'nvidia/nemotron-3.5-lightning-30b-a3b',
      'google/gemma-3-12b-it',
    ],
    keyUrl: 'https://build.nvidia.com',
    verifyKey: true,
    note: 'NVIDIA NIM endpoints — OpenAI-compatible, free credits at build.nvidia.com.',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    group: 'gateways',
    wire: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    modelsHint: ['openrouter/auto', 'anthropic/claude-sonnet-4.5', 'openai/gpt-4.1'],
    keyUrl: 'https://openrouter.ai/keys',
    verifyKey: true,
    note: 'One key, every model — OpenRouter routes across labs.',
  },
  {
    id: 'groq',
    label: 'Groq',
    group: 'gateways',
    wire: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    modelsHint: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
    keyUrl: 'https://console.groq.com/keys',
    note: 'Very fast open models on Groq.',
  },
  {
    id: 'cerebras',
    label: 'Cerebras',
    group: 'gateways',
    wire: 'openai',
    baseUrl: 'https://api.cerebras.ai/v1',
    modelsHint: ['llama-3.3-70b', 'llama3.1-8b'],
    keyUrl: 'https://cloud.cerebras.ai',
    note: 'Open models at Cerebras speed.',
  },
  {
    id: 'together',
    label: 'Together AI',
    group: 'gateways',
    wire: 'openai',
    baseUrl: 'https://api.together.xyz/v1',
    modelsHint: ['meta-llama/Llama-3.3-70B-Instruct-Turbo'],
    keyUrl: 'https://api.together.xyz/settings/api-keys',
    note: 'Open models hosted by Together.',
  },
  {
    id: 'fireworks',
    label: 'Fireworks AI',
    group: 'gateways',
    wire: 'openai',
    baseUrl: 'https://api.fireworks.ai/inference/v1',
    modelsHint: ['accounts/fireworks/models/llama-v3p3-70b-instruct'],
    keyUrl: 'https://fireworks.ai/account/api-keys',
    note: 'Open models hosted by Fireworks.',
  },
  {
    id: 'perplexity',
    label: 'Perplexity',
    group: 'gateways',
    wire: 'openai',
    baseUrl: 'https://api.perplexity.ai',
    modelsHint: ['sonar-pro', 'sonar'],
    keyUrl: 'https://www.perplexity.ai/settings/api',
    note: 'Sonar models — answers grounded in live web search.',
  },
  {
    id: 'sambanova',
    label: 'SambaNova',
    group: 'gateways',
    wire: 'openai',
    baseUrl: 'https://api.sambanova.ai/v1',
    modelsHint: ['Meta-Llama-3.3-70B-Instruct'],
    keyUrl: 'https://cloud.sambanova.ai/apis',
    note: 'Open models on SambaNova Cloud.',
  },

  /* ——— local ——— */
  {
    id: 'ollama',
    label: 'Ollama · local',
    group: 'local',
    wire: 'openai',
    baseUrl: 'http://localhost:11434/v1',
    modelsHint: ['qwen3', 'llama3.2', 'gemma3'],
    keyOptional: true,
    note: 'Models running on this machine through Ollama — no key needed.',
  },
  {
    id: 'lmstudio',
    label: 'LM Studio · local',
    group: 'local',
    wire: 'openai',
    baseUrl: 'http://localhost:1234/v1',
    modelsHint: [],
    keyOptional: true,
    note: 'Models served by LM Studio on this machine — no key needed.',
  },

  /* ——— custom ——— */
  {
    id: 'custom',
    label: 'Custom endpoint',
    group: 'custom',
    wire: 'openai',
    baseUrl: '',
    modelsHint: [],
    keyOptional: true,
    customWire: true,
    note: 'Any OpenAI-, Anthropic- or Gemini-compatible server: proxies, gateways, Claude Code proxies, local runtimes.',
  },
];

export const PROVIDER_GROUPS: { key: ProviderDef['group']; label: string }[] = [
  { key: 'labs', label: 'labs' },
  { key: 'gateways', label: 'gateways & clouds' },
  { key: 'local', label: 'local' },
  { key: 'custom', label: 'custom' },
];

export function getProvider(id: string | undefined): ProviderDef {
  return PROVIDERS.find((p) => p.id === id) ?? PROVIDERS.find((p) => p.id === 'custom')!;
}

export function providerWire(def: ProviderDef, cfg: ProviderConfig | undefined): Wire {
  return def.customWire && cfg?.wire ? cfg.wire : def.wire;
}

export function resolveBase(def: ProviderDef, cfg: ProviderConfig | undefined): string {
  return ((cfg?.baseUrl ?? '').trim() || def.baseUrl).replace(/\/+$/, '');
}

export function resolveModel(_def: ProviderDef, cfg: ProviderConfig | undefined): string {
  return (cfg?.model ?? '').trim();
}

export interface Readiness {
  ready: boolean;
  missing: 'baseUrl' | 'apiKey' | 'model' | null;
}

export function providerReadiness(id: string | undefined, cfg: ProviderConfig | undefined): Readiness {
  const def = getProvider(id);
  if (!resolveBase(def, cfg)) return { ready: false, missing: 'baseUrl' };
  if (!def.keyOptional && !(cfg?.apiKey ?? '').trim()) return { ready: false, missing: 'apiKey' };
  if (!resolveModel(def, cfg)) return { ready: false, missing: 'model' };
  return { ready: true, missing: null };
}

/* ------------------------------------------------------------------ */
/* Fetch plumbing                                                      */
/* ------------------------------------------------------------------ */

/**
 * All provider network calls go through the local proxy while running under
 * Vite (dev or preview), which sidesteps CORS entirely.
 */
export function providerFetch(url: string, init: RequestInit = {}): Promise<Response> {
  let target = url;
  const dev = typeof window !== 'undefined' && !!(import.meta as any).env?.DEV;
  let options: RequestInit = init;
  if (dev) {
    target = `/__theta/proxy?url=${encodeURIComponent(url)}`;
    const headers = new Headers(init.headers ?? undefined);
    headers.set('x-theta-proxy', '1');
    options = { ...init, headers };
  }
  return fetch(target, options).catch((err) => {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`could not reach endpoint — ${msg}`);
  });
}

export function apiErrorText(status: number, body: string): string {
  try {
    const j = JSON.parse(body);
    const err = j?.error;
    let msg = '';
    if (err && typeof err === 'object') {
      msg = err.message ?? (typeof err.detail === 'string' ? err.detail : '') ?? '';
      if (!msg && typeof err.title === 'string') msg = err.title;
    } else if (typeof err === 'string') {
      msg = err;
    }
    if (!msg) {
      if (typeof j?.message === 'string') msg = j.message;
      else if (typeof j?.detail === 'string') msg = j.detail;
      else if (typeof j?.title === 'string') msg = j.title;
      else if (Array.isArray(j?.detail)) {
        msg = j.detail.map((d: { msg?: string }) => d?.msg ?? JSON.stringify(d)).join('; ');
      }
    }
    if (msg) return `${status} — ${String(msg).slice(0, 320)}`;
  } catch {
    /* not json */
  }
  return `${status} — ${body.replace(/\s+/g, ' ').trim().slice(0, 240) || 'request failed'}`;
}

/* ------------------------------------------------------------------ */
/* Model list helpers                                                  */
/* ------------------------------------------------------------------ */
const NON_CHAT =
  /(embed|rerank|re-rank|guard|safety|moderation|detector|clip|retriev|transcrib|whisper|speech|(^|[^a-z])tts([^a-z]|$)|text-to-speech|dall-e|imagen|(^|[^a-z])veo([^a-z]|$)|sora|audio|pii|calibration|arctic|riva|parser|ocr|similarity|reward|classifier|decisio|translate|cosmos|synthetic|tokeniz|moderat)/i;

/** Best-effort split of a provider's catalogue into conversational models. */
export function chatModels(models: string[]): string[] {
  const filtered = models.filter((id) => id && !NON_CHAT.test(id));
  return filtered.length ? filtered : models.filter(Boolean);
}

/**
 * Choose a sensible default conversational model from a live catalogue:
 * prefers fast, general-purpose chat models and avoids reasoning/code/vision
 * specials and stale ids.
 */
export function pickDefaultModel(models: string[]): string {
  const list = chatModels(models);
  if (!list.length) return '';
  const score = (id: string): number => {
    const s = id.toLowerCase();
    let sc = 0;
    if (/flash|haiku|lightning|mini/.test(s)) sc += 3;
    if (/small|instant|fast|nano|lite|bolt|air|micro/.test(s)) sc += 2;
    if (/(^|[^a-z])(chat|instruct|it)([^a-z]|$)/.test(s)) sc += 0.5;
    if (/reason|think|(^|[^a-z0-9])r1([^a-z0-9]|$)|(^|[^a-z])o[13]([^a-z0-9]|$)/.test(s)) sc -= 3;
    if (/cod(er|estral|e)|devstral|starcoder/.test(s)) sc -= 3;
    if (/vl([^a-z]|$)|vision|omni/.test(s)) sc -= 1;
    if (/ultra|max|opus|heavy|(^|[^a-z])pro([^a-z]|$)/.test(s)) sc -= 1.5;
    const version = /(\d+(?:\.\d+)?)/.exec(s);
    if (version) {
      const v = parseFloat(version[1]);
      if (v < 20) sc += v * 0.05;
    }
    return sc;
  };
  return [...list].sort((a, b) => score(b) - score(a) || a.length - b.length || a.localeCompare(b))[0];
}

/** List model ids from the provider's API (used by the settings panel). */
export async function listModels(
  id: string,
  cfg: ProviderConfig | undefined,
  signal?: AbortSignal,
): Promise<string[]> {
  const def = getProvider(id);
  const wire = providerWire(def, cfg);
  const base = resolveBase(def, cfg);
  if (!base) throw new Error('set a base URL first');
  const key = (cfg?.apiKey ?? '').trim();

  if (wire === 'openai') {
    const urls = [`${base}/models`];
    if (!/\/v1$/.test(base)) urls.push(`${base}/v1/models`);
    let lastErr = '';
    for (const url of urls) {
      const res = await providerFetch(url, {
        headers: key ? { Authorization: `Bearer ${key}` } : undefined,
        signal,
      });
      if (!res.ok) {
        lastErr = apiErrorText(res.status, await res.text());
        if (res.status === 404 || res.status === 405) continue;
        throw new Error(lastErr);
      }
      const j = await res.json();
      const arr: { id?: string }[] = Array.isArray(j?.data)
        ? j.data
        : Array.isArray(j?.models)
          ? j.models
          : Array.isArray(j)
            ? j
            : [];
      const ids = [...new Set(arr.map((m) => m?.id).filter((x): x is string => !!x))].sort();
      if (ids.length || urls.length === 1) return ids;
    }
    throw new Error(lastErr || 'could not list models');
  }

  if (wire === 'anthropic') {
    const res = await providerFetch(`${base}/models?limit=1000`, {
      headers: {
        ...(key ? { 'x-api-key': key } : {}),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      signal,
    });
    if (!res.ok) throw new Error(apiErrorText(res.status, await res.text()));
    const j = await res.json();
    const arr: { id?: string }[] = Array.isArray(j?.data) ? j.data : [];
    return [...new Set(arr.map((m) => m?.id).filter((x): x is string => !!x))];
  }

  /* google */
  const res = await providerFetch(`${base}/models?pageSize=1000`, {
    headers: { ...(key ? { 'x-goog-api-key': key } : {}) },
    signal,
  });
  if (!res.ok) throw new Error(apiErrorText(res.status, await res.text()));
  const j = await res.json();
  const arr: { name?: string; supportedGenerationMethods?: string[] }[] = Array.isArray(j?.models)
    ? j.models
    : [];
  return arr
    .filter(
      (m) =>
        m?.name &&
        (!m.supportedGenerationMethods ||
          m.supportedGenerationMethods.includes('generateContent')),
    )
    .map((m) => m.name!.replace(/^models\//, ''));
}

/**
 * Connect to a provider: list its models and, where the catalogue endpoint is
 * public (NVIDIA NIM, OpenRouter), confirm the key with a 1-token chat ping so
 * "connected" really means the key works.
 */
export async function connectProvider(
  id: string,
  cfg: ProviderConfig | undefined,
  signal?: AbortSignal,
): Promise<string[]> {
  const def = getProvider(id);
  const models = await listModels(id, cfg, signal);
  if (!def.verifyKey) return models;
  const key = (cfg?.apiKey ?? '').trim();
  if (!key) throw new Error('missing API key');
  const base = resolveBase(def, cfg);
  const saved = (cfg?.model ?? '').trim();
  const model =
    (saved && models.includes(saved) ? saved : pickDefaultModel(models)) ||
    models[0] ||
    saved;
  if (!model) return models;

  const ping = async (withLimit: boolean): Promise<Response> =>
    providerFetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'ping' }],
        stream: false,
        ...(withLimit ? { max_tokens: 1 } : { max_tokens: 32 }),
      }),
      signal,
    });

  let res = await ping(true);
  if (res.status === 400 || res.status === 422) {
    // some models reject a 1-token cap — retry with a small budget
    res = await ping(false);
  }
  if (!res.ok) throw new Error(apiErrorText(res.status, await res.text()));
  // drain body so the connection can close cleanly
  try {
    await res.text();
  } catch {
    /* ignore */
  }
  return models;
}
