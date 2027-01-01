/**
 * Provider catalog — bring your own key or endpoint.
 * Every provider speaks one of three wire protocols:
 *   openai    → POST {base}/chat/completions    (OpenAI, NVIDIA NIM, OpenRouter, Groq, …)
 *   anthropic → POST {base}/messages            (Claude)
 *   google    → POST {base}/models/{m}:streamGenerateContent (Gemini)
 * Any OpenAI-/Anthropic-/Google-compatible server (proxy, gateway, local runtime)
 * works through the "custom" provider by changing base URL and wire.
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
  defaultModel: string;
  modelsHint: string[];
  keyUrl?: string;
  keyOptional?: boolean;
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
    defaultModel: 'claude-sonnet-4-5',
    modelsHint: [
      'claude-sonnet-4-5',
      'claude-opus-4-1',
      'claude-haiku-4-5',
      'claude-3-7-sonnet-latest',
      'claude-3-5-haiku-latest',
    ],
    keyUrl: 'https://console.anthropic.com/settings/keys',
    note: 'Claude models directly through the Anthropic API.',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    group: 'labs',
    wire: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    modelsHint: ['gpt-4.1', 'gpt-4.1-mini', 'gpt-4o', 'gpt-4o-mini', 'o4-mini', 'o3'],
    keyUrl: 'https://platform.openai.com/api-keys',
    note: 'GPT models — bring a key from the OpenAI platform.',
  },
  {
    id: 'google',
    label: 'Google · Gemini',
    group: 'labs',
    wire: 'google',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-flash',
    modelsHint: ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'],
    keyUrl: 'https://aistudio.google.com/apikey',
    note: 'Gemini models via Google AI Studio.',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    group: 'labs',
    wire: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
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
    defaultModel: 'grok-4',
    modelsHint: ['grok-4', 'grok-3', 'grok-3-mini'],
    keyUrl: 'https://console.x.ai',
    note: 'Grok models from xAI.',
  },
  {
    id: 'mistral',
    label: 'Mistral',
    group: 'labs',
    wire: 'openai',
    baseUrl: 'https://api.mistral.ai/v1',
    defaultModel: 'mistral-small-latest',
    modelsHint: ['mistral-large-latest', 'mistral-medium-latest', 'mistral-small-latest', 'codestral-latest'],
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
    defaultModel: 'meta/llama-3.3-70b-instruct',
    modelsHint: [
      'meta/llama-3.3-70b-instruct',
      'deepseek-ai/deepseek-r1',
      'qwen/qwen3-235b-a22b',
      'nvidia/llama-3.1-nemotron-70b-instruct',
      'meta/llama-3.1-405b-instruct',
      'mistralai/mistral-large-2-instruct',
    ],
    keyUrl: 'https://build.nvidia.com',
    note: 'NVIDIA NIM endpoints — OpenAI-compatible, free credits at build.nvidia.com.',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    group: 'gateways',
    wire: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openrouter/auto',
    modelsHint: [
      'openrouter/auto',
      'anthropic/claude-sonnet-4.5',
      'openai/gpt-4.1',
      'google/gemini-2.5-flash',
      'deepseek/deepseek-chat-v3-0324',
      'meta-llama/llama-3.3-70b-instruct',
    ],
    keyUrl: 'https://openrouter.ai/keys',
    note: 'One key, every model — OpenRouter routes across labs.',
  },
  {
    id: 'groq',
    label: 'Groq',
    group: 'gateways',
    wire: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    modelsHint: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'qwen/qwen3-32b', 'moonshotai/kimi-k2-instruct'],
    keyUrl: 'https://console.groq.com/keys',
    note: 'Very fast open models on Groq.',
  },
  {
    id: 'cerebras',
    label: 'Cerebras',
    group: 'gateways',
    wire: 'openai',
    baseUrl: 'https://api.cerebras.ai/v1',
    defaultModel: 'llama-3.3-70b',
    modelsHint: ['llama-3.3-70b', 'qwen-3-32b', 'llama3.1-8b'],
    keyUrl: 'https://cloud.cerebras.ai',
    note: 'Open models at Cerebras speed.',
  },
  {
    id: 'together',
    label: 'Together AI',
    group: 'gateways',
    wire: 'openai',
    baseUrl: 'https://api.together.xyz/v1',
    defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    modelsHint: [
      'meta-llama/Llama-3.3-70B-Instruct-Turbo',
      'deepseek-ai/DeepSeek-R1',
      'Qwen/Qwen2.5-72B-Instruct-Turbo',
    ],
    keyUrl: 'https://api.together.xyz/settings/api-keys',
    note: 'Open models hosted by Together.',
  },
  {
    id: 'fireworks',
    label: 'Fireworks AI',
    group: 'gateways',
    wire: 'openai',
    baseUrl: 'https://api.fireworks.ai/inference/v1',
    defaultModel: 'accounts/fireworks/models/llama-v3p3-70b-instruct',
    modelsHint: ['accounts/fireworks/models/llama-v3p3-70b-instruct', 'accounts/fireworks/models/deepseek-r1'],
    keyUrl: 'https://fireworks.ai/account/api-keys',
    note: 'Open models hosted by Fireworks.',
  },
  {
    id: 'perplexity',
    label: 'Perplexity',
    group: 'gateways',
    wire: 'openai',
    baseUrl: 'https://api.perplexity.ai',
    defaultModel: 'sonar-pro',
    modelsHint: ['sonar-pro', 'sonar', 'sonar-reasoning-pro'],
    keyUrl: 'https://www.perplexity.ai/settings/api',
    note: 'Sonar models — answers grounded in live web search.',
  },
  {
    id: 'sambanova',
    label: 'SambaNova',
    group: 'gateways',
    wire: 'openai',
    baseUrl: 'https://api.sambanova.ai/v1',
    defaultModel: 'Meta-Llama-3.3-70B-Instruct',
    modelsHint: ['Meta-Llama-3.3-70B-Instruct', 'DeepSeek-R1', 'Qwen2.5-72B-Instruct'],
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
    defaultModel: '',
    modelsHint: ['qwen3', 'llama3.2', 'gemma3', 'mistral', 'deepseek-r1'],
    keyOptional: true,
    note: 'Models running on this machine through Ollama — no key needed.',
  },
  {
    id: 'lmstudio',
    label: 'LM Studio · local',
    group: 'local',
    wire: 'openai',
    baseUrl: 'http://localhost:1234/v1',
    defaultModel: '',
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
    defaultModel: '',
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

export function resolveModel(def: ProviderDef, cfg: ProviderConfig | undefined): string {
  return (cfg?.model ?? '').trim() || def.defaultModel;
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

function apiErrorText(status: number, body: string): string {
  try {
    const j = JSON.parse(body);
    const msg =
      j?.error?.message ??
      (typeof j?.error === 'string' ? j.error : undefined) ??
      j?.message ??
      (Array.isArray(j?.detail) ? j.detail.map((d: { msg?: string }) => d.msg).join('; ') : undefined);
    if (msg) return `${status} — ${String(msg).slice(0, 300)}`;
  } catch {
    /* not json */
  }
  return `${status} — ${body.replace(/\s+/g, ' ').trim().slice(0, 200) || 'request failed'}`;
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
    const res = await fetch(`${base}/models`, {
      headers: key ? { Authorization: `Bearer ${key}` } : undefined,
      signal,
    });
    if (!res.ok) throw new Error(apiErrorText(res.status, await res.text()));
    const j = await res.json();
    const arr: { id?: string }[] = Array.isArray(j?.data) ? j.data : Array.isArray(j) ? j : [];
    return [...new Set(arr.map((m) => m.id).filter((x): x is string => !!x))].sort();
  }
  if (wire === 'anthropic') {
    const res = await fetch(`${base}/models?limit=100`, {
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
    return [...new Set(arr.map((m) => m.id).filter((x): x is string => !!x))];
  }
  /* google */
  const res = await fetch(`${base}/models?pageSize=1000`, {
    headers: { 'x-goog-api-key': key },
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
        m.name &&
        (!m.supportedGenerationMethods ||
          m.supportedGenerationMethods.includes('generateContent')),
    )
    .map((m) => m.name!.replace(/^models\//, ''));
}

export { apiErrorText };
